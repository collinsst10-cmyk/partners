// AI 서버 동작. 저장소·비밀 저장소·통신을 밖에서 받아 테스트할 수 있다
// 순서: 작업 확인 → 설정·권한 확인 → 같은 자료 결과 재사용 → 최대 비용 예약 → 공급자 호출 → 실제 비용 정산·기록
import { createHash, randomUUID } from 'node:crypto';
import { AiError } from './errors.js';
import { providerOf, PROVIDERS } from './providers.js';
import { usdKrw, fxView } from './fx.js';
import { TASKS } from './tasks.js';
import * as B from './budget.js';

const KEY = /^[\x21-\x7e]{20,300}$/, OUT_MAX = 6000;

const BEST = 'claude-opus-5-5';
// 최대 길이에서 끊긴 JSON 응답 살리기: 배열에서 마지막으로 온전히 끝난 항목까지만 남기고 괄호를 닫는다(이미 과금된 결과를 버리지 않는다). 살릴 수 없으면 null
export function salvage(text) {
  const st = []; let str = false, esc = false, last = -1, snap = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === '{' || c === '[') st.push(c);
    else if (c === '}' || c === ']') { st.pop(); if (st[st.length - 1] === '[') { last = i + 1; snap = [...st]; } }
  }
  return last < 0 ? null : text.slice(0, last) + snap.reverse().map(c => c === '{' ? '}' : ']').join('');
}
export function createAiService({ store, secrets, fetch, now = Date.now, baseUrl = null, test = false, timeout = 45000, tasks = TASKS, newId = randomUUID }) {
  const running = new Map();
  const admin = me => { if (me?.role !== 'admin') throw new AiError('denied', '관리자만 사용할 수 있습니다.'); };
  const conf = async () => B.normalize(await store.settings());
  // 자동 환율: 받아 온 값이 있으면 그것을, 없으면 관리자가 넣은 값을 쓴다
  const rate = async s => { const fx = s.fxAuto ? await usdKrw({ store, fetch, now }) : null; return { s: fx ? { ...s, usdKrw: fx.rate } : s, fx }; };

  async function send(p, req, ms = timeout) {
    let r;
    try { r = await fetch((baseUrl || p.base) + req.path, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), redirect: 'error', signal: AbortSignal.timeout(ms) }); }
    catch (e) { throw /timeout|abort/i.test(e?.name) ? new AiError('timeout', 'AI 응답이 늦어 중단했습니다. 잠시 후 다시 시도해 주세요.') : new AiError('upstream', 'AI 서비스에 연결하지 못했습니다.'); }
    if (r.status === 401 || r.status === 403) throw Object.assign(new AiError('bad-key', 'AI 키가 거부되었습니다. 관리자에게 키 확인을 요청해 주세요.'), { free: true });
    if (r.status === 429) throw Object.assign(new AiError('rate-limited', 'AI 서비스 호출 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.'), { free: true });
    if (r.status >= 500) throw Object.assign(new AiError('upstream', `AI 서비스 오류(${r.status})입니다. 잠시 후 다시 시도해 주세요.`), { free: true, retry: true });
    if (!r.ok) throw Object.assign(new AiError('upstream', `AI 요청이 거절되었습니다(${r.status}). 모델 이름과 설정을 확인해 주세요.`), { free: true });
    try { return await r.json(); } catch { throw new AiError('format', 'AI 응답을 읽을 수 없습니다.'); }
  }

  async function run({ task, data, images, vid }, me) {
    const t = Object.hasOwn(tasks, task) ? tasks[task] : null; if (!t) throw new AiError('bad-request', '지원하지 않는 AI 작업입니다.');
    if (t.budget === 'admin') admin(me);
    const { s } = await rate(await conf());
    if (!s.enabled) throw new AiError('off', 'AI 서비스가 꺼져 있습니다.');
    if (t.budget === 'customer' && !s.customer.enabled) throw new AiError('off', 'AI 추천이 꺼져 있습니다.');
    if (t.budget === 'customer' && me?.role !== 'admin') { if (!/^c:[\w-]{6,24}$/.test(me?.who || '')) throw new AiError('bad-request', '세션 정보가 없습니다.'); if (s.customer.appCheck && !me.app) throw new AiError('denied', '확인되지 않은 요청입니다.'); }
    // 고객이 읽는 중요한 글(차량 상세 소개)은 Claude 사용 시 가장 좋은 모델로(사용자 요청 2026-12-09)
    const best = s.provider === 'claude' && t.best?.(data) ? BEST : '';
    const cs = task.startsWith('cs_') && s.csModel ? s.csModel : ''; // 콘텐츠 기획 전용 모델(설정 csModel, 비우면 기본 모델)
    const model = cs || best || (t.budget === 'customer' && s.customer.model ? s.customer.model : s.model), sm = B.forModel(s, model); // 고객 작업은 고객용 모델(비우면 기본 모델)
    const p = providerOf(cs ? B.providerOfModel(cs, s.provider) : s.provider); if (!p || !model || !B.priced(sm)) throw new AiError('setup', 'AI 설정(모델, 단가, 환율)을 먼저 입력해 주세요.');
    const d = t.load ? await t.load(data, store) : data;
    // 고객 질문은 답을 만들기 전에 센다(캐시 답이어도 고객이 물은 것). 기록 실패는 답에 영향 없음
    if (t.log && me?.role !== 'admin' && store.noteAsk) await store.noteAsk(t.log(d, data), now()).catch(() => {});
    const b = t.build(d), imgs = t.images ? t.images(images) : [], text = `data:\n${JSON.stringify(b.data)}`;
    if (text.length > t.maxIn + 200) throw new AiError('bad-request', '보낼 자료가 너무 깁니다.');
    const hash = createHash('sha256').update(JSON.stringify([task, s.provider, model, b.instructions, text, imgs])).digest('hex').slice(0, 40), who = me?.who || '';
    if (t.cacheSec) { const c = await store.cache(hash); if (c && now() - c.at < t.cacheSec * 1000) return { text: c.text, cached: true }; }
    const k = `${hash}|${who}`; if (running.has(k)) return running.get(k); // 같은 서버에서 겹친 같은 요청은 결과를 나눠 쓴다
    const job = (async () => {
      const key = await secrets.get(p.id); if (!key) throw new AiError('no-key', 'AI 키를 먼저 등록해 주세요.');
      const pad = p.pad ? p.pad(model) : 0, est = B.estimate(sm, text.length + b.instructions.length, imgs.length, t.maxOut + pad), lim = B.limitsOf(s, t.budget), id = newId();
      await B.reserve(store, t.budget, lim, { id, who, hash, est }, now());
      const req = p.request({ key, model, instructions: b.instructions, text, images: imgs, maxOut: t.maxOut + pad, json: t.json, effort: p.effort ? p.effort(model, s.effort) : s.effort });
      // vid: 어느 차량 작업인지(관리자 작업만, 1대당 비용 계산용). ms: 공급자 응답까지 걸린 시간
      const base = { task, budget: t.budget, provider: p.id, model, est, by: me?.role === 'admin' ? me.email || 'admin' : 'customer', ...(me?.role === 'admin' && typeof vid === 'string' && /^[\w-]{4,40}$/.test(vid) ? { vid } : {}) }, t0 = now();
      let j;
      try { try { j = await send(p, req, t.timeoutMs); } catch (e) { if (!e.retry) throw e; j = await send(p, req, t.timeoutMs); } } // 긴 출력 작업(콘텐츠 기획)은 작업별 대기 시간
      catch (e) {
        const cost = e.free ? 0 : est; // 응답을 받지 못하면 과금 여부를 알 수 없어 최대 비용으로 정산
        await B.settle(store, t.budget, id, cost, now()); await store.log({ ...base, ms: now() - t0, tokens: 0, won: cost, err: e.code || 'error' }); throw e;
      }
      const r = p.parse(j), cost = B.costOf(sm, r.inTok, r.outTok);
      await B.settle(store, t.budget, id, cost, now()); await store.log({ ...base, ms: now() - t0, tokens: r.inTok + r.outTok, won: cost, err: r.refusal ? 'refusal' : r.text ? '' : 'empty', cut: r.cut });
      if (r.refusal) throw new AiError('format', 'AI가 이 요청을 처리하지 않았습니다. 내용을 확인해 주세요.');
      if (!r.text) throw new AiError('format', 'AI가 빈 응답을 보냈습니다. 다시 시도해 주세요.');
      let out = r.text.slice(0, OUT_MAX);
      if (t.json) { try { let o; try { o = JSON.parse(out); } catch (e) { const fix = r.cut ? salvage(out) : null; if (!fix) throw e; o = JSON.parse(fix); } out = t.check(o, d); } catch (e) { throw e instanceof AiError ? e : new AiError('format', r.cut ? 'AI 응답이 너무 길어 중간에 끊겼습니다. 길이나 개수를 줄여 다시 시도해 주세요.' : 'AI 응답 형식이 맞지 않습니다.'); } }
      if (t.cacheSec) await store.saveCache(hash, { text: out, at: now(), task });
      return { text: out, cached: false, ...(me?.role === 'admin' ? { cost, est } : {}) };
    })().finally(() => running.delete(k));
    running.set(k, job); return job;
  }

  const A = {
    run,
    async status(_, me) {
      admin(me); const { s, fx } = await rate(await conf()), [qa, qc] = await Promise.all([store.quota('admin'), store.quota('customer')]);
      const providers = await Promise.all(Object.values(PROVIDERS).map(async p => ({ id: p.id, name: p.name, verified: p.verified, hasKey: await secrets.has(p.id).catch(() => false) })));
      return { test, settings: s, fx: fxView(fx, now()), priced: B.priced(B.forModel(s, s.model)), providers, admin: B.view(qa, B.limitsOf(s, 'admin'), now()), customer: B.view(qc, B.limitsOf(s, 'customer'), now()) };
    },
    async setKey({ provider, key }, me) {
      admin(me); const p = providerOf(provider), k = typeof key === 'string' ? key.trim() : '';
      if (!p) throw new AiError('bad-request', '없는 공급자입니다.'); if (!KEY.test(k)) throw new AiError('bad-request', 'API 키 형식을 확인해 주세요.');
      await secrets.set(p.id, k); return {};
    },
    async removeKey({ provider }, me) { admin(me); const p = providerOf(provider); if (!p) throw new AiError('bad-request', '없는 공급자입니다.'); await secrets.remove(p.id); return {}; },
    test: (_, me) => run({ task: 'ping', data: {} }, me),
  };
  return { async run(action, args, me) { if (!Object.hasOwn(A, action)) throw new AiError('bad-request', '지원하지 않는 요청입니다.'); return A[action](args || {}, me || {}); } };
}
