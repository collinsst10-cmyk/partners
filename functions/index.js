// 서버 함수: market(시장분석, 관리자 전용), ai(AI 작업, 관리자·고객 예산 분리), share(차량 링크 미리보기), pay(계약금 결제·환불). 외부 API 키는 이 안에서만 쓴다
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
import { sharePage, listed, ID_RE } from './lib/share.js';
import { createPayService, PayError } from './lib/pay.js';
import { createBusinessHome } from './lib/business-home.js';
import { createYouTubeOAuth } from './lib/youtube-oauth.js';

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
  store: createAiStore(db, FieldValue),
  secrets: emulator ? memorySecrets() : secretManager(process.env.GCLOUD_PROJECT, { prefix: 'ai' }),
  fetch: globalThis.fetch, test: emulator,
  baseUrl: emulator && process.env.AI_LIVE !== '1' ? process.env.AI_MOCK_URL || 'http://127.0.0.1:5598' : null,
});
export const ai = onCall({ region: 'asia-northeast3', maxInstances: 2, concurrency: 40, memory: '256MiB', timeoutSeconds: 60, cors: emulator ? true : origins, ...(emulator ? {} : { serviceAccount: 'ai-func@' }) }, async req => {
  const { action, ...args } = req.data || {};
  let me = { role: 'customer', who: typeof args.sid === 'string' ? `c:${args.sid.slice(0, 24)}` : '', app: !!req.app };
  if (req.auth && !req.auth.token.firebase?.sign_in_provider?.includes('anonymous')) {
    const u = (await db.doc(`users/${req.auth.uid}`).get()).data();
    if (u?.role === 'admin' && u.active === true) me = { role: 'admin', uid: req.auth.uid, email: req.auth.token.email || '', who: `a:${req.auth.uid}` };
  }
  // 고객은 작업 실행만 할 수 있다(설정·키·사용량은 관리자)
  if (me.role !== 'admin' && action !== 'run') throw new HttpsError('permission-denied', '관리자만 사용할 수 있습니다.');
  try { return await aiService.run(action, args, me); }
  catch (e) {
    if (e instanceof AiError || e instanceof MarketError) throw new HttpsError(e.grpc, e.message, { code: e.code });
    logger.error('ai 처리 실패', { action: String(action).slice(0, 20), task: String(args.task).slice(0, 20), name: e?.name, code: e?.code });
    throw new HttpsError('internal', '서버에서 처리하지 못했습니다.', { code: 'internal' });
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
export const share = onRequest({ region: 'asia-northeast3', maxInstances: 2, concurrency: 40, memory: '256MiB', timeoutSeconds: 10, ...(emulator ? {} : { serviceAccount: 'share-fn@' }) }, async (req, res) => {
  const id = String(req.query.id || ''), site = process.env.SITE_URL || 'https://collinsst10-cmyk.github.io/partners/';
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
