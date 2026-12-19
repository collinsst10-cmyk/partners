// CONTENT STUDIO VISUAL ENGINE(v4.72 PHASE 05): 장면·장에 필요한 AI 이미지만 서버에서 만든다.
// 실제 매물 사진·보관함 재사용·글자 그래픽은 관리자 화면이 고르고(무료), 여기서는 유료 생성만 맡는다.
// 원칙: 승인액·하루·한 달 한도를 서버가 강제, 같은 조건(모델·프롬프트·비율)은 저장된 이미지를 다시 쓴다, 실패해도 다시 부르면 남은 것만 이어서 한다.
import { createHash, randomUUID } from 'node:crypto';
import { normalizeCenter } from './aicenter/policy.js';
import { check, totals } from './aicenter/gate.js';

// 이미지 모델(교체 가능). usd = 1K 이미지 1장 공식 단가(Vertex AI 요금표 확인 2026-12-18), out/in = 100만 토큰당 단가(실제 사용 토큰으로 계산)
// 2.5 Flash Image는 2027-03-15 종료 예정 → 3.1 Flash-Lite Image로 바꿀 수 있게 설정값(appSettings/contentStudio.imgModel)으로 고른다
export const IMG_MODELS = {
  'gemini-2.5-flash-image': { usd: 0.039, out: 30, in: 0.3, retire: '2027-03-15' },
  'gemini-3.1-flash-lite-image': { usd: 0.034, out: 30.36, in: 0.25 },
  'gemini-3.1-flash-image': { usd: 0.067, out: 60, in: 0.5 },
  // OpenAI 이미지(v5.5, ChatGPT와 같은 계열). 공식 모델 문서 확인 2026-12-19: 이미지 출력 100만 토큰 $30, 글 입력 $5. 1장 단가는 공식 표를 확인하지 못해 높은 품질 세로 1장 추정치(예약용)이고, 실제 비용은 응답의 사용 토큰으로 계산한다
  'gpt-image-2.5-flare': { usd: 0.20, out: 30, in: 5, by: 'openai', est: true },
};
export const isOpenAi = model => IMG_MODELS[model]?.by === 'openai';
export const IMG_DEFAULT = 'gemini-2.5-flash-image';
export const RATIOS = ['1:1', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9'];
export const LIMITS = { dayWon: 3000, monthWon: 30000, items: 24, tries: 2, leaseMs: 10 * 60e3 };
const FX_FALLBACK = 1450;
export class VisualError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// 생성 지시문: 장면 기획 + 콘텐츠 전체 톤(일관성) + 신뢰 규칙. 글자는 코드로 합성하므로 이미지에는 넣지 않는다
export function promptOf(it, look = {}) {
  const base = String(it.prompt || '').slice(0, 400) || String(it.shot || '').slice(0, 200);
  return [base, look.series && `Series look for every image in this content: ${String(look.series).slice(0, 160)}.`, look.color && `Color: ${String(look.color).slice(0, 80)}.`, look.look && `Visual direction: ${String(look.look).slice(0, 80)}.`,
    'Rules: no text, letters, numbers, captions, logos, brand badges, watermarks or license plates.',
    'Do not depict a specific real used car for sale or its condition; if a car appears it is a generic modern electric car used as an illustration.',
    'Leave calm space for overlaid titles. High quality, natural lighting.'].filter(Boolean).join(' ');
}
export const keyOf = (model, prompt, ratio) => createHash('sha256').update(JSON.stringify([model, prompt, ratio])).digest('hex').slice(0, 32);
const ym = t => new Date(t + 9 * 3600e3).toISOString().slice(0, 7).replace('-', ''), ymd = t => new Date(t + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');

// PNG·JPEG 머리에서 크기 읽기(품질 검사용, 추가 라이브러리 없이)
export function dims(b) {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), mime: 'image/png' };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1], n = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), mime: 'image/jpeg' }; i += 2 + n; }
  }
  return null;
}
// 자동 품질 검사(보조 수단). 사실성·차량 상태를 보증하지 않는다
export function qc(b, ratio) {
  const d = dims(b), [rw, rh] = ratio.split(':').map(Number), out = { ok: true, notes: [] };
  if (!d || b.length < 8000) return { ok: false, notes: ['이미지가 손상되었거나 너무 작음'] };
  if (Math.min(d.w, d.h) < 512) { out.ok = false; out.notes.push(`해상도 낮음 ${d.w}×${d.h}`); }
  if (Math.abs(d.w / d.h - rw / rh) > 0.06) out.notes.push(`비율 다름 ${d.w}×${d.h} → 화면에서 맞춰 자름`);
  return { ...out, w: d.w, h: d.h, mime: d.mime };
}

