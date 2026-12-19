// 서버 함수: market(시장분석, 관리자 전용), ai(AI 작업, 관리자·고객 예산 분리), share(차량 링크 미리보기·검색용 차량 목록), pay(계약금 결제·환불), notify(업무앱 푸시·고객 입고/가격 알림·회원 관리 일정 알림). 외부 API 키는 이 안에서만 쓴다
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, onRequest, HttpsError } from 'firebase-functions/https';
import { logger } from 'firebase-functions';
import { createService } from './lib/service.js';
import { createStore } from './lib/store.js';
import { secretManager, memorySecrets } from './lib/secrets.js';
import { MarketError } from './lib/errors.js';
import { createAiService } from './lib/ai/service.js';
import { createAiStore } from './lib/ai/store.js';
import { AiError } from './lib/ai/errors.js';
import { TASKS } from './lib/ai/tasks.js';
import { CENTER_TASKS } from './lib/aicenter/tasks.js';
import { createCenter } from './lib/aicenter/center.js';
import { sharePage, listed, ID_RE } from './lib/share.js';
import { createPayService, PayError } from './lib/pay.js';
import { createBusinessHome } from './lib/business-home.js';
import { createYouTubeOAuth, oauthClient, tokenRequest, YOUTUBE_CHANNEL_ID } from './lib/youtube-oauth.js';
import { onDocumentCreated, onDocumentUpdated, onDocumentWritten } from 'firebase-functions/firestore';
import { onSchedule } from 'firebase-functions/scheduler';
import { getStorage } from 'firebase-admin/storage';
import { createVisual, geminiImage, openaiImage, isOpenAi, VisualError } from './lib/content-visual.js';
import { createMotion, veoVideo, MotionError } from './lib/content-motion.js';
import { createPublish, PublishError } from './lib/content-publish.js';
import { createPilot, PilotError } from './lib/content-pilot.js';
import { createStats, youtubePublic, youtubePrivate, StatsError } from './lib/content-stats.js';
import { googleTts, typecastTts } from './lib/content-audio.js';
import { createCut, googleStt, CutError } from './lib/content-cut.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as pjoin } from 'node:path';
import { getMessaging } from 'firebase-admin/messaging';
import { createNotify, NotifyError } from './lib/notify-service.js';
import { freshMsg, freshReply } from './lib/notify.js';
import { sitemap } from './lib/share.js';
import { collect as collectNews } from './lib/tesla-news.js';
import { collectSources } from './lib/content-sources.js';
import { research as demandRun } from './lib/demand-research.js';
import { studioPhoto } from './lib/studio.js';
import { createShopService, ShopError } from './lib/shop-service.js';
import { createAgent, AgentError } from './lib/agent/service.js';
import { createSns, SnsAccountError } from './lib/sns/accounts.js';
import { PROVIDERS as SNS_PROVIDERS } from './lib/sns/providers.js';
import { sealer as snsSealer } from './lib/sns/seal.js';
import { createYtData } from './lib/sns/youtube-data.js';
import { createHomeStats, adminIo as homeIo, HOME_TASKS } from './lib/homestats.js';

const db = getFirestore(initializeApp());
const emulator = process.env.FUNCTIONS_EMULATOR === 'true';
const origins = ['https://collinsst10-cmyk.github.io', ...(process.env.MARKET_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)];
const bizSecrets = emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT, { prefix: 'biz' });
const readBusinessHome = createBusinessHome(db, bizSecrets);
const youtubeOAuth = createYouTubeOAuth(db, bizSecrets);
const bizOptions = { region: 'asia-northeast3', maxInstances: 1, timeoutSeconds: 30, minInstances: 0,
  ...(emulator ? {} : { serviceAccount: 'biz-home@partners-8333e.iam.gserviceaccount.com' }) };
export const businessHome = onCall({ ...bizOptions, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const user = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (user?.role !== 'admin' || user.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  if (req.data?.action === 'youtubeStart') {
    if (user.owner !== true) throw new HttpsError('permission-denied', '대표 관리자만 연결할 수 있습니다.');
    return youtubeOAuth.start(req.auth.uid);
  }
  // 업무앱 데이터 분석(PARTNERS INSIGHT): GA4 집계값만 보낸다
  if (req.data?.action === 'insight') {
    try { return await readBusinessHome.insight(String(req.data.start || ''), String(req.data.end || '')); }
    catch { throw new HttpsError('invalid-argument', '기간이 올바르지 않습니다.'); }
  }
  return readBusinessHome();
});
export const youtubeOAuthCallback = onRequest({ ...bizOptions, invoker: 'public' }, async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  if (req.method !== 'GET' || emulator) return res.status(405).send('Method not allowed');
  let url;
  try { url = await youtubeOAuth.finish(req.query); }
  catch { return res.status(503).send('YouTube 연결을 저장하지 못했습니다. 앱에서 다시 시도해 주세요.'); }
  return res.redirect(303, url);
});
/* SNS 채널 연결(v5.100 PHASE 01, docs/SNS_OPERATIONS.md): 기존 YouTube 함수와 같은 서버 계정(biz-home)·비밀 저장소(biz-*).
   토큰은 AES-GCM으로 봉해 snsTokens(서버 전용)에, 암호화 키는 biz-sns-crypt-key, Instagram 앱 값은 biz-instagram-app-key */
const SNS_REDIRECT = 'https://asia-northeast3-partners-8333e.cloudfunctions.net/snsOAuthCallback';
const sns = createSns({ db, secrets: bizSecrets, sealer: snsSealer(bizSecrets), providers: SNS_PROVIDERS, redirect: SNS_REDIRECT,
  returnPage: 'https://collinsst10-cmyk.github.io/partners/admin/', expect: { youtube_main: YOUTUBE_CHANNEL_ID },
  legacy: async refresh => { await bizSecrets.set('youtube-oauth', JSON.stringify({ refresh_token: refresh })); await db.doc('businessIntegrations/youtube').set({ connectedAt: Date.now() }, { merge: true }); } });
