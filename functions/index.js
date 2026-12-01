// 시장분석 서버 함수. 관리자만 호출할 수 있고, 외부 API 키는 이 안에서만 쓴다
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/https';
import { logger } from 'firebase-functions';
import { createService } from './lib/service.js';
import { createStore } from './lib/store.js';
import { secretManager, memorySecrets } from './lib/secrets.js';
import { MarketError } from './lib/errors.js';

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
