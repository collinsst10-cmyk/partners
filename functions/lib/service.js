// 시장분석 서버 동작. 저장소·비밀 저장소·통신을 밖에서 받아 테스트할 수 있다
import { PROVIDERS, provider } from './providers/index.js';
import { MarketError } from './errors.js';
import { dedupe } from './normalize.js';
import * as Q from './quota.js';
import { merge, prune, dayRecord, kstDay } from './history.js';

const KEY = /^[\x21-\x7e]{12,200}$/;
const DEFAULT = 'encarapi';
// 다음 한국 날짜 0시(UTC 밀리초)
const nextKstDay = t => { const d = new Date(t + 9 * 36e5); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - 9 * 36e5; };
export const AUTO_STEPS = [30, 60, 120, 240, 360, 720, 1440];

export function createService({ store, secrets, fetch, test = false, baseUrl = null, now = Date.now, timeout = 20000 }) {
  // 조회 결과는 데이터베이스에 누적한다. 영구 저장이 확인되지 않은 업체는 보관 기한(policy.retainDays)이 지나면 지운다
  const running = new Map(), parts = new Map();
  const pick = id => { const p = provider(id || DEFAULT); if (!p) throw new MarketError('bad-request', '없는 제공업체입니다.'); if (p.status !== 'ready') throw new MarketError('not-ready', '아직 연동하지 않은 제공업체입니다.'); return p; };
  const keyOf = async p => { const k = await secrets.get(p.id); if (!k) throw new MarketError('no-key', 'API 키를 먼저 등록해 주세요.'); return k; };
  const mark = (p, fn) => store.updateConfig(c => { c.p ??= {}; c.p[p.id] ??= {}; fn(c.p[p.id], c); return c; });
  async function fail(p, e, what) {
    const er = e instanceof MarketError ? e : new MarketError('upstream', '처리하지 못했습니다.');
    await mark(p, s => { s.errors = [{ at: now(), what, code: er.code, msg: er.message }, ...(s.errors || [])].slice(0, 20); s.lastFail = now(); });
  }

  async function call(p, key, page, count, again = true) {
    await Q.reserve(store, p, now());
    const { path, query } = p.request(page, count), u = new URL((baseUrl || p.base) + path);
    for (const k in query) u.searchParams.set(k, query[k]);
    let r;
    try { r = await fetch(u, { headers: { accept: 'application/json', ...p.headers(key) }, redirect: 'error', signal: AbortSignal.timeout(timeout) }); }
    catch (e) { throw /timeout|abort/i.test(e?.name) ? new MarketError('timeout', '제공업체가 제때 응답하지 않았습니다. 잠시 후 다시 시도해 주세요.') : new MarketError('upstream', '제공업체 서버에 연결하지 못했습니다.'); }
    await Q.observe(store, p, p.rate?.(r.headers), now(), r.status === 429);
    if (r.status === 401 || r.status === 403) throw new MarketError('bad-key', 'API 키가 거부되었습니다. 키를 확인해 다시 등록해 주세요.');
    if (r.status === 429) throw new MarketError('rate-limited', '제공업체의 호출 한도에 도달했습니다. 한도가 초기화된 뒤 다시 시도해 주세요.');
    if (r.status === 503 && again) return call(p, key, page, count, false); // 문서 안내: 한 번만 다시 시도
    if (!r.ok) throw new MarketError('upstream', `제공업체 오류(${r.status})입니다. 잠시 후 다시 시도해 주세요.`);
    try { return await r.json(); } catch { throw new MarketError('format', '응답을 읽을 수 없습니다.'); }
  }
  // 최근 13개월의 날짜별 통계(한국 날짜 기준)
  const months = () => { const d = new Date(now() + 9 * 36e5); return Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7)); };
  async function out(p, D, cached) {
    const m = D.meta, daily = (await store.daily(p.id, months())).sort((a, b) => a.day < b.day ? -1 : 1);
    return { complete: m.complete, provider: p.id, providerName: p.name, source: p.source, test, at: m.at, prevAt: m.prevAt || null, total: m.total, calls: m.calls, items: D.items, cached, until: m.complete ? nextKstDay(m.at) : m.at + p.policy.cacheMinutes * 6e4,
      stored: { firstAt: m.firstAt, count: D.items.length, active: D.items.filter(x => x.active).length, retainDays: p.policy.retainDays, keepStats: p.policy.keepStats }, daily };
  }
  // 보관 기한이 지난 매물을 지운다. 지운 것이 있을 때만 다시 쓴다
  async function stored(p) {
    const D = await store.data(p.id); if (!D) return null;
    const keep = prune(D.items, now(), p.policy.retainDays); if (keep.length === D.items.length) return D;
    await store.saveData(p.id, D.meta, keep); return { meta: D.meta, items: keep };
  }
  async function save(p, c) {
    const old = await stored(p), run = merge(old?.items, c.items, c);
    if (!old) run.added = 0; // 첫 수집은 신규로 세지 않는다
    const items = prune(run.items, c.at, p.policy.retainDays), meta = { at: c.at, prevAt: old?.meta.at || null, firstAt: old?.meta.firstAt || c.at, total: c.total, calls: c.calls, complete: c.complete };
    await store.saveData(p.id, meta, items);
    if (p.policy.keepStats) await store.updateDay(p.id, kstDay(c.at), prev => dayRecord(c.items, { ...run, at: c.at, total: c.total, complete: c.complete }, prev));
    return { meta, items };
  }

  async function load(p) {
    const key = await keyOf(p); let calls = 0;
    // 중간에 실패하면 받은 페이지를 잠시 두었다가 이어서 받는다(호출 절약)
    let w = parts.get(p.id); if (!w || now() - w.at > p.policy.cacheMinutes * 6e4) parts.set(p.id, w = { at: now(), pages: [], total: 0, size: 0 });
    try {
      for (let i = w.pages.length, pages = w.size ? Math.ceil(w.total / w.size) : 1; i < pages; i++) {
        const r = p.parse(await call(p, key, i)); calls++;
        if (!r.len) break; // 더 줄 것이 없다
        w.pages.push(r.items); w.total = r.total;
        if (i === 0) {
          w.size = r.len; pages = Math.ceil(w.total / w.size);
          if (pages > p.maxPages) throw new MarketError('format', `매물 수(${w.total})가 예상보다 많아 조회를 멈췄습니다.`);
          if (pages > 1) { // 끝까지 받을 수 없으면 더 쓰지 않는다
            const q = Q.view(p, await store.quota(p.id), now());
            if (Math.min(q.day.left, q.month.left) < pages - 1) { parts.delete(p.id); throw new MarketError('quota', `전체 조회에 ${pages}회가 필요하지만 남은 호출이 부족합니다.`); }
          }
        }
      }
    } catch (e) { await fail(p, e, 'refresh'); throw e; }
    parts.delete(p.id);
    const items = dedupe(w.pages.flat()), c = { at: now(), total: w.total, calls, items, complete: items.length >= w.total * .97 };
    const D = await save(p, c);
    await mark(p, s => { s.lastOk = s.lastData = c.at; s.total = w.total; s.got = items.length; s.size = w.size; s.pages = w.pages.length; });
    return D;
  }

  const A = {
    async status() {
      const c = await store.config();
      const list = await Promise.all(PROVIDERS.map(async p => {
        if (p.status !== 'ready') return { id: p.id, name: p.name, status: p.status, note: p.note };
        const s = c.p?.[p.id] || {};
        let hasKey = false, secretError = null; try { hasKey = await secrets.has(p.id); } catch (e) { secretError = e instanceof MarketError ? e.message : '비밀 저장소를 확인하지 못했습니다.'; }
        const quota = Q.view(p, await store.quota(p.id), now());
        return { id: p.id, name: p.name, status: p.status, docs: p.docs, source: p.source, policy: p.policy, provides: p.provides, pageSize: p.pageSize, quota, hasKey, secretError,
          key: hasKey ? s.key || null : null, lastOk: s.lastOk || null, lastData: s.lastData || null, lastFail: s.lastFail || null, total: s.total ?? null, errors: s.errors || [], shape: s.shape || null,
          perRefresh: s.pages || Math.max(1, Math.ceil((s.total ?? 1100) / (s.size || p.pageSize))), state: !hasKey ? 'none' : (s.lastFail || 0) > (s.lastOk || 0) ? 'fail' : s.lastOk ? 'ok' : 'untested' };
      }));
      return { test, now: now(), active: c.active || DEFAULT, providers: list, autoSteps: AUTO_STEPS, auto: { on: false } };
    },
    async setProvider({ provider: id }) { pick(id); await store.updateConfig(c => ({ ...c, active: id })); return {}; },
    async setKey({ provider: id, key }, me) {
      const p = pick(id), k = typeof key === 'string' ? key.trim() : '';
      if (!KEY.test(k)) throw new MarketError('bad-request', 'API 키 형식을 확인해 주세요.');
      await secrets.set(p.id, k); parts.delete(p.id);
      await mark(p, s => { s.key = { at: now(), by: me.email }; delete s.lastOk; delete s.lastFail; delete s.shape; });
      return {};
    },
    async removeKey({ provider: id }) { const p = pick(id); await secrets.remove(p.id); await mark(p, s => { delete s.key; delete s.lastOk; delete s.lastFail; delete s.shape; }); return {}; },
    async setCap({ provider: id, day, month }) {
      const p = pick(id), v = (x, m) => { if (x == null) return null; if (!Number.isInteger(x) || x < 1 || x > m) throw new MarketError('bad-request', `한도는 1 이상 ${m} 이하로 입력해 주세요.`); return x; };
      const cap = { day: v(day, p.quota.day), month: v(month, p.quota.month) };
      await store.updateQuota(p.id, q => { const c = Object.fromEntries(Object.entries(cap).filter(e => e[1] != null)); if (Object.keys(c).length) q.cap = c; else delete q.cap; return Q.roll(q, now()); });
      return {};
    },
    async test({ provider: id }) {
      const p = pick(id), key = await keyOf(p);
      try {
        const j = await call(p, key, 0, 1), r = p.parse(j), shape = p.shape(j);
        const res = { total: r.total, shape, missing: p.expects.filter(k => shape.length && !shape.some(s => s.k === k)), sample: r.items[0] || null };
        await mark(p, s => { s.lastOk = now(); s.total = r.total; s.shape = { at: now(), fields: shape, missing: res.missing }; });
        return res;
      } catch (e) { await fail(p, e, 'test'); throw e; }
    },
    // 응답 진단: 한 페이지를 받아 개수와 값의 종류만 돌려준다(원문과 키는 돌려주지 않음)
    async probe({ provider: id, page, count }) {
      const p = pick(id), key = await keyOf(p), pg = Number.isInteger(page) && page >= 0 && page < 200 ? page : 0, ct = Number.isInteger(count) && count >= 1 && count <= p.pageSize ? count : p.pageSize;
      try { return p.inspect(await call(p, key, pg, ct)); } catch (e) { await fail(p, e, 'probe'); throw e; }
    },
    // 화면을 열 때: 저장된 자료만 돌려주고 외부 호출은 하지 않는다
    async get({ provider: id }) { const p = pick(id || (await store.config()).active), D = await stored(p); return D ? out(p, D, true) : { provider: p.id, empty: true }; },
    // 최신 데이터 불러오기: 방금(cacheMinutes 안) 저장한 자료가 있으면 외부 호출 없이 그것을 돌려준다. 키를 바꾼 뒤에는 새로 받는다
    async refresh({ provider: id }) {
      const c = await store.config(), p = pick(id || c.active), D = await stored(p);
      // 전체를 받은 자료는 그날(한국 날짜) 하루 동안 다시 쓴다. 시세는 실시간으로 바뀌지 않고 하루 호출 한도가 작다(사용자 결정 2026-12-12)
      const fresh = D && D.meta.at >= (c.p?.[p.id]?.key?.at || 0) && (now() - D.meta.at < p.policy.cacheMinutes * 6e4 || (D.meta.complete && kstDay(D.meta.at) === kstDay(now())));
      if (fresh) return out(p, D, true);
      if (!running.has(p.id)) running.set(p.id, load(p).finally(() => running.delete(p.id)));
      return out(p, await running.get(p.id), false);
    },
    async setAuto() { throw new MarketError('policy', '이 제공업체는 자동 수집과 저장을 허용한다는 문서가 확인되지 않아 자동 갱신을 켤 수 없습니다.'); },
  };
  return { async run(action, args, me) { if (!Object.hasOwn(A, action)) throw new MarketError('bad-request', '지원하지 않는 요청입니다.'); return A[action](args || {}, me || {}); } };
}