const ytData = createYtData({ db, access: slot => sns.access(slot) });
export const snsAuth = onCall({ ...bizOptions, timeoutSeconds: 120, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {}, slot = String(d.slot || '');
  try {
    if (d.action === 'start') return await sns.start(req.auth.uid, { slot, stage: ['publish', 'manage'].includes(d.stage) ? d.stage : 'read' });
    // v5.130 YouTube 채널 관리(읽기·PARTNERS 쪽 기록만). 직원 제외
    if (['ytSync', 'ytLink', 'cmMark'].includes(d.action)) {
      if (u.kind === 'staff' && u.owner !== true) throw new HttpsError('permission-denied', '권한이 없습니다.');
      if (!slot.startsWith('youtube_')) throw new HttpsError('invalid-argument', 'YouTube 채널이 아닙니다.');
      if (d.action === 'ytSync') { const v = await ytData.syncVideos(slot); const c = await ytData.syncComments(slot).catch(e => ({ err: e.kind || 'error' })); return { v, c }; }
      if (d.action === 'ytLink') return await ytData.link(slot, String(d.id || ''), d.carId ? String(d.carId) : null);
      return await ytData.mark(slot, String(d.id || ''), { state: d.state, cat: d.cat });
    }
    if (d.action === 'disconnect') return await sns.disconnect(req.auth.uid, slot);
    if (d.action === 'check') return await sns.check(slot);
    if (d.action === 'setup') return await sns.setup();
    if (d.action === 'appKey') return await sns.appKey(req.auth.uid, { appId: d.appId, appSecret: d.appSecret });
  } catch (e) {
    if (e instanceof HttpsError) throw e;
    if (e instanceof SnsAccountError) throw new HttpsError(e.code === 'bad-request' ? 'invalid-argument' : e.code, e.message);
    if (e?.code === 'not-found') throw new HttpsError('not-found', e.message);
    const K = { reauth: ['failed-precondition', '채널 권한이 만료됐어요. 채널 연결에서 다시 승인해 주세요.'], limited: ['resource-exhausted', 'YouTube API 한도에 걸렸어요. 잠시 뒤 다시 시도해 주세요.'], scope: ['permission-denied', '권한이 부족해요. 채널 연결에서 다시 승인해 주세요.'] };
    if (K[e?.kind]) throw new HttpsError(K[e.kind][0], K[e.kind][1]);
    logger.error('snsAuth 실패', { action: d.action, msg: String(e?.message || '').slice(0, 120) }); throw new HttpsError('internal', '채널 연결을 처리하지 못했습니다.');
  }
  throw new HttpsError('invalid-argument', '알 수 없는 요청입니다.');
});
export const snsOAuthCallback = onRequest({ ...bizOptions, invoker: 'public' }, async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
  if (req.method !== 'GET' || emulator) return res.status(405).send('Method not allowed');
  let url;
  try { url = await sns.finish(req.query); }
  catch { return res.status(503).send('채널 연결을 저장하지 못했습니다. 관리자 화면에서 다시 시도해 주세요.'); }
  return res.redirect(303, url);
});
// 매일 06:10 연결 상태 확인·Instagram 토큰 미리 갱신(만료 20일 전). API 호출은 계정당 2~3회(무료)
export const snsDaily = onSchedule({ ...bizOptions, timeoutSeconds: 120, schedule: '10 6 * * *', timeZone: 'Asia/Seoul', retryCount: 0 }, async () => {
  const r = await sns.checkAll(); logger.info('snsDaily', { r: r.map(x => `${x.slot}:${x.state}`).join(',') });
  // v5.130 연결된 YouTube 채널은 영상·댓글도 하루 한 번 동기화(무료 할당 안)
  for (const x of r) if (x.state === 'connected' && x.slot.startsWith('youtube_')) { try { await ytData.syncVideos(x.slot); await ytData.syncComments(x.slot); } catch (e) { logger.warn('snsDaily yt', { slot: x.slot, kind: e?.kind || 'error' }); } }
});
const service = createService({
  store: createStore(db),
  secrets: emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT),
  fetch: globalThis.fetch,
  test: emulator,
  // 테스트 서버에서는 실제 업체를 부르지 않고 모의 서버만 쓴다
  baseUrl: emulator ? process.env.MARKET_MOCK_URL || 'http://127.0.0.1:5599/api' : null,
});

// 인스턴스를 하나로 제한해 같은 조회가 겹쳐 나가지 않게 한다
export const market = onCall({ region: 'asia-northeast3', maxInstances: 1, concurrency: 20, memory: '256MiB', timeoutSeconds: 120, cors: emulator ? true : origins, ...(emulator ? {} : { serviceAccount: 'market-fn@' }) }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const { action, ...args } = req.data || {};
  try { return await service.run(action, args, { uid: req.auth.uid, email: req.auth.token.email || '' }); }
  catch (e) {
    if (e instanceof MarketError) throw new HttpsError(e.grpc, e.message, { code: e.code });
    // 원본 오류에는 요청 내용이 섞일 수 있으므로 이름만 남긴다
    logger.error('market 처리 실패', { action: String(action).slice(0, 30), name: e?.name, code: e?.code });
    throw new HttpsError('internal', '서버에서 처리하지 못했습니다.', { code: 'internal' });
  }
});

// AI: 개발(에뮬레이터)은 기본으로 모의 서버(AI_MOCK_URL)만 부른다. AI_LIVE=1일 때만 실제 공급자(개발용 키)로 보낸다
const aiService = createAiService({
  store: createAiStore(db, FieldValue), tasks: { ...TASKS, ...CENTER_TASKS, ...HOME_TASKS }, // HOME 운영 브리핑(v5.150), AI CENTER 작업(모델 비교·AI DIRECTOR) 추가(v5.30)
  secrets: emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT, { prefix: 'ai' }),
  fetch: globalThis.fetch, test: emulator,
  baseUrl: emulator && process.env.AI_LIVE !== '1' ? process.env.AI_MOCK_URL || 'http://127.0.0.1:5598' : null,
});
const DEV_FULL = true;
const center = createCenter({ db, FieldValue, ai: aiService, tasks: { ...TASKS, ...CENTER_TASKS, ...HOME_TASKS } });
export const ai = onCall({ region: 'asia-northeast3', maxInstances: 2, concurrency: 40, memory: '256MiB', timeoutSeconds: 180, cors: emulator ? true : origins, ...(emulator ? {} : { serviceAccount: 'ai-func@' }) }, async req => {
  const { action, ...args } = req.data || {};
  let me = { role: 'customer', who: typeof args.sid === 'string' ? `c:${args.sid.slice(0, 24)}` : '', app: !!req.app };
  if (req.auth && !req.auth.token.firebase?.sign_in_provider?.includes('anonymous')) {
    const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
    // owner: 대표(개발 기간에는 직원이 아닌 관리자도, firestore.rules devOn()·notify-service.js DEV_FULL과 함께 되돌린다)
    if (u?.role === 'admin' && u.active === true) me = { role: 'admin', uid: req.auth.uid, email: req.auth.token.email || '', who: `a:${req.auth.uid}`, owner: u.owner === true || (DEV_FULL && u.kind !== 'staff') };
  }
  // 고객은 작업 실행만 할 수 있다(설정·키·사용량은 관리자)
  if (me.role !== 'admin' && action !== 'run') throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  try {
    // AI CENTER(v5.30): 'c.<동작>'(관리자만, 위에서 확인)
    if (typeof action === 'string' && action.startsWith('c.')) { const f = center[action.slice(2)]; if (!f) throw new AiError('bad-request', '지원하지 않는 요청입니다.'); return await f(args, me); }
    return await aiService.run(action, args, me);
  }
  catch (e) {
    if (e instanceof AiError || e instanceof MarketError) throw new HttpsError(e.grpc, e.message, { code: e.code, ...(e.est ? { est: Math.ceil(e.est) } : {}) });
    logger.error('ai 처리 실패', { action: String(action).slice(0, 20), task: String(args.task).slice(0, 20), name: e?.name, code: e?.code });
    throw new HttpsError('internal', '서버에서 처리하지 못했습니다.', { code: 'internal' });
  }
});

