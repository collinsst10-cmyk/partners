// CONTENT STUDIO VISUAL ENGINE(v4.72): 승인액·하루/한 달 한도, 같은 조건 재사용, 실패 후 이어서, 동시 실행 막기, 품질 검사, 지시문 규칙
import assert from 'node:assert/strict';
import { createVisual, promptOf, qc, dims, keyOf, IMG_MODELS, IMG_DEFAULT } from '../functions/lib/content-visual.js';

// 작은 Firestore 흉내(문서·트랜잭션·where==·increment)
function memDb() {
  const m = new Map(), inc = Symbol('inc');
  const merge = (a, b) => { const o = { ...(a || {}) }; for (const [k, v] of Object.entries(b)) { if (k.includes('.')) { const [x, y] = k.split('.'); o[x] = { ...(o[x] || {}), [y]: v }; } else if (v && v[inc] != null) o[k] = (o[k] || 0) + v[inc]; else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && o[k] && typeof o[k] === 'object' && Object.values(v).some(z => z && z[inc] != null)) o[k] = merge(o[k], v); else o[k] = v; } return o; };
  const ref = p => ({ p, get: async () => ({ exists: m.has(p), data: () => m.has(p) ? structuredClone(m.get(p)) : undefined }), set: async (v, o) => { m.set(p, o?.merge ? merge(m.get(p), v) : merge({}, v)); } });
  return { m, FieldValue: { increment: n => ({ [inc]: n }), serverTimestamp: () => new Date() },
    doc: ref,
    collection: c => ({ where: (f, _, v) => ({ limit: () => ({ get: async () => { const docs = [...m].filter(([k, d]) => k.startsWith(c + '/') && d[f] === v).map(([k, d]) => ({ id: k.split('/')[1], data: () => d })); return { empty: !docs.length, docs }; } }) }) }),
    runTransaction: async fn => fn({ get: r => r.get(), set: (r, v, o) => { m.set(r.p, o?.merge ? merge(m.get(r.p), v) : merge({}, v)); } }) };
}
const png = (w, h, n = 20000) => { const b = Buffer.alloc(n); b[0] = 0x89; b[1] = 0x50; b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };

assert.deepEqual(dims(png(896, 1120)), { w: 896, h: 1120, mime: 'image/png' });
assert.equal(qc(png(896, 1120), '4:5').ok, true); assert.equal(qc(Buffer.alloc(100), '1:1').ok, false); assert.equal(qc(png(300, 300), '1:1').ok, false);
assert.match(qc(png(1024, 1024), '9:16').notes[0], /비율/);
const P = promptOf({ prompt: 'battery cells macro' }, { series: 'cool blue minimal', color: 'blue' });
assert.match(P, /no text/); assert.match(P, /not depict a specific real used car/); assert.match(P, /cool blue minimal/);
assert.ok(IMG_MODELS[IMG_DEFAULT].usd > 0);

const db = memDb(); let calls = 0, fail = 0; const saved = [];
await db.doc('contentProjects/proj01').set({ title: 't' });
await db.doc('appSettings/contentStudio').set({ dayWon: 200, monthWon: 1000 });
const gen = () => ({ generate: async ({ prompt, ratio }) => { calls++; if (fail) { fail--; throw Object.assign(new Error('x'), { free: true, code: 'upstream' }); } return { bytes: png(1024, 1024), mime: 'image/png', usage: { candidatesTokenCount: 1290, promptTokenCount: 100 } }; } });
const V = createVisual({ db, FieldValue: db.FieldValue, save: async (p) => saved.push(p), gen, fx: async () => 1400 });
const price = Math.ceil(IMG_MODELS[IMG_DEFAULT].usd * 1400); // 55원
const items = [1, 2, 3].map(i => ({ id: `s${i}`, prompt: `scene ${i}`, ratio: '1:1' }));

// 1) 승인액 120원 → 2장까지만, 3번째는 멈춤(over)
let r = await V.run({ pid: 'proj01', items, approvedWon: 120 });
assert.equal(r.status, 'over'); assert.equal(r.stop, 'approved'); assert.equal(calls, 2); assert.equal(saved.length, 2);
let j = db.m.get('contentJobs/proj01'); assert.equal(j.items.s1.state, 'ready'); assert.equal(j.items.s3.state, 'pending');
assert.equal(db.m.get(`contentLedger/m${new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7).replace('-', '')}`).won, r.spentWon, '장부 = 실제 사용(토큰 기준)');
// 2) 승인액을 늘려 다시 → 남은 1장만(이어서 작업), 하루 한도 200원 안
r = await V.run({ pid: 'proj01', items, approvedWon: 400 });
assert.equal(calls, 3); assert.equal(r.status, 'done');
// 3) 같은 조건 다시 → 이미 있음, 호출 0
r = await V.run({ pid: 'proj01', items, approvedWon: 400 }); assert.equal(calls, 3); assert.equal(r.status, 'done');
// 4) 다른 프로젝트가 같은 장면 조건 → 보관함 재사용(비용 0)
await db.doc('contentProjects/proj02').set({ title: 'u' });
r = await V.run({ pid: 'proj02', items: [items[0]], approvedWon: 100 }); assert.equal(calls, 3); assert.equal(db.m.get('contentJobs/proj02').items.s1.reused, true); assert.equal(r.spentWon, 0);
// 5) 하루 한도: 이미 3장(≈165원) 썼으므로 새 장면은 막힘
r = await V.run({ pid: 'proj02', items: [{ id: 'n1', prompt: 'new', ratio: '9:16' }], approvedWon: 100 }); assert.equal(r.stop, 'day'); assert.equal(calls, 3);
// 6) 실패(과금 없는 거절) → 잡아 둔 금액 반환, 두 번까지 시도 후 failed
await db.doc('appSettings/contentStudio').set({ dayWon: 5000, monthWon: 5000 });
fail = 2; r = await V.run({ pid: 'proj02', items: [{ id: 'f1', prompt: 'fail', ratio: '1:1' }], approvedWon: 300 }); assert.equal(r.status, 'partial');
r = await V.run({ pid: 'proj02', items: [{ id: 'f1', prompt: 'fail', ratio: '1:1' }], approvedWon: 300 }); assert.equal(db.m.get('contentJobs/proj02').items.f1.state, 'failed'); assert.equal(r.spentWon, 0);
// 7) 동시 실행 막기, 승인 상한, 잘못된 요청
await db.doc('contentJobs/proj01').set({ status: 'running', leaseUntil: Date.now() + 60e3 }, { merge: true });
await assert.rejects(V.run({ pid: 'proj01', items, approvedWon: 100 }), /이미 만드는 중/);
await assert.rejects(V.run({ pid: 'proj02', items, approvedWon: 99999 }), /승인액/);
await assert.rejects(V.run({ pid: 'nope00', items, approvedWon: 10 }), /프로젝트/);
assert.equal(keyOf('m', 'p', '1:1'), keyOf('m', 'p', '1:1'));
console.log(`content-visual: 승인액·한도·재사용·이어서·동시 실행·품질 검사 OK (1장 ${price}원 가정)`);
