// 계약금 결제 화면 흐름(고객 바로구매 → 계약금 결제 → 성공·카드 거절·고객 취소, 관리자 환불 화면). 실제 결제 없음:
// 브라우저의 토스 결제위젯은 모의 객체로 바꾸고, 서버 함수(pay)는 모의 결제사(PAY_MOCK_URL)만 부른다.
// 실행: functions 에서 npm ci, 이 파일을 puppeteer-core 설치 폴더에 복사한 뒤 에뮬레이터(auth, firestore) 안에서
//   SITE=<저장소> FS=<포트> AU=<포트> FN=<포트> node e2e-pay.mjs   (CHROME 으로 Chrome 경로 지정)
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const SITE = path.resolve(process.env.SITE || '..'), FS = process.env.FS || 8080, AU = process.env.AU || 9099, FN = +(process.env.FN || 5001), WEB = +(process.env.WEB || 5551), MOCK = +(process.env.MOCK || 5597);
const OUT = process.env.OUT || '';
Object.assign(process.env, { FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-partners', FIRESTORE_EMULATOR_HOST: `127.0.0.1:${FS}`, FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${AU}`, PAY_MOCK_URL: `http://127.0.0.1:${MOCK}` });
const T = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/json' };
http.createServer((q, r) => { let p = path.join(SITE, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } let b = d; if (p.endsWith('.js')) b = d.toString().replace(/'127\.0\.0\.1', 8080/g, `'127.0.0.1', ${FS}`).replace(/127\.0\.0\.1:9099/g, `127.0.0.1:${AU}`).replace(/'127\.0\.0\.1', 5001/g, `'127.0.0.1', ${FN}`); r.writeHead(200, { 'Content-Type': (T[path.extname(p)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(b); }); }).listen(WEB, '127.0.0.1');
// 모의 결제사: paymentKey가 fail로 시작하면 카드사 거절
http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { const j = b ? JSON.parse(b) : {}, out = (s, x) => { r.statusCode = s; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); };
  if (q.url === '/v1/payments/confirm') return j.paymentKey.startsWith('fail') ? out(400, { code: 'REJECT_CARD_COMPANY', message: '카드사에서 승인을 거절했어요.' }) : out(200, { status: 'DONE', orderId: j.orderId, totalAmount: j.amount, method: '카드', approvedAt: '2026-12-12T10:00:00+09:00' });
  if (/\/cancel$/.test(q.url)) return out(200, { status: 'CANCELED' }); out(404, {}); }); }).listen(MOCK, '127.0.0.1');
const fnDir = path.join(SITE, 'functions'), req = createRequire(path.join(fnDir, 'package.json'));
const express = createRequire(path.join(fnDir, 'node_modules/firebase-functions/package.json'))('express');
const { pay } = await import(pathToFileURL(path.join(fnDir, 'index.js')));
const app = express(); app.use((q, r, n) => { r.set('Access-Control-Allow-Origin', '*').set('Access-Control-Allow-Headers', '*'); q.method === 'OPTIONS' ? r.end() : n(); }); app.use(express.json());
app.post('/demo-partners/asia-northeast3/pay', (q, r) => pay(q, r)); app.listen(FN, '127.0.0.1');
const { getFirestore } = await import(pathToFileURL(req.resolve('firebase-admin/firestore'))), db = getFirestore();

await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' }); await fetch(`http://127.0.0.1:${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const boss = (await (await fetch(`http://127.0.0.1:${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'boss@partners.test', password: 'test1234', returnSecureToken: true }) })).json()).localId;
const V = (x = {}) => ({ stockNo: 'P-1', isTest: false, stage: 'complete', model: 'Model Y', trim: 'Long Range', year: 2023, km: 21000, price: 4890, status: 'available', published: true, deletedAt: null, rev: 1, cover: { mid: 'a', actual: true }, legal: { plate: '12가3456', lien: 'none', presentationNo: '1', inspectionNo: '1', saleType: 'direct' }, createdAt: new Date(), ...x });
await Promise.all([
  db.doc(`users/${boss}`).set({ role: 'admin', active: true, owner: true, name: '대표' }),
  db.doc('homepageSettings/main').set({ formsOpen: true, brandName: 'PARTNERS' }),
  db.doc('dealerProfiles/main').set({ name: '홍대표', phone: '01011112222', kakao: '', employeeNo: '1', company: 'PARTNERS', companyAddress: '서울', companyPhone: '0212345678' }),
  db.doc('appSettings/payment').set({ enabled: true, deposit: 100, refundText: '' }),
  db.doc('vehicles/payok0001').set(V()), db.doc('vehicles/payno0002').set(V({ stockNo: 'P-2', model: 'Model 3', trim: 'RWD', price: 3290 })),
]);
await pay.run({ data: { action: 'setKey', key: 'test_gsk_e2e_mock_only' }, auth: { uid: boss, token: { email: 'boss@partners.test', firebase: { sign_in_provider: 'password' } } }, rawRequest: {} });