// 회원 화면 촬영(MY TESLA CARE): 인증 회원만. 회원별 하루·한 달 횟수는 서버 전용 memberScan/{uid}에서 센다(회원에게 숫자는 보이지 않는다)
// read: 사진을 AI로 읽어 결과만 돌려주고 30분 동안 보관(사진은 남기지 않음) → save: 회원이 확인하면 보관한 값만 members/{uid}에 쓴다(브라우저가 보낸 값은 쓰지 않음)
const SCAN_DAY = 3, SCAN_MONTH = 20, SCAN_KEEP = 30 * 60e3;
const kst = () => new Date(Date.now() + 9 * 36e5).toISOString();
export const memberScan = onCall({ region: 'asia-northeast3', maxInstances: 2, concurrency: 20, memory: '256MiB', timeoutSeconds: 60, cors: emulator ? true : origins, ...(emulator ? {} : { serviceAccount: 'ai-func@' }) }, async req => {
  const uid = req.auth?.uid, prov = req.auth?.token.firebase?.sign_in_provider || '';
  if (!uid || prov.includes('anonymous')) throw new HttpsError('unauthenticated', '회원 로그인이 필요합니다.');
  const mRef = db.doc(`members/${uid}`), m = (await mRef.get()).data();
  if (m?.status !== 'verified') throw new HttpsError('permission-denied', '구매 인증 회원만 사용할 수 있습니다.');
  const { action, carId } = req.data || {}, car = (m.cars || []).find(c => c.id === carId);
  if (!car) throw new HttpsError('invalid-argument', '차량을 다시 골라 주세요.');
  const sRef = db.doc(`memberScan/${uid}`);
  if (action === 'read') {
    const day = kst().slice(0, 10), mon = day.slice(0, 7);
    const ok = await db.runTransaction(async t => {
      const q = (await t.get(sRef)).data() || {}, dn = q.d === day ? q.dn || 0 : 0, mn = q.m === mon ? q.mn || 0 : 0;
      if (dn >= SCAN_DAY || mn >= SCAN_MONTH) return false;
      t.set(sRef, { d: day, dn: dn + 1, m: mon, mn: mn + 1 }, { merge: true }); return true;
    });
    if (!ok) throw new HttpsError('resource-exhausted', '지금은 읽을 수 없어요. 잠시 후 다시 시도해 주세요.');
    let vals;
    try { vals = (await aiService.run('run', { task: 'mscan', data: { model: car.model || '' }, images: req.data.images }, { role: 'admin', email: 'member', who: `m:${uid}` })).text; }
    catch (e) {
      logger.error('memberScan 읽기 실패', { name: e?.name, code: e?.code });
      if (e instanceof AiError && e.code === 'bad-request') throw new HttpsError('invalid-argument', e.message);
      throw new HttpsError('unavailable', '지금은 읽을 수 없어요. 잠시 후 다시 시도해 주세요.');
    }
    await sRef.set({ last: { carId, vals, at: Date.now() } }, { merge: true });
    return { vals };
  }
  if (action === 'save') {
    const last = (await sRef.get()).data()?.last;
    if (!last || last.carId !== carId || Date.now() - last.at > SCAN_KEEP) throw new HttpsError('failed-precondition', '다시 찍어 주세요.');
    const v = last.vals || {}, at = Date.now(), patch = { [`scan.${carId}`]: { ...v, at } };
    if (v.odo) patch[`odo.${carId}`] = { km: v.odo, at };
    await mRef.update(patch); await sRef.update({ last: FieldValue.delete() });
    return { ok: true, at };
  }
  throw new HttpsError('invalid-argument', '지원하지 않는 요청입니다.');
});

// 회원 차 스튜디오 사진(v4.27): 관리자(업무앱)만. 대표 사진을 받아 배경만 어두운 스튜디오로 바꿔 돌려준다(저장은 업무앱이 한다).
// 차 한 대당 한 번만 부르고, 실수로 여러 번 불러도 하루 30장까지만(서버 전용 studioUse/{날짜})
const STUDIO_DAY = 30;
export const carStudio = onCall({ region: 'asia-northeast3', maxInstances: 1, concurrency: 4, memory: '512MiB', timeoutSeconds: 120, cors: emulator ? true : origins, ...(emulator ? {} : { serviceAccount: 'ai-func@' }) }, async req => {
  if (!req.auth || req.auth.token.firebase?.sign_in_provider?.includes('anonymous')) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (!(u?.role === 'admin' && u.active === true)) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const image = req.data?.image;
  if (typeof image !== 'string' || image.length < 1000 || image.length > 8e6) throw new HttpsError('invalid-argument', '사진을 다시 골라 주세요.');
  if ((await db.doc('appSettings/aiCenter').get()).data()?.stop === true) throw new HttpsError('failed-precondition', 'AI 긴급 중지 중입니다.'); // AI CENTER 긴급 중지(v5.30)
  const ref = db.doc(`studioUse/${kst().slice(0, 10)}`);
  const ok = await db.runTransaction(async t => { const n = (await t.get(ref)).data()?.n || 0; if (n >= STUDIO_DAY) return false; t.set(ref, { n: n + 1 }, { merge: true }); return true; });
  if (!ok) throw new HttpsError('resource-exhausted', '오늘은 더 만들 수 없어요. 내일 다시 시도해 주세요.');
  // 비용 기록(v5.30): 1장 공식 단가 $0.039(Gemini 2.5 Flash Image, content-visual.js) × 환율. 실측 토큰이 아니라 예상값(est)으로 남긴다
  const log = async (err, t0) => { const fx = +(await db.doc('aiCache/fx-usdkrw').get()).data()?.rate || 0; await db.collection('aiUsageLogs').add({ task: 'studio', budget: 'admin', provider: 'google', model: 'gemini-2.5-flash-image', won: !err && fx ? Math.ceil(0.039 * fx) : 0, estOnly: true, err, ms: Date.now() - t0, by: req.auth.token.email || 'admin', at: FieldValue.serverTimestamp() }).catch(() => {}); };
  const t0 = Date.now();
  try { const r = await studioPhoto({ project: process.env.GCLOUD_PROJECT, image }); await log('', t0); return r; }
  catch (e) {
    logger.error('carStudio 실패', { msg: e?.message, status: e?.status, body: e?.body }); await log('error', t0);
    throw new HttpsError('unavailable', '지금은 만들 수 없어요. 잠시 후 다시 시도해 주세요.');
  }
});

// 계약금 결제(토스페이먼츠, 지금은 테스트 키만). 개발(에뮬레이터)은 모의 결제사(PAY_MOCK_URL)만 부른다. PAY_LIVE=1이면 토스 테스트 서버로
const payService = createPayService({
  db, FieldValue,
  secrets: emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT, { prefix: 'pay' }),
  fetch: globalThis.fetch, test: emulator,
  baseUrl: emulator && process.env.PAY_LIVE !== '1' ? process.env.PAY_MOCK_URL || 'http://127.0.0.1:5597' : null,
});
export const pay = onCall({ region: 'asia-northeast3', maxInstances: 2, concurrency: 40, memory: '256MiB', timeoutSeconds: 60, cors: emulator ? true : origins, ...(emulator ? {} : { serviceAccount: 'pay-fn@' }) }, async req => {
  const { action, ...args } = req.data || {};
  let me = { role: 'customer' };
  if (req.auth && !req.auth.token.firebase?.sign_in_provider?.includes('anonymous')) {
    const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
    if (u?.role === 'admin' && u.active === true) me = { role: 'admin', uid: req.auth.uid, email: req.auth.token.email || '' };
  }
  try { return await payService.run(action, args, me); }
  catch (e) {
    if (e instanceof PayError || e instanceof MarketError) throw new HttpsError(e.grpc, e.message, { code: e.code });
    logger.error('pay 처리 실패', { action: String(action).slice(0, 20), name: e?.name, code: e?.code });
    throw new HttpsError('internal', '서버에서 처리하지 못했습니다.', { code: 'internal' });
  }
});

