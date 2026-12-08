// 서버 함수: market(시장분석, 관리자 전용), ai(AI 작업, 관리자·고객 예산 분리). 외부 API 키는 이 안에서만 쓴다
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/https';
import { logger } from 'firebase-functions';
import { createService } from './lib/service.js';
import { createStore } from './lib/store.js';
import { secretManager, memorySecrets } from './lib/secrets.js';
import { MarketError } from './lib/errors.js';
import { createAiService } from './lib/ai/service.js';
import { createAiStore } from './lib/ai/store.js';
import { AiError } from './lib/ai/errors.js';

const db = getFirestore(initializeApp());
const emulator = process.env.FUNCTIONS_EMULATOR === 'true';
const origins = ['https://collinsst10-cmyk.github.io', ...(process.env.MARKET_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)];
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