let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.message); } };
const ok = (c, m) => { if (!c) throw new Error(m); };
const CH = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const br = await puppeteer.launch({ executablePath: CH, headless: true, args: ['--no-sandbox'] });
const pg = await br.newPage(); await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const errs = []; pg.on('pageerror', e => errs.push(e.message));
// 토스 결제위젯 대신: 결제수단 영역을 그리고, 결제 요청 시 성공·실패 주소로 이동(모드: ok | decline | cancel)
await pg.evaluateOnNewDocument(() => {
  let amt = 0;
  window.TossPayments = Object.assign(ck => ({ widgets: () => ({
    setAmount: async a => { amt = a.value; window.__amt = amt; window.__ck = ck; },
    renderPaymentMethods: async o => { document.querySelector(o.selector).innerHTML = '<p style="color:#000;padding:12px">모의 결제수단(카드·간편결제)</p>'; },
    renderAgreement: async o => { document.querySelector(o.selector).innerHTML = '<p style="color:#000;padding:8px">모의 약관 동의</p>'; },
    requestPayment: async o => { const m = sessionStorage.getItem('mode') || 'ok', u = new URL(m === 'ok' || m === 'decline' ? o.successUrl : o.failUrl);
      if (m === 'cancel') { u.searchParams.set('code', 'PAY_PROCESS_CANCELED'); u.searchParams.set('message', '사용자가 결제를 취소했습니다'); u.searchParams.set('orderId', o.orderId); }
      else { u.searchParams.set('paymentType', 'NORMAL'); u.searchParams.set('orderId', o.orderId); u.searchParams.set('paymentKey', (m === 'decline' ? 'fail_' : 'pk_') + o.orderId.slice(2, 12)); u.searchParams.set('amount', String(amt)); }
      location.assign(u.href); },
  }) }), { ANONYMOUS: '@@ANONYMOUS' });
});
const W = (s, o = {}) => pg.waitForSelector(s, { timeout: 15000, ...o });
const click = s => pg.$eval(s, e => e.click());
async function buyTo(id, mode) {
  await pg.goto(`http://127.0.0.1:${WEB}/car/?id=${id}`); await W('[data-buy]');
  await pg.evaluate(m => sessionStorage.setItem('mode', m), mode);
  await click('[data-buy]'); await W('.bf [data-n]'); await pg.waitForFunction(() => document.querySelector('.bf__dots')?.children.length === 4, { timeout: 10000 });
  await click('.bf [data-n]'); await W('[data-g="visit"]'); await click('[data-g="visit"]'); await click('.bf [data-n]');
  await W('#cdlf [name=name]'); await pg.type('#cdlf [name=name]', '김고객'); await pg.type('#cdlf [name=phone]', '01055556666');
  await pg.$eval('#cdlf [name=consent]', e => { e.checked = true; }); await new Promise(r => setTimeout(r, 1700)); await click('#cdlf .lead__go');
  await W('[data-paygo]:not([disabled])', { timeout: 20000 });
}
const res = () => W('.bf--res[data-res="ok"], .bf--res[data-res="fail"], .bf--res[data-res="cancel"]', { timeout: 20000 }).then(e => e.evaluate(x => ({ k: x.dataset.res, txt: x.innerText })));