// 차량 링크 미리보기(카카오톡 등). 공개 차량의 공개 정보만 읽는다. 읽기 전용 서비스 계정(share-fn, datastore.viewer)
const SITE = process.env.SITE_URL || 'https://collinsst10-cmyk.github.io/partners/';
export const share = onRequest({ region: 'asia-northeast3', maxInstances: 2, concurrency: 40, memory: '256MiB', timeoutSeconds: 10, ...(emulator ? {} : { serviceAccount: 'share-fn@' }) }, async (req, res) => {
  // 검색엔진용 차량 목록(sitemap): ?map=1. 공개 판매 중 차량 주소만
  if (req.query.map === '1') {
    try {
      const q = await db.collection('vehicles').where('published', '==', true).limit(500).get();
      return res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(sitemap(SITE, q.docs.map(d => ({ id: d.id, ...d.data() }))));
    } catch (e) { logger.warn('sitemap', e.message); return res.status(503).send(''); }
  }
  const id = String(req.query.id || ''), site = SITE;
  const self = `https://${req.get('host')}${emulator ? '/' + process.env.GCLOUD_PROJECT + '/asia-northeast3' : ''}/share?id=${encodeURIComponent(id)}`;
  let v = null, img = '', brand = 'PARTNERS';
  if (ID_RE.test(id)) try {
    const [d, h] = await Promise.all([db.doc(`vehicles/${id}`).get(), db.doc('homepageSettings/main').get()]);
    v = d.exists ? d.data() : null; brand = (h.exists && h.data().brandName) || brand;
    if (listed(v) && v.cover?.mid) img = `https://firebasestorage.googleapis.com/v0/b/${process.env.STORAGE_BUCKET || `${process.env.GCLOUD_PROJECT}.firebasestorage.app`}/o/${encodeURIComponent(`vehicles/${id}/${v.cover.mid}_m.jpg`)}?alt=media`;
  } catch (e) { logger.warn('share', e.message); v = null; }
  res.set('Cache-Control', 'public, max-age=300, s-maxage=600').set('X-Robots-Tag', 'noindex').type('html')
    .send(sharePage({ id: ID_RE.test(id) ? id : '', v, site, self, img, brand }));
});

// 알림(notify): 업무앱 푸시(새 문의·상담), 고객 문자·알림톡(입고·가격 인하), 운영관리 발송 설정(대표만)
const notify = createNotify({
  db, FieldValue, site: SITE, test: emulator, fetch: globalThis.fetch,
  secrets: emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT, { prefix: 'notify' }),
  messaging: emulator ? null : getMessaging(),
  log: (m, d) => logger.error(m, d),
});
const nOpt = { region: 'asia-northeast3', maxInstances: 2, memory: '256MiB', timeoutSeconds: 60, ...(emulator ? {} : { serviceAccount: 'notify-fn@' }) };
const quiet = (what, fn) => async ev => { try { await fn(ev); } catch (e) { logger.error(`notify ${what} 실패`, { name: e?.name, code: e?.code, msg: String(e?.message).slice(0, 120) }); } };
// AI AGENT(v5.60, docs/AI_AGENT.md): 같은 접수 이벤트를 한 함수에서 처리한다(푸시는 기존대로, 업무 생성은 따로 실패해도 푸시·접수에 영향 없음). 기본 꺼짐(appSettings/agent.enabled)
const agent = createAgent({ db, FieldValue, ai: aiService, site: SITE, push: (to, m) => notify.pushTo(to, m), log: (m, d) => logger.warn(m, d) });
export const notifyLead = onDocumentCreated({ ...nOpt, document: 'leads/{id}' }, async ev => {
  await Promise.all([quiet('lead', () => ev.data?.data()?.origin === 'web' && notify.push('lead', ev.data.data(), ev.params.id))(ev), quiet('agent-lead', () => agent.onLead(ev.params.id))(ev)]);
});
// 상담 기록·상태·다음 연락일이 바뀌면 업무를 다시 맞춘다(현재 문서 기준이라 늦거나 순서가 바뀐 이벤트도 결과가 같다). 꺼져 있으면 설정 한 번만 읽고 끝
export const agentLead = onDocumentUpdated({ ...nOpt, maxInstances: 1, document: 'leads/{id}' }, quiet('agent-lead-upd', ev => {
  const b = ev.data?.before?.data() || {}, a = ev.data?.after?.data() || {};
  if (b.status === a.status && b.nextAt === a.nextAt && (b.log?.length || 0) === (a.log?.length || 0) && b.noContact === a.noContact) return; // AI 정리·메모 등은 무시
  return agent.sync('L', ev.params.id);
}));
export const agentCustomer = onDocumentWritten({ ...nOpt, maxInstances: 1, document: 'customers/{id}' }, quiet('agent-cust', ev => {
  const b = ev.data?.before?.data() || {}, a = ev.data?.after?.data() || {};
  if (ev.data?.before?.exists && ev.data?.after?.exists && b.stage === a.stage && b.nextAt === a.nextAt && b.noContact === a.noContact) return;
  return agent.sync('C', ev.params.id);
}));
export const notifyConsult = onDocumentCreated({ ...nOpt, document: 'consults/{id}' }, quiet('consult', ev => notify.push('consult', ev.data?.data() || {}, ev.params.id)));
// 진행 중인 상담에 고객이 새 글(관심차량 문의를 이어서 보낸 경우 포함)을 남기면 대표에게. 대표가 읽은 뒤 첫 글만
// 대표가 답하면(고객이 알림을 켠 대화만, 고객이 읽은 뒤 첫 답장) 고객 휴대폰에(v4.46). 같은 함수라 새 서비스·권한 설정이 없다
export const notifyConsultMsg = onDocumentUpdated({ ...nOpt, document: 'consults/{id}' }, quiet('consult-msg', ev => {
  const b = ev.data?.before?.data(), a = ev.data?.after?.data();
  if (freshMsg(b, a)) return notify.push('msg', a, ev.params.id);
  if (freshReply(b, a)) return notify.reply(a, ev.params.id);
}));
export const notifyVehicle = onDocumentUpdated({ ...nOpt, document: 'vehicles/{id}' }, quiet('vehicle', ev => notify.onVehicle(ev.params.id, ev.data?.before?.data(), ev.data?.after?.data())));
// 회원 관리 일정 알림: 매일 오전 10시(한국) 한 번. 예약(Cloud Scheduler)은 실행 계정 전체 주소만 받는다. 알림 동의 회원 문서만 읽어 7일 전·하루 전 일정을 푸시. 재시도 없음(중복 발송 방지)
// v5.60: 같은 예약 작업을 매시 실행으로 바꿔 AI AGENT 기한 확인·브리핑에 함께 쓴다(새 예약 작업 없음). 회원 일정 알림은 그대로 10시 한 번
export const notifyCare = onSchedule({ ...nOpt, ...(emulator ? {} : { serviceAccount: 'notify-fn@partners-8333e.iam.gserviceaccount.com' }), maxInstances: 1, schedule: '0 * * * *', timeZone: 'Asia/Seoul', retryCount: 0 }, async () => {
  if (new Date(Date.now() + 9 * 36e5).getUTCHours() === 10) await quiet('care', () => notify.careReminders())();
  await quiet('agent-sweep', () => agent.sweep())();
});
// 회원 요청(v4.29): 업무앱에 알리고, 제휴 매장 예약이면 그 매장 휴대폰에도(매장이 /shop/ 링크에서 알림을 켠 경우)
const shopSvc = createShopService({ db, FieldValue, site: SITE, messaging: emulator ? null : getMessaging(), log: (m, d) => logger.warn(m, d) });
export const notifyMemberReq = onDocumentCreated({ ...nOpt, document: 'memberRequests/{id}' }, quiet('mreq', async ev => { const d = ev.data?.data() || {}; await Promise.all([notify.push('mreq', d, ev.params.id), shopSvc.onRequest(ev.params.id, d)]); }));
// 제휴 매장 전용 화면(/shop/?k=): 로그인 없이 링크 key로 그 매장 요청만 보고 확정한다
export const shop = onCall({ ...nOpt, concurrency: 20, cors: emulator ? true : origins }, async req => {
  const { action, ...args } = req.data || {};
  try { return await shopSvc.run(action, args); }
  catch (e) {
    if (e instanceof ShopError) throw new HttpsError(e.grpc, e.message);
    logger.error('shop 처리 실패', { action: String(action).slice(0, 20), name: e?.name, code: e?.code });
    throw new HttpsError('internal', '잠시 후 다시 시도해 주세요.');
  }
});
// 중국산 FSD 국내 승인 표시가 처음 생기면 알림을 켠 회원에게 한 번(v4.33)
export const notifyFsd = onDocumentUpdated({ ...nOpt, maxInstances: 1, document: 'teslaNews/feed' }, quiet('fsd', ev => !ev.data?.before?.data()?.krcn && !!ev.data?.after?.data()?.krcn && notify.fsdApproved()));
export const notifyAdmin = onCall({ ...nOpt, maxInstances: 1, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  const me = { owner: u?.role === 'admin' && u.active === true && u.owner === true };
  const { action, ...args } = req.data || {};
  try { return await notify.run(action, args, me); }
  catch (e) {
    if (e instanceof NotifyError || e instanceof MarketError) throw new HttpsError(e.grpc, e.message);
    logger.error('notifyAdmin 처리 실패', { action: String(action).slice(0, 20), name: e?.name });
    throw new HttpsError('internal', '서버에서 처리하지 못했습니다.');
  }
});