// Vertex AI Gemini 이미지 어댑터(서비스 계정 토큰, 키 없음). 다른 이미지 API는 같은 generate({prompt, ratio, seed}) 모양으로 더한다
export function geminiImage({ project, model, fetch = globalThis.fetch, loc = 'global' }) {
  const host = loc === 'global' ? 'aiplatform.googleapis.com' : `${loc}-aiplatform.googleapis.com`;
  return {
    id: model,
    async generate({ prompt, ratio, seed }) {
      const t = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
      if (!t.ok) throw new VisualError('upstream', `token ${t.status}`);
      const r = await fetch(`https://${host}/v1/projects/${project}/locations/${loc}/publishers/google/models/${model}:generateContent`, {
        method: 'POST', headers: { Authorization: `Bearer ${(await t.json()).access_token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90e3),
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], seed, imageConfig: { aspectRatio: ratio } } }),
      });
      if (!r.ok) { const e = new VisualError(r.status === 429 ? 'rate' : r.status >= 500 ? 'upstream' : 'rejected', `vertex ${r.status}`); e.body = (await r.text()).slice(0, 300); e.free = r.status === 429 || r.status >= 400; throw e; }
      const j = await r.json(), p = (j.candidates?.[0]?.content?.parts || []).find(x => x.inlineData?.data);
      if (!p) throw Object.assign(new VisualError('blocked', '이미지를 만들지 못했습니다(안전 필터 등)'), { usage: j.usageMetadata });
      return { bytes: Buffer.from(p.inlineData.data, 'base64'), mime: p.inlineData.mimeType || 'image/png', usage: j.usageMetadata || null };
    },
  };
}

// OpenAI 이미지 어댑터(v5.5). 키는 서버 비밀 저장소(ai-openai-key, 글 기획용 OpenAI 키와 같은 것)에서만 읽는다. POST /v1/images/generations → data[0].b64_json
// 크기는 정사각·세로·가로 3가지뿐이라 가장 가까운 것으로 만들고 화면에서 맞춰 자른다. usage는 Gemini와 같은 모양으로 바꿔 돌려준다(비용 계산 공용)
export const OPENAI_SIZE = ratio => { const [w, h] = String(ratio).split(':').map(Number); return w === h ? '1024x1024' : w < h ? '1024x1536' : '1536x1024'; };
export function openaiImage({ model, key = async () => '', fetch = globalThis.fetch }) {
  return {
    id: model,
    async generate({ prompt, ratio }) {
      const k = await key(); if (!k) throw Object.assign(new VisualError('rejected', 'OpenAI 키 없음'), { free: true });
      const r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(180e3),
        body: JSON.stringify({ model, prompt, n: 1, size: OPENAI_SIZE(ratio), quality: 'high' }) });
      if (!r.ok) { const e = new VisualError(r.status === 429 ? 'rate' : r.status >= 500 ? 'upstream' : 'rejected', `openai ${r.status}`); e.body = (await r.text()).slice(0, 300); e.free = r.status === 429 || r.status >= 400; if (/moderation|safety|content_policy/.test(e.body)) e.code = 'blocked'; throw e; }
      const j = await r.json(), b64 = j.data?.[0]?.b64_json;
      if (!b64) throw Object.assign(new VisualError('blocked', '이미지를 만들지 못했습니다'), { usage: null });
      const u = j.usage || null;
      return { bytes: Buffer.from(b64, 'base64'), mime: 'image/png', usage: u ? { candidatesTokenCount: +u.output_tokens || 0, promptTokenCount: +u.input_tokens || 0 } : null };
    },
  };
}

// 비용 원장(하루·한 달, 이미지·영상 공통, v4.73에서 영상과 함께 씀). kind별 합계(img·vid)도 남긴다.
// v5.31: 한 달 문서에 회사별·종류별 합계 pv.{google|openai|typecast}.{img|vid|tts|stt}도 남긴다(AI CENTER 회사별 비용)
export function ledgerOf({ db, FieldValue, now = Date.now }) {
  // 한도 안에서 미리 잡아 둔다(트랜잭션). 넘으면 'day'|'month', AI CENTER 긴급 중지 'stop'·통합 월 한도 'total'(v5.30, 같은 트랜잭션에서 AI 예산도 읽는다)
  async function reserve(won, caps, kind = 'img', pv = '') {
    const t0 = now(), d = db.doc(`contentLedger/d${ymd(t0)}`), m = db.doc(`contentLedger/m${ym(t0)}`);
    return db.runTransaction(async t => {
      const [a, b, cen, qa, qc] = await Promise.all([t.get(d), t.get(m), t.get(db.doc('appSettings/aiCenter')), t.get(db.doc('aiQuota/admin')), t.get(db.doc('aiQuota/customer'))]), dw = a.data()?.won || 0, mw = b.data()?.won || 0;
      const g = check(normalizeCenter(cen.data() || {}), totals({ admin: qa.data(), customer: qc.data(), ledger: b.data() }, t0), won); if (g) return g.code;
      if (dw + won > caps.day) return 'day'; if (mw + won > caps.month) return 'month';
      t.set(d, { won: dw + won, [kind]: (a.data()?.[kind] || 0) + won, at: new Date(t0) }, { merge: true }); t.set(m, { won: mw + won, [kind]: (b.data()?.[kind] || 0) + won, at: new Date(t0), ...(pv ? { pv: { [pv]: { [kind]: (+b.data()?.pv?.[pv]?.[kind] || 0) + won } } } : {}) }, { merge: true }); return 'ok';
    });
  }
  const settle = async (diff, kind = 'img', pv = '') => { if (!diff) return; const t0 = now(), inc = { won: FieldValue.increment(diff), [kind]: FieldValue.increment(diff) }; await Promise.all([db.doc(`contentLedger/d${ymd(t0)}`).set(inc, { merge: true }), db.doc(`contentLedger/m${ym(t0)}`).set(pv ? { ...inc, pv: { [pv]: { [kind]: FieldValue.increment(diff) } } } : inc, { merge: true })]); };
  return { reserve, settle };
}

// db: Firestore(admin), save(path, bytes, mime): Storage 저장, gen(model): 어댑터, fx(): 원/달러
export function createVisual({ db, FieldValue, save, gen, fx = async () => FX_FALLBACK, now = Date.now, newId = () => randomUUID().replace(/-/g, '').slice(0, 20) }) {
  const conf = async () => (await db.doc('appSettings/contentStudio').get()).data() || {};
  const wonOf = (m, rate, usage) => {
    const est = Math.ceil(m.usd * rate);
    if (!usage) return { est, won: est, by: 'est' };
    const usd = ((+usage.candidatesTokenCount || 0) * m.out + (+usage.promptTokenCount || 0) * m.in) / 1e6;
    return { est, won: usd > 0 ? Math.ceil(usd * rate) : est, by: usd > 0 ? 'tokens' : 'est' };
  };
  const { reserve, settle } = ledgerOf({ db, FieldValue, now });

  // items: [{ id(장면·장), prompt, shot, ratio }], approvedWon: 이 콘텐츠의 이미지 승인액(누적 상한)
  async function run({ pid, items, approvedWon, look = {}, by = '' }) {
    if (!/^[\w-]{6,40}$/.test(pid || '')) throw new VisualError('bad-request', '프로젝트가 없습니다.');
    const proj = await db.doc(`contentProjects/${pid}`).get(); if (!proj.exists) throw new VisualError('bad-request', '프로젝트가 없습니다.');
    const list = (Array.isArray(items) ? items : []).filter(x => /^[\w-]{1,40}$/.test(x?.id || '')).slice(0, LIMITS.items).map(x => ({ id: x.id, ratio: RATIOS.includes(x.ratio) ? x.ratio : '1:1', prompt: String(x.prompt || ''), shot: String(x.shot || '') }));
    if (!list.length) throw new VisualError('bad-request', '만들 이미지가 없습니다.');
    const s = await conf(), model = IMG_MODELS[s.imgModel] ? s.imgModel : IMG_DEFAULT, m = IMG_MODELS[model], rate = await fx();
    const caps = { day: +s.dayWon > 0 ? +s.dayWon : LIMITS.dayWon, month: +s.monthWon > 0 ? +s.monthWon : LIMITS.monthWon };
    const approved = Math.max(0, Math.round(+approvedWon || 0)), cap = s.tiers?.signature ? Math.max(+s.tiers.signature, 15000) : 15000;
    if (approved > cap) throw new VisualError('bad-request', `한 콘텐츠의 이미지 승인액은 ${cap.toLocaleString()}원까지입니다.`);
    // 같은 콘텐츠를 두 곳에서 동시에 돌리지 않는다(임대 10분)
    const jref = db.doc(`contentJobs/${pid}`), runId = newId();
    const job = await db.runTransaction(async t => {
      const j = (await t.get(jref)).data() || {};
      if (j.status === 'running' && j.leaseUntil > now()) return null;
      const its = { ...(j.items || {}) };
      for (const x of list) { const k = keyOf(model, promptOf(x, look), x.ratio), o = its[x.id]; its[x.id] = o && o.key === k && o.state === 'ready' ? o : { state: 'pending', key: k, ratio: x.ratio, tries: o?.key === k ? o.tries || 0 : 0 }; }
      const next = { status: 'running', runId, leaseUntil: now() + LIMITS.leaseMs, model, approvedWon: approved, spentWon: j.spentWon || 0, items: its, by, startedAt: j.startedAt || new Date(now()), at: new Date(now()) };
      t.set(jref, next); return next;
    });
    if (!job) throw new VisualError('busy', '이미 만드는 중입니다. 진행 상황을 확인해 주세요.');
    const write = patch => jref.set({ ...patch, at: new Date(now()) }, { merge: true });
    let spent = job.spentWon, stop = '';
    for (const x of list) {
      const it = job.items[x.id]; if (it.state === 'ready') continue;
      if (it.tries >= LIMITS.tries) { it.state = 'failed'; continue; }
      const prompt = promptOf(x, look);
      // 같은 조건으로 만든 이미지가 있으면 다시 쓴다(비용 없음)
      const hit = await db.collection('contentAssets').where('key', '==', it.key).limit(1).get();
      if (!hit.empty) { const a = hit.docs[0]; Object.assign(it, { state: 'ready', assetId: a.id, path: a.data().path, reused: true, won: 0 }); await write({ items: { [x.id]: it } }); continue; }
      const price = wonOf(m, rate).est;
      if (spent + price > approved) { stop = 'approved'; break; }
      const pv = isOpenAi(model) ? 'openai' : 'google', r = await reserve(price, caps, 'img', pv); if (r !== 'ok') { stop = r; break; }
      it.tries = (it.tries || 0) + 1; it.state = 'working'; await write({ items: { [x.id]: it } });
      try {
        const g = await gen(model).generate({ prompt, ratio: x.ratio, seed: parseInt(createHash('sha1').update(pid).digest('hex').slice(0, 7), 16) });
        const q = qc(g.bytes, x.ratio), c = wonOf(m, rate, g.usage);
        await settle(c.won - price, 'img', pv); spent += c.won;
        if (!q.ok) { Object.assign(it, { state: it.tries >= LIMITS.tries ? 'failed' : 'pending', err: q.notes.join(', '), won: (it.won || 0) + c.won }); await write({ items: { [x.id]: it }, spentWon: spent }); continue; }
        const id = newId(), path = `content/${pid}/${id}.${q.mime === 'image/jpeg' ? 'jpg' : 'png'}`, sha = createHash('sha256').update(g.bytes).digest('hex').slice(0, 32);
        await save(path, g.bytes, q.mime);
        await db.doc(`contentAssets/${id}`).set({ kind: 'image', origin: 'ai', path, key: it.key, sha, pid, scene: x.id, model, prompt, ratio: x.ratio, w: q.w, h: q.h, mime: q.mime, bytes: g.bytes.length,
          estWon: c.est, won: c.won, wonBy: c.by, rights: { src: isOpenAi(model) ? 'OpenAI 이미지 생성' : 'Vertex AI 생성', commercial: '미확인', ai: true }, qc: { notes: q.notes, auto: true }, reusable: true, by, at: new Date(now()) });
        Object.assign(it, { state: 'ready', assetId: id, path, won: (it.won || 0) + c.won, err: null });
        await write({ items: { [x.id]: it }, spentWon: spent });
      } catch (e) {
        if (e.free) await settle(-price, 'img', pv); // 거절·한도 응답은 과금 없음 → 잡아 둔 금액 반환
        if (!e.free) spent += price; // 응답을 못 받으면 과금 여부를 몰라 최대 비용으로 셈
        Object.assign(it, { state: it.tries >= LIMITS.tries ? 'failed' : 'pending', err: e.code === 'blocked' ? '안전 필터로 만들지 못함' : '만들지 못함', won: (it.won || 0) + (e.free ? 0 : price) });
        await write({ items: { [x.id]: it }, spentWon: spent });
      }
    }
    const its = (await jref.get()).data().items, left = list.filter(x => its[x.id]?.state !== 'ready').length;
    const status = stop ? 'over' : left ? 'partial' : 'done';
    await write({ status, stop: stop || null, leaseUntil: 0, spentWon: spent });
    await db.doc(`contentProjects/${pid}`).set({ cost: { actualWon: FieldValue.increment(spent - job.spentWon) }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { status, stop: stop || null, spentWon: spent, left, model, priceWon: wonOf(m, rate).est };
  }
  return { run };
}