console.log('[고객 바로구매 → 계약금 결제]');
await t('신청 뒤 4단계 계약금 결제: 금액·환불 조건(미정)·테스트 표시·위젯', async () => {
  await buyTo('payok0001', 'ok');
  const x = await pg.$eval('.bf', e => e.innerText); ok(/계약금 결제/.test(x) && /100\s*만원/.test(x), '금액'); ok(/세부 조건 미정/.test(x), '미정 표시'); ok(/테스트 결제/.test(x), '테스트 표시'); ok(/모의 결제수단/.test(x), '위젯');
  ok(await pg.evaluate(() => window.__amt) === 1000000, '위젯 금액'); ok((await pg.evaluate(() => window.__ck)).startsWith('test_gck_'), '공개 테스트 키');
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'pay-step.png') });
});
await t('결제 성공 → 서버 승인 → 성공 화면, 차량 계약 진행 중, 업무 앱 새 문의', async () => {
  await click('[data-paygo]'); const r = await res(); ok(r.k === 'ok', r.txt); ok(/계약금 결제가 끝났어요/.test(r.txt) && /100만원/.test(r.txt), r.txt);
  ok(!/[?&](pay|paymentKey)=/.test(await pg.evaluate(() => location.search)), '주소 정리');
  ok(await pg.$eval('[data-buy]', e => e.disabled && /계약 진행 중/.test(e.textContent)), '버튼 막힘');
  const v = (await db.doc('vehicles/payok0001').get()).data(); ok(v.status === 'contract', v.status);
  const P = (await db.collection('payments').get()).docs.map(d => d.data()).find(p => p.vehicleId === 'payok0001'); ok(P.status === 'paid' && P.amount === 1000000 && P.name === '김고객', JSON.stringify(P));
  const L = (await db.collection('leads').where('origin', '==', 'pay').get()).docs.map(d => d.data()); ok(L.length === 1 && L[0].status === 'new', 'lead');
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'pay-ok.png') });
});
await t('다시 열면 계약 진행 중(다른 손님 바로구매 막힘)', async () => { await pg.goto(`http://127.0.0.1:${WEB}/car/?id=payok0001`); await W('[data-buy]'); ok(await pg.$eval('[data-buy]', e => e.disabled), '막힘'); });
await t('카드 거절 → 실패 화면(돈 안 나감), 차량 그대로', async () => {
  await buyTo('payno0002', 'decline'); await click('[data-paygo]'); const r = await res(); ok(r.k === 'fail' && /거절/.test(r.txt) && /돈은 나가지 않았어요/.test(r.txt), r.txt);
  ok((await db.doc('vehicles/payno0002').get()).data().status === 'available', '차량');
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'pay-fail.png') });
});
await t('결제창 고객 취소 → 취소 화면 → 다시 결제하기로 결제 단계', async () => {
  await pg.evaluate(() => sessionStorage.setItem('mode', 'cancel')); await click('[data-retry]'); await W('[data-paygo]:not([disabled])'); await click('[data-paygo]');
  const r = await res(); ok(r.k === 'cancel' && /결제를 취소했어요/.test(r.txt), r.txt);
  await pg.waitForFunction(() => true); await new Promise(r => setTimeout(r, 800));
  const P = (await db.collection('payments').where('vehicleId', '==', 'payno0002').get()).docs.map(d => d.data().status).sort(); ok(P.includes('canceled') && P.includes('failed'), P.join());
});

console.log('[업무 앱: 결제 설정·내역·환불]');
await t('관리자 로그인 → 운영관리 계약금 결제 → 환불(차량 다시 판매 중)', async () => {
  await pg.goto(`http://127.0.0.1:${WEB}/biz/`); await W('#lf [name=email]'); await pg.type('#lf [name=email]', 'boss@partners.test'); await pg.type('#lf [name=pw]', 'test1234'); await pg.$eval('#lf', f => f.requestSubmit());
  await new Promise(r => setTimeout(r, 1500)); await pg.goto(`http://127.0.0.1:${WEB}/biz/#/ops/pay`); await W('[data-refund]', { timeout: 20000 });
  const x = await pg.$eval('#pf', e => e.innerText); ok(/비밀 키: 등록됨/.test(x) && /결제 완료/.test(x) && /고객 취소/.test(x), x.slice(0, 400));
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'pay-admin.png'), fullPage: true });
  await click('[data-refund]'); await W('#rfr'); await pg.type('#rfr', '실차 확인 후 고객 취소'); await click('[data-save]');
  await pg.waitForFunction(() => /환불 완료/.test(document.querySelector('#pf')?.innerText || ''), { timeout: 15000 });
  ok((await db.doc('vehicles/payok0001').get()).data().status === 'available', '차량 판매 중');
  const P = (await db.collection('payments').where('vehicleId', '==', 'payok0001').get()).docs[0].data(); ok(P.status === 'refunded' && P.refund.by === 'boss@partners.test', P.status);
});
await t('화면 오류 없음', async () => ok(!errs.length, errs.join(' | ')));
console.log(`\n${n}건 통과, ${bad}건 실패`);
await br.close(); process.exit(bad ? 1 : 0);