// AI AGENT 화면(PC·업무앱): 요청마다 users 문서를 다시 읽어 권한을 정한다. owner는 owner == true 계정만(개발 기간 예외를 적용하지 않음)
// 예시 미리보기(demo)는 화면이 가짜 자료로만 그리며, 서버는 demo 요청을 받으면 아무것도 읽거나 쓰지 않는다
export const agentApi = onCall({ ...nOpt, maxInstances: 1, timeoutSeconds: 120, ...(emulator ? {} : { serviceAccount: 'ai-func@' }), cors: emulator ? true : origins }, async req => {
  if (req.data?.demo === true) throw new HttpsError('failed-precondition', '예시 미리보기에서는 서버를 쓰지 않습니다.');
  if (!req.auth || req.auth.token.firebase?.sign_in_provider?.includes('anonymous')) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const perm = { talk: true, ...(u.perm || {}) };
  const me = { uid: req.auth.uid, email: req.auth.token.email || '', who: `a:${req.auth.uid}`, role: u.owner === true ? 'owner' : u.kind === 'staff' ? 'staff' : 'admin', talk: perm.talk === true };
  const { action, ...args } = req.data || {};
  try { return await agent.run(action, args, me); }
  catch (e) {
    if (e instanceof AgentError) throw new HttpsError(e.grpc, e.message, { code: e.code });
    logger.error('agent 처리 실패', { action: String(action).slice(0, 20), name: e?.name, code: e?.code });
    throw new HttpsError('internal', '서버에서 처리하지 못했습니다.');
  }
});

// 회원 NEWS(테슬라 소식): 매일 오전 8시(한국) 공개 RSS 제목·요약만 모아 AI가 짧은 한국어 소식으로(관리자 AI 예산). 새 기사가 없으면 AI를 부르지 않는다
export const teslaNews = onSchedule({ region: 'asia-northeast3', memory: '256MiB', timeoutSeconds: 120, maxInstances: 1, schedule: '0 8 * * *', timeZone: 'Asia/Seoul', retryCount: 0,
  ...(emulator ? {} : { serviceAccount: 'ai-func@partners-8333e.iam.gserviceaccount.com' }) }, async () => {
  try {
    const r = await collectNews({ db, fetch: globalThis.fetch, log: (m, d) => logger.warn(`teslaNews ${m}`, d),
      ai: async data => (await aiService.run('run', { task: 'tnews', data }, { role: 'admin', email: 'system', who: 'tnews' })).text });
    logger.info('teslaNews', r);
  } catch (e) { logger.error('teslaNews 실패', { name: e?.name, code: e?.code, msg: String(e?.message || '').slice(0, 120) }); }
});

// 수요 분석 월간 자동 조사(v5.110): 매달 16일 09:00(한국, 전월 이전등록 통계가 나오는 때) + 관리자 '지금 조사'(하루 한 번).
// Claude 웹 검색 → 출처로 숫자를 확인한 자료만 insights에 검토 대기로 쓴다. 관리자 AI 예산·AI CENTER 긴급 중지를 그대로 따른다
const drOpt = { region: 'asia-northeast3', memory: '256MiB', timeoutSeconds: 540, maxInstances: 1, ...(emulator ? {} : { serviceAccount: 'ai-func@partners-8333e.iam.gserviceaccount.com' }) };
const drRun = by => demandRun({ db, by, ai: async data => { const r = await aiService.run('run', { task: 'dresearch', data }, { role: 'admin', email: 'system', who: 'dresearch' }); return { ...r.text, won: r.cost || 0 }; } });
export const demandResearch = onCall({ ...drOpt, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const st = (await db.doc('appSettings/demandResearch').get()).data() || {};
  if (Date.now() - (st.running || 0) < 10 * 60e3) throw new HttpsError('resource-exhausted', '지금 조사하고 있습니다. 잠시 후 확인해 주세요.');
  if (Date.now() - (st.at || 0) < 20 * 3600e3) throw new HttpsError('resource-exhausted', '오늘 이미 조사했습니다. 내일 다시 조사할 수 있어요.');
  try { return await drRun('manual'); }
  catch (e) { logger.error('demandResearch 실패', { name: e?.name, code: e?.code, msg: String(e?.message || '').slice(0, 120) }); throw new HttpsError(e instanceof AiError ? 'failed-precondition' : 'internal', e instanceof AiError ? e.message : '조사하지 못했습니다.'); }
});
export const demandResearchMonthly = onSchedule({ ...drOpt, schedule: '0 9 16 * *', timeZone: 'Asia/Seoul', retryCount: 0 }, async () => {
  try { logger.info('demandResearch', await drRun('auto')); }
  catch (e) { logger.error('demandResearch 실패', { name: e?.name, code: e?.code, msg: String(e?.message || '').slice(0, 120) }); }
});

