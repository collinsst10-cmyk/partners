// 서버 함수를 테스트용으로 띄운다(functions 에뮬레이터가 켜지지 않는 환경용). functions 폴더의 실제 코드를 그대로 쓴다
// 실행: functions 폴더에서 npm i 한 뒤 FN_DIR=<functions 경로> node tests/fn-host.mjs
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.resolve(process.env.FN_DIR || 'functions');
Object.assign(process.env, { FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-partners', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' });
const express = createRequire(path.join(dir, 'node_modules/firebase-functions/package.json'))('express');
const { market } = await import(pathToFileURL(path.join(dir, 'index.js')));
const app = express(); app.use(express.json({ verify: (q, r, b) => { q.rawBody = b; } }));
app.all('/demo-partners/asia-northeast3/market', (q, r) => market(q, r));
app.listen(5001, '127.0.0.1', () => console.log('ready'));