// CONTENT STUDIO 소재 수집(v4.69 PHASE 02): AI를 부르지 않는다(무료). 매일 08:20(회원 NEWS 다음) + 관리자가 'CONTENT STUDIO › 소재 새로 모으기'로 직접(10분에 한 번)
const csOpt = { region: 'asia-northeast3', memory: '256MiB', timeoutSeconds: 120, maxInstances: 1, ...(emulator ? {} : { serviceAccount: 'ai-func@partners-8333e.iam.gserviceaccount.com' }) };
const csRun = () => collectSources({ db, fetch: globalThis.fetch, ytKey: () => bizSecrets.get('youtube'), log: (m, d) => logger.warn(`contentCollect ${m}`, d) });
export const contentCollect = onCall({ ...csOpt, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const last = (await db.doc('appSettings/contentCollect').get()).data()?.at || 0;
  if (Date.now() - last < 10 * 60e3) throw new HttpsError('resource-exhausted', '방금 모았습니다. 10분 뒤에 다시 모을 수 있어요.');
  try { return await csRun(); }
  catch (e) { logger.error('contentCollect 실패', { name: e?.name, msg: String(e?.message || '').slice(0, 120) }); throw new HttpsError('internal', '소재를 모으지 못했습니다.'); }
});
export const contentCollectDaily = onSchedule({ ...csOpt, schedule: '20 8 * * *', timeZone: 'Asia/Seoul', retryCount: 0 }, async () => {
  try { logger.info('contentCollectDaily', await csRun()); } catch (e) { logger.error('contentCollectDaily 실패', { name: e?.name, msg: String(e?.message || '').slice(0, 120) }); }
  // AUTO PILOT(v4.79): 같은 스케줄러에서 하루 한 번(새 스케줄러·새 비용 없음). 유료 호출 없이 게시 예약 처리·성과 수집·오늘 작업 예약만 한다
  // 영상 편집(v5.2): 1주일 지난 원본·편집본을 지운다(서버에 쌓아 두지 않음, 완성본은 대표 PC에 저장)
  try { const r = await cutOf(tmpdir(), null).sweep(); if (r.length) logger.info('cutSweep', { n: r.length }); } catch (e) { logger.error('cutSweep 실패', { msg: String(e?.message || '').slice(0, 160) }); }
  try { const r = await pilot().tick(); logger.info('contentPilot', { day: r.day, task: r.task?.title || '', why: r.why }); } catch (e) { logger.error('contentPilot 실패', { msg: String(e?.message || '').slice(0, 160) }); }
});

// CONTENT STUDIO VISUAL ENGINE(v4.72): 관리자만. AI 이미지만 서버에서 만들고(승인액·하루·한 달 한도, 같은 조건 재사용, 실패분만 이어서), 진행은 contentJobs/{pid}
const voiceSecrets = emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT, { prefix: 'ai' }); // 외부 서비스 키: ai-typecast-key(음성), ai-openai-key(이미지)
const visual = createVisual({ db, FieldValue,
  save: (path, bytes, mime) => getStorage().bucket().file(path).save(bytes, { contentType: mime, resumable: false, metadata: { cacheControl: 'private, max-age=31536000' } }),
  gen: model => isOpenAi(model) ? openaiImage({ model, key: () => voiceSecrets.get('openai') }) : geminiImage({ project: process.env.GCLOUD_PROJECT, model }), // OpenAI 이미지: 키는 ai-openai-key(글 기획용과 같은 키)
  fx: async () => +(await db.doc('aiCache/fx-usdkrw').get()).data()?.rate || 1450 });
export const contentVisual = onCall({ ...csOpt, memory: '512MiB', timeoutSeconds: 540, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {};
  try { return await visual.run({ pid: d.pid, items: d.items, approvedWon: d.approvedWon, look: d.look && typeof d.look === 'object' ? d.look : {}, by: req.auth.uid }); }
  catch (e) {
    if (e instanceof VisualError) throw new HttpsError(e.code === 'busy' ? 'failed-precondition' : e.code === 'bad-request' ? 'invalid-argument' : 'unavailable', e.message);
    logger.error('contentVisual 실패', { msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '이미지를 만들지 못했습니다.');
  }
});

// CONTENT STUDIO MOTION ENGINE(v4.73): 관리자가 시작·조회·취소·다시 → 장면마다 트리거 문서(contentJobs/m_{pid}/scenes/*)로 서버가 따로 렌더(앱을 닫아도 계속)
const IMG_HOSTS = ['firebasestorage.googleapis.com', 'storage.googleapis.com'];
const motionStore = dir => ({
  async image(bg) {
    if (bg?.path && /^(content|vehicles|media)\//.test(bg.path)) { const [b] = await getStorage().bucket().file(bg.path).download(); return b; }
    const u = new URL(bg?.url || ''); if (u.protocol !== 'https:' || !IMG_HOSTS.includes(u.hostname)) throw new Error('host');
    const r = await fetch(u, { signal: AbortSignal.timeout(30e3) }); if (!r.ok) throw new Error(`img ${r.status}`); return Buffer.from(await r.arrayBuffer());
  },
  put: (path, file, mime) => getStorage().bucket().upload(file, { destination: path, resumable: false, metadata: { contentType: mime, cacheControl: 'private, max-age=31536000' } }),
  get: (path, file) => getStorage().bucket().file(path).download({ destination: file }),
  write: (file, bytes) => writeFile(file, bytes),
  putBytes: (path, bytes, mime) => getStorage().bucket().file(path).save(bytes, { contentType: mime, resumable: false, metadata: { cacheControl: 'private, max-age=31536000' } }),
});
const motionOf = (dir, render) => createMotion({ db, FieldValue, store: motionStore(dir), render, tmp: n => pjoin(dir, n),
  veo: model => veoVideo({ project: process.env.GCLOUD_PROJECT, model }), tts: () => googleTts({ project: process.env.GCLOUD_PROJECT }), secrets: voiceSecrets, tcast: () => typecastTts({ key: () => voiceSecrets.get('typecast') }), fx: async () => +(await db.doc('aiCache/fx-usdkrw').get()).data()?.rate || 1450 });
const noRender = { scene: () => { throw new Error('no'); } };
export const contentMotion = onCall({ ...csOpt, memory: '512MiB', cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {}, m = motionOf(tmpdir(), noRender);
  try {
    if (d.action === 'start') return await m.start({ pid: d.pid, board: d.board === 'long' ? 'long' : 'vert', approvedWon: d.approvedWon, by: req.auth.uid });
    if (d.action === 'cancel') return await m.cancel({ pid: d.pid });
    if (d.action === 'retry') return await m.retry({ pid: d.pid, force: d.force === true });
    if (d.action === 'addAudio') return await m.addAudio({ ...d, by: req.auth.uid });
    if (d.action === 'voice') return await m.voice({ op: d.op, key: d.key, voice: d.voice });
    return await m.status({ pid: d.pid });
  } catch (e) {
    if (e instanceof MotionError) throw new HttpsError(e.code === 'busy' ? 'failed-precondition' : e.code === 'bad-request' ? 'invalid-argument' : 'unavailable', e.message);
    logger.error('contentMotion 실패', { msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '영상 작업을 처리하지 못했습니다.');
  }
});
// CONTENT STUDIO PUBLISH(v4.76): 승인된 콘텐츠의 게시 요청·직접 올린 주소 기록·취소·확인. 같은 콘텐츠·플랫폼은 한 번만.
// 플랫폼 어댑터(YouTube 업로드·Instagram 게시)는 계정 동의·검수 뒤에 여기서 붙인다. 지금은 붙이지 않았으므로 실제 외부 게시는 일어나지 않는다
const publisher = createPublish({ db, adapters: {}, settings: async () => (await db.doc('appSettings/contentPublish').get()).data() || {} });
export const contentPublish = onCall({ ...csOpt, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {}, platform = d.platform === 'instagram' ? 'instagram' : 'youtube';
  try {
    if (d.action === 'request') { const r = await publisher.request({ pid: d.pid, platform, meta: d.meta, at: d.at ?? null, mode: d.mode === 'manual' ? 'manual' : 'api', url: String(d.url || ''), by: req.auth.uid, owner: u.owner === true }); if (r.state === 'queued') await publisher.run(d.pid, platform); return { ...(await publisher.status({ pid: d.pid })), conn: await publisher.connected() }; }
    if (d.action === 'cancel') await publisher.cancel({ pid: d.pid, platform });
    if (d.action === 'resolve') await publisher.resolve({ pid: d.pid, platform, posted: d.posted === true, url: String(d.url || '') });
    return { ...(await publisher.status({ pid: d.pid })), conn: await publisher.connected() };
  } catch (e) {
    if (e instanceof PublishError) throw new HttpsError(e.code === 'duplicate' ? 'already-exists' : e.code === 'forbidden' ? 'permission-denied' : e.code === 'bad-request' ? 'invalid-argument' : 'failed-precondition', e.message);
    logger.error('contentPublish 실패', { msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '게시를 처리하지 못했습니다.');
  }
});
// CONTENT STUDIO ANALYTICS(v4.77): 게시한 콘텐츠의 성과 수집(YouTube 공개 통계·채널 분석, 무료 API)과 직접 입력. 기존 유튜브 분석과 같은 키·동의를 쓰므로 그 서비스 계정으로 돈다
const statsOf = () => createStats({ db,
  yt: youtubePublic({ key: () => bizSecrets.get('youtube') }),
  ytPrivate: youtubePrivate({ channel: YOUTUBE_CHANNEL_ID, token: async () => {
    const raw = await bizSecrets.get('youtube-oauth'); if (!raw) return ''; const st = JSON.parse(raw), cl = await oauthClient(bizSecrets) || { client_id: st.client_id, client_secret: st.client_secret };
    if (!cl.client_id || !cl.client_secret || !st.refresh_token) return ''; return (await tokenRequest({ ...cl, refresh_token: st.refresh_token, grant_type: 'refresh_token' })).access_token || '';
  } }) });
export const contentStats = onCall({ ...bizOptions, timeoutSeconds: 60, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {};
  try { return d.action === 'manual' ? await statsOf().manual({ pid: d.pid, platform: d.platform, values: d.values || {} }) : await statsOf().collect({ force: d.force === true }); }
  catch (e) { if (e instanceof StatsError) throw new HttpsError(e.code === 'bad-request' ? 'invalid-argument' : 'unavailable', e.message); logger.error('contentStats 실패', { msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '성과를 처리하지 못했습니다.'); }
});
// CONTENT STUDIO AUTO PILOT(v4.79): 작업 처리(제작으로 넘김·건너뜀)와 대표의 '지금 실행'. AI 아이디어 자동 생성 어댑터(ideas)는 붙이지 않았다 → 유료 호출 없음
const pilot = () => createPilot({ db, hooks: { publish: () => publisher.tick(), stats: () => statsOf().collect() }, ideas: null });
export const contentPilot = onCall({ ...csOpt, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {};
  try {
    if (d.action === 'run') { if (u.owner !== true) throw new PilotError('forbidden', '대표 계정만 실행할 수 있습니다.'); const r = await pilot().tick(); return { day: r.day, task: r.task ? { title: r.task.title } : null, why: r.why }; }
    return await pilot().mark({ day: d.day, state: d.action === 'made' ? 'made' : 'dismissed', projectId: d.projectId });
  } catch (e) { if (e instanceof PilotError) throw new HttpsError(e.code === 'forbidden' ? 'permission-denied' : 'invalid-argument', e.message); logger.error('contentPilot 실패', { msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '자동 운영을 처리하지 못했습니다.'); }
});
// CONTENT STUDIO 촬영 영상 AI 편집(v5.2): 관리자가 올린 원본(content/{pid}/raw/) → 받아 적기(유료, 승인액·한도 안) → 잘라 붙이기·자막(무료). 작업 contentJobs/c_{pid}, 트리거 문서 cuts/*
const gcsUrl = async path => { const b = getStorage().bucket(), r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } }), t = await r.json(); return { url: `https://storage.googleapis.com/storage/v1/b/${b.name}/o/${encodeURIComponent(path)}?alt=media`, headers: { Authorization: `Bearer ${t.access_token}` } }; };
const cutOf = (dir, ff) => createCut({ db, FieldValue, ff, tmp: n => pjoin(dir, n), stt: () => googleStt({ project: process.env.GCLOUD_PROJECT }), fx: async () => +(await db.doc('aiCache/fx-usdkrw').get()).data()?.rate || 1450,
  store: { url: gcsUrl, get: (path, file) => getStorage().bucket().file(path).download({ destination: file }), del: path => getStorage().bucket().file(path).delete({ ignoreNotFound: true }), delPrefix: prefix => getStorage().bucket().deleteFiles({ prefix, force: true }),
    put: (path, file, mime, name) => getStorage().bucket().upload(file, { destination: path, resumable: true, metadata: { contentType: mime, cacheControl: 'private, max-age=31536000', ...(name ? { contentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}) } }) } });
export const contentCut = onCall({ ...csOpt, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const d = req.data || {}, c = cutOf(tmpdir(), null);
  try {
    if (d.action === 'start') return await c.start({ pid: d.pid, approvedWon: d.approvedWon, by: req.auth.uid });
    if (d.action === 'clean') return await c.clean({ pid: d.pid });
    if (d.action === 'render') return await c.render({ pid: d.pid, ranges: d.ranges, caps: d.caps, texts: d.texts, style: d.style, by: req.auth.uid });
    return await c.status({ pid: d.pid });
  } catch (e) {
    if (e instanceof CutError) throw new HttpsError(e.code === 'busy' ? 'failed-precondition' : 'invalid-argument', e.message);
    logger.error('contentCut 실패', { msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '영상 편집을 처리하지 못했습니다.');
  }
});
// 원본은 Storage에서 바로 읽고(내려받지 않음), 영상을 조각으로 나눠 여러 인스턴스가 동시에 만든다. 마지막 잇기는 편집본 전체를 임시 폴더(메모리)에 두므로 16GiB
export const contentCutWork = onDocumentCreated({ ...csOpt, document: 'contentJobs/{jid}/cuts/{tid}', memory: '16GiB', cpu: 4, concurrency: 1, timeoutSeconds: 540, maxInstances: 6, retry: false }, async ev => {
  const jid = ev.params.jid; if (!jid.startsWith('c_')) return;
  const dir = await mkdtemp(pjoin(tmpdir(), 'cut-'));
  try { logger.info('cut', { jid, r: await cutOf(dir, await import('./lib/cut-render.js')).work(jid.slice(2), ev.data?.data() || {}) }); }
  catch (e) { logger.error('contentCutWork 실패', { jid, msg: String(e?.message || '').slice(0, 200) }); }
  finally { await rm(dir, { recursive: true, force: true }); }
});
export const contentMotionWork = onDocumentCreated({ ...csOpt, document: 'contentJobs/{jid}/scenes/{tid}', memory: '2GiB', cpu: 2, concurrency: 1, timeoutSeconds: 540, maxInstances: 4, retry: false }, async ev => { // concurrency 1: 한 인스턴스가 장면 하나만 그린다(v4.81, 실제 운영에서 9개 동시 렌더로 메모리 초과)
  const jid = ev.params.jid; if (!jid.startsWith('m_')) return;
  const dir = await mkdtemp(pjoin(tmpdir(), 'mv-'));
  try { const R = await import('./lib/motion-render.js'); logger.info('motion', { jid, r: await motionOf(dir, { scene: R.renderScene, probe: R.probe, thumb: R.thumb, concat: R.concat, trimVoice: R.trimVoice, audioDur: R.audioDur, sfx: R.sfx, mix: R.mix, audioStats: R.audioStats }).work(jid.slice(2), ev.data?.data() || {}) }); }
  catch (e) { logger.error('contentMotionWork 실패', { jid, msg: String(e?.message || '').slice(0, 200) }); }
  finally { await rm(dir, { recursive: true, force: true }); }
});

// CONTENT STUDIO 2.0(v5.70): 멀티 AI 영상 제작 — 공급자·모델 레지스트리, 장면별 추천, AI DIRECTOR 스토리보드, STYLE LOCK, MODEL ARENA, 음성 설정, 프리미엄 예산, 품질 검사, 성과.
// 관리자만. 키 등록·모델 켜기·프리미엄 예산·프리미엄 승인은 대표만(서버에서 확인). 유료 생성은 견적 → 승인 → 예약 → 제출 순서로만
import { createStudio, StudioError } from './lib/cs2/service.js';
import { AdapterError } from './lib/cs2/adapters.js';
import { spawn } from 'node:child_process';
const ffRun = async args => { const ff = (await import('ffmpeg-static')).default; return new Promise((ok, no) => { const p = spawn(ff, args); let e = ''; p.stderr.on('data', d => { e += d; if (e.length > 4e6) e = e.slice(-2e6); }); p.on('close', () => ok(e)); p.on('error', no); }); };
const studioOf = me => createStudio({ db, FieldValue, secrets: voiceSecrets, fetch: globalThis.fetch,
  put: (path, bytes, mime) => getStorage().bucket().file(path).save(bytes, { contentType: mime, resumable: false, metadata: { cacheControl: 'private, max-age=31536000' } }),
  ai: async (task, data) => { const r = await aiService.run('run', { task, data }, me); return { text: r.text, won: r.won || 0 }; },
  fx: async () => +(await db.doc('aiCache/fx-usdkrw').get()).data()?.rate || 1450,
  veo: model => veoVideo({ project: process.env.GCLOUD_PROJECT, model }), tcast: () => typecastTts({ key: () => voiceSecrets.get('typecast') }), ff: ffRun,
  fetchFile: async path => { const f = pjoin(await mkdtemp(pjoin(tmpdir(), 'qc-')), 'final.mp4'); await getStorage().bucket().file(path).download({ destination: f }); return f; },
  // 참고 이미지 주소(15분). 서명에는 ai-func의 서명 권한(iam.serviceAccounts.signBlob)이 필요 → 배포 때 확인(없으면 참고 이미지 없이 만들지 않고 실패로 보임)
  signUrl: async path => (await getStorage().bucket().file(path).getSignedUrl({ action: 'read', expires: Date.now() + 15 * 60e3 }))[0] });
export const studio = onCall({ ...csOpt, memory: '1GiB', timeoutSeconds: 300, cors: emulator ? true : origins }, async req => {
  if (!req.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
  if (u?.role !== 'admin' || u.active !== true) throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  const me = { role: 'admin', uid: req.auth.uid, email: req.auth.token.email || '', who: `a:${req.auth.uid}`, owner: u.owner === true || (DEV_FULL && u.kind !== 'staff') };
  const { action, ...args } = req.data || {}, S = studioOf(me), f = typeof action === 'string' && Object.hasOwn(S, action) ? S[action] : null;
  if (!f) throw new HttpsError('invalid-argument', '지원하지 않는 요청입니다.');
  try { return await f(args, me); }
  catch (e) {
    if (e instanceof StudioError) throw new HttpsError(e.code === 'denied' ? 'permission-denied' : e.code === 'busy' ? 'failed-precondition' : e.code === 'unavailable' ? 'unavailable' : 'invalid-argument', e.message);
    if (e instanceof AiError) throw new HttpsError(e.grpc, e.message, { code: e.code });
    if (e instanceof AdapterError || e instanceof MarketError) throw new HttpsError('failed-precondition', e.message);
    logger.error('studio 실패', { action: String(action).slice(0, 20), msg: String(e?.message || '').slice(0, 160) }); throw new HttpsError('internal', '처리하지 못했습니다.');
  }
});

// PC HOME 운영 통계(v5.150, functions/lib/homestats.js): 30분마다 이용 기록·접수·SNS 스냅숏을 일별로 모아 homeStats/summary 한 문서로.
// HOME 접속마다 전체 기록·외부 API를 읽지 않는다. 운영 브리핑은 하루 한 번(07시 이후 첫 실행) AI 문장(관리자 AI 예산·AI CENTER 긴급 중지·업무 끄기를 따름), 안 되면 규칙형 문장
export const homeStats = onSchedule({ region: 'asia-northeast3', memory: '256MiB', timeoutSeconds: 300, maxInstances: 1, schedule: '*/30 * * * *', timeZone: 'Asia/Seoul', retryCount: 0,
  ...(emulator ? {} : { serviceAccount: 'ai-func@partners-8333e.iam.gserviceaccount.com' }) }, async () => {
  try {
    const r = await createHomeStats({ io: homeIo(db), log: (m, d) => logger.warn(m, d),
      ai: async data => (await aiService.run('run', { task: 'homebrief', data }, { role: 'admin', email: 'system', who: 'homebrief' })).text }).run();
    logger.info('homeStats', r);
  } catch (e) { logger.error('homeStats 실패', { name: e?.name, code: e?.code, msg: String(e?.message || '').slice(0, 160) }); }
});
