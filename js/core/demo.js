// 예시 미리보기의 저장소. 서버 대신 이 탭의 메모리에서 읽고 쓴다. 실제 서버에는 아무것도 보내지 않는다.
// 바꾼 내용은 이 탭을 닫거나 '처음 상태로'를 누를 때까지 남아, 등록한 차량을 고객 화면에서 이어서 볼 수 있다.
import { seed, SHOT_OF } from './demo-data.js';
import { ready, shotSvg, plainSvg, videoSvg, docSvg } from './demo-art.js';
import { toMs, uid, toast } from './util.js';

const KEY = 'partners-demo-db', CACHE = 'partners-demo', VER = 6; // 6: PC HOME 운영 통계 예시(v5.150)
class Ts {
  constructor(ms) { this.seconds = Math.floor(ms / 1000); this.nanoseconds = (ms % 1000) * 1e6; }
  toMillis() { return this.seconds * 1000 + Math.round(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
}
const NOW = { op: 'now' }, isObj = x => x && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Ts);
const copy = x => x instanceof Ts ? new Ts(x.toMillis()) : x instanceof Date ? new Ts(+x) : x === NOW ? new Ts(Date.now()) : Array.isArray(x) ? x.map(copy)
  : isObj(x) ? Object.fromEntries(Object.entries(x).filter(e => e[1] !== undefined).map(([k, v]) => [k, v?.op === 'union' ? copy(v.v) : copy(v)])) : x;
// 시각은 { $ms } 로 적어 둔다(예시 자료와 보관용)
const revive = x => Array.isArray(x) ? x.map(revive) : isObj(x) ? ('$ms' in x ? new Ts(x.$ms) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, revive(v)]))) : x;
const pack = x => x instanceof Ts ? { $ms: x.toMillis() } : Array.isArray(x) ? x.map(pack) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, pack(v)])) : x;

let DB = new Map();
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ ver: VER, rows: [...DB].map(([k, v]) => [k, pack(v)]) })); } catch (e) { console.warn('예시 보관 실패', e); } };
function load() {
  try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s?.ver === VER) { DB = new Map(s.rows.map(([k, v]) => [k, revive(v)])); return true; } } catch {}
  return false;
}
// 같은 탭의 다른 프레임에서 바꾼 내용을 이어받는다
addEventListener('storage', e => { if (e.key === KEY && e.newValue) load(); });

/* ---------- 문서 읽기와 쓰기 ---------- */
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = isObj(v) && isObj(a[k]) && !v.op ? merge({ ...a[k] }, v) : v?.op === 'union' ? [...(a[k] || []), ...copy(v.v)] : copy(v); return a; };
const put = (r, data, opt) => DB.set(r.path, opt?.merge ? merge(copy(DB.get(r.path) || {}), data) : copy(data));
const patch = (r, data) => { if (!DB.has(r.path)) throw Object.assign(new Error('not-found'), { code: 'not-found' }); DB.set(r.path, merge(copy(DB.get(r.path)), data)); };
const ref = p => ({ path: p, id: p.split('/').pop() });
const snap = p => ({ id: ref(p).id, ref: ref(p), exists: () => DB.has(p), data: () => DB.has(p) ? copy(DB.get(p)) : undefined });
const plain = x => x instanceof Ts || x instanceof Date ? toMs(x instanceof Date ? +x : x) : x;
const OP = { '==': (a, b) => a === b, in: (a, b) => b.includes(a), '>=': (a, b) => a != null && a >= b, '<=': (a, b) => a != null && a <= b };
// 실시간 화면(대표와 상담하기)용: 저장할 때마다 구독한 화면을 다시 그린다
const subs = new Set();
const queue = [], saved = () => { keep(); subs.forEach(fn => fn()); };
const ops = () => ({ set: (r, d, o) => queue.push(() => put(r, d, o)), update: (r, d) => queue.push(() => patch(r, d)), delete: r => queue.push(() => DB.delete(r.path)) });
const flush = () => { queue.splice(0).forEach(fn => fn()); saved(); };

export const lite = {
  db: {},
  collection: (_, ...p) => ({ path: p.join('/'), w: [] }),
  doc: (_, ...p) => ref(p.join('/')),
  where: (k, o, v) => [k, o, v],
  // 정렬·개수 제한은 화면이 다시 정렬하므로 예시에서는 건너뛴다(조건만 쓴다)
  orderBy: () => null, limit: () => null,
  query: (c, ...w) => ({ path: c.path, w: [...c.w, ...w.filter(Array.isArray)] }),
  serverTimestamp: () => NOW,
  arrayUnion: (...v) => ({ op: 'union', v }),
  getDoc: async r => snap(r.path),
  getDocs: async c => {
    const pre = c.path + '/', docs = [...DB.keys()].filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/')).filter(k => { const d = DB.get(k); return c.w.every(([f, o, v]) => OP[o](plain(d[f]), plain(v))); }).map(snap);
    return { docs, empty: !docs.length, size: docs.length };
  },
  setDoc: async (r, d, o) => { put(r, d, o); saved(); },
  updateDoc: async (r, d) => { patch(r, d); saved(); },
  deleteDoc: async r => { DB.delete(r.path); saved(); },
  addDoc: async (c, d) => { const r = ref(`${c.path}/${uid(20)}`); put(r, d); saved(); return r; },
  writeBatch: () => ({ ...ops(), commit: async () => flush() }),
  onSnapshot: (q, cb) => { const run = async () => cb('w' in q ? await lite.getDocs(q) : snap(q.path)); subs.add(run); run(); return () => subs.delete(run); },
  runTransaction: async (_, fn) => { try { const x = await fn({ get: async r => snap(r.path), ...ops() }); flush(); return x; } finally { queue.length = 0; } },
};

/* ---------- 파일: 올린 사진은 이 브라우저에만 잠시 두고, 나머지는 그림으로 대신한다 ---------- */
const FILES = new Map(), URLS = new Map(), cacheUrl = p => new URL('demo-file/' + encodeURIComponent(p), new URL('../../', import.meta.url)).href;
const svg = s => URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
export function file(path) {
  if (FILES.has(path)) return FILES.get(path);
  const m = path.match(/^vehicles\/([a-z0-9]+)\/([a-z0-9]+)_[sml]\.jpg$/), key = m ? `${m[1]}/${m[2]}` : path;
  if (!URLS.has(key)) {
    const v = m && DB.get(`vehicles/${m[1]}`), d = m && DB.get(`vehicles/${m[1]}/vehicleMedia/${m[2]}`);
    const model = (v?.model || '').replace('Model ', '').toLowerCase();
    // 대표 사진(전면 45도)은 사이트의 실제 라인업 사진을 쓴다. 나머지 각도는 그림
    const sq = path.match(/^sellQuotes\/([a-z0-9]+)\/(\d+)\.jpg$/), q = sq && DB.get(`sellQuotes/${sq[1]}`);
    if (q) URLS.set(key, svg(shotSvg({ shot: ['f45', 'left', 'rear', 'dash', 'display', 'seatf', 'wheel', 'trunk', 'roof', 'frunk'][sq[2] % 10], label: '고객이 보낸 사진', model: q.car?.model || 'Model 3', color: 'white' }))); // 매입 접수 사진
    else if (/^site\/dealer/.test(path)) URLS.set(key, new URL('assets/brand/partners-mascot.webp', ROOT).href); // 대표 사진 자리: 대표 캐릭터
    else if (m && (d?.shot || 'f45') === 'f45' && 'sy3x'.includes(model) && model) URLS.set(key, new URL(`assets/lineup/model-${model}.webp`, ROOT).href);
    else URLS.set(key, svg(m ? shotSvg({ shot: d?.shot || 'f45', label: SHOT_OF(d), model: v?.model || 'Model 3', color: { gray: 'silver' }[v?.extColorCode] || v?.extColorCode || 'silver' }) : /doc_/.test(path) ? docSvg('증빙 자료') : plainSvg('예시 이미지')));
  }
  return URLS.get(key);
}
export const storage = {
  st: {}, s: {}, ref: (_, path) => ({ path }), getDownloadURL: async r => file(r.path),
  uploadBytes: async (r, blob) => { FILES.set(r.path, URL.createObjectURL(blob)); try { await (await caches.open(CACHE)).put(cacheUrl(r.path), new Response(blob)); } catch {} },
  deleteObject: async r => { FILES.delete(r.path); try { await (await caches.open(CACHE)).delete(cacheUrl(r.path)); } catch {} },
};

/* ---------- 시작과 끝 ---------- */
export async function start() {
  await ready();
  if (!load()) { try { await caches.delete(CACHE); } catch {} DB = new Map(Object.entries(seed()).map(([k, v]) => [k, revive(v)])); keep(); }
  else try { const c = await caches.open(CACHE), pre = cacheUrl(''); for (const r of await c.keys()) if (r.url.startsWith(pre)) FILES.set(decodeURIComponent(r.url.slice(pre.length)), URL.createObjectURL(await (await c.match(r)).blob())); } catch {}
}
export async function clear() { try { sessionStorage.removeItem(KEY); } catch {} try { await caches.delete(CACHE); } catch {} }

// 새 창으로 열리는 사이트 안의 주소에도 예시 표시를 붙이고, 전화·카카오톡·영상은 실행하지 않는다
const ROOT = new URL('../../', import.meta.url), stop = (e, t) => { e.preventDefault(); e.stopImmediatePropagation(); toast(t); };
const inside = a => { const h = a?.getAttribute('href') || ''; if (!h || h.startsWith('#')) return null; try { const u = new URL(a.href); return /^https?:/.test(u.protocol) && u.origin === ROOT.origin && u.pathname.startsWith(ROOT.pathname) ? u : null; } catch { return null; } };
const tag = e => { const a = e.target.closest?.('a[href]'), u = inside(a); if (u && !u.searchParams.has('demo') && (a.target === '_blank' || e.ctrlKey || e.metaKey || e.shiftKey || e.button)) { u.searchParams.set('demo', '1'); a.href = u.href; } };
for (const t of ['pointerdown', 'click', 'auxclick', 'contextmenu']) document.addEventListener(t, tag, true);
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]'), h = a?.href || '';
  if (/^(tel|sms|mailto):/.test(h)) return stop(e, '예시 미리보기에서는 전화나 문자를 실행하지 않습니다');
  if (/kakao\.com|kko\.to/.test(h)) return stop(e, '예시 미리보기에서는 카카오톡을 열지 않습니다');
  if (a?.dataset.video || /youtube\.com|youtu\.be|instagram\.com/.test(h) || e.target.closest?.('[data-play]')) stop(e, '예시 영상이라 재생하지 않습니다');
}, true);
const thumb = e => { const i = e.target; if (i.tagName === 'IMG' && /ytimg\.com\/vi\/demo/.test(i.src)) { URLS.has('video') || URLS.set('video', svg(videoSvg())); i.src = URLS.get('video'); } };
addEventListener('load', thumb, true); addEventListener('error', thumb, true);

// 고객 화면 위에 항상 보이는 안내 띠
const FULL = 'partners-demo-full';
// 'MEMBERS 회원 입장' / '일반 고객 입장': js/core/member.js 와 같은 키. 바꾸면 이 화면을 다시 열어 헤더·MEMBERS·내 차 판매에 같이 적용한다
const ROLE = 'demo-member', ROLES = [['verified', 'MEMBERS 회원', '회원'], ['guest', '일반 고객', '일반']];
const role = () => { try { return sessionStorage.getItem(ROLE) === 'guest' ? 'guest' : 'verified'; } catch { return 'verified'; } };
function bindRole(el) {
  el.querySelectorAll('[data-role]').forEach(b => { b.onclick = e => {
    e.preventDefault(); if (b.dataset.role === role()) return;
    try { sessionStorage.setItem(ROLE, b.dataset.role); } catch {}
    location.reload();
  }; });
}
const PAGES = [['HOME', ''], ['매물조회', 'cars/'], ['매물 상세조회', 'car/?id=demo0car00'], ['상담문의', 'contact/'], ['관심차량', 'cars/?wish=1'], ['내 차 판매', 'sell/'], ['MEMBERS', 'club/'], ['사후관리', 'care/']];
// 업무앱 › 고객 앱 미리보기의 '전체 화면으로 보기': 위 막대 없이 실제 고객 화면 그대로 쓰고, 작은 떠 있는 버튼만 둔다
function floating() {
  const back = sessionStorage.getItem(FULL), el = document.createElement('div'); el.className = 'demofab';
  el.innerHTML = `<style>.demofab{position:fixed;right:0;top:38%;z-index:2147483000;font:600 14px/1.3 Pretendard,system-ui,sans-serif}
.demofab>button{display:grid;place-items:center;width:22px;height:52px;padding:0 0 0 2px;border:1px solid rgba(255,255,255,.22);border-right:0;border-radius:10px 0 0 10px;background:rgba(20,20,20,.5);color:#fff;font:inherit;font-size:10px;line-height:1.1;writing-mode:vertical-rl;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);cursor:pointer}
.demofab nav{position:absolute;right:28px;top:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;width:min(280px,calc(100vw - 24px));padding:10px;border-radius:14px;background:#fff;color:#171717;box-shadow:0 8px 30px rgba(0,0,0,.35)}
.demofab nav[hidden]{display:none}.demofab nav p{grid-column:1/-1;margin:0 0 2px;color:#66685f;font-size:12px;font-weight:500}
.demofab nav a{display:grid;place-items:center;min-height:42px;border:1px solid #e0e0d6;border-radius:8px;color:inherit;text-decoration:none}
.demofab nav a[data-x]{grid-column:1/-1;border:0;background:#191919;color:#fff}
.demofab__role{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin-bottom:4px;padding:3px;border-radius:9px;background:#f0f0ea}
.demofab__role button{min-height:40px;padding:0 4px;white-space:nowrap;border:0;border-radius:7px;background:none;color:#66685f;font:inherit;font-size:13px;cursor:pointer}
.demofab__role [aria-pressed=true]{background:#fff;color:#171717;box-shadow:0 1px 3px rgba(0,0,0,.16)}</style>
<nav hidden aria-label="예시 미리보기 메뉴"><p>예시 미리보기 · 실제 판매 차량이 아닙니다</p><div class="demofab__role" role="group" aria-label="입장">${ROLES.map(([k, t]) => `<button type="button" data-role="${k}" aria-pressed="${k === role()}">${t}</button>`).join('')}</div>${PAGES.map(([t, h]) => `<a href="${ROOT}${h}${h.includes('?') ? '&' : '?'}demo=1">${t}</a>`).join('')}<a data-x href="${back}">업무앱으로 돌아가기</a></nav><button type="button" aria-label="예시 미리보기 메뉴" aria-expanded="false">예시</button>`;
  const nav = el.querySelector('nav'), btn = el.querySelector(':scope>button');
  btn.onclick = () => { nav.hidden = !nav.hidden; btn.setAttribute('aria-expanded', !nav.hidden); };
  bindRole(el);
  el.querySelector('[data-x]').onclick = async e => { e.preventDefault(); sessionStorage.removeItem(FULL); await clear(); window.name = ''; location.href = back; };
  document.body.append(el);
}
export function bar(device) {
  if (window.parent !== window) return;
  try { if (sessionStorage.getItem(FULL)) return floating(); } catch {}
  const el = document.createElement('div'); el.className = 'adminbar adminbar--demo'; el.setAttribute('role', 'status');
  el.innerHTML = `<span><b>예시 미리보기</b><span class="adminbar__x"> 실제 판매 차량이 아닙니다</span></span><div class="switch" role="group" aria-label="화면 전환"><a href="${ROOT}?view=customer" aria-current="true">고객용</a><a href="${ROOT}admin/">관리용</a></div><div class="switch adminbar__role" role="group" aria-label="입장">${ROLES.map(([k, , t]) => `<a href="#" data-role="${k}" ${k === role() ? 'aria-current="true"' : ''}>${t}</a>`).join('')}</div><div class="switch"><a href="${ROOT}?view=customer&demo=0" data-demo-end>끝내기</a></div>`;
  document.body.prepend(el); document.body.classList.add('has-adminbar'); device.deviceSwitch(el); bindEnd(el); bindRole(el);
}
export function bindEnd(el) {
  const x = el.querySelector('[data-demo-end]'); if (x) x.onclick = async e => { e.preventDefault(); const u = x.href; await clear(); location.href = u; };
  const r = el.querySelector('[data-demo-reset]'); if (r) r.onclick = async e => { e.preventDefault(); await clear(); location.reload(); };
}
// 업무앱 예시 미리보기 표시: 화면을 가리지 않는 오른쪽 작은 탭. 누르면 예시임을 알리고 고객 화면·처음 상태로·끝내기를 둔다
export function bizMark() {
  if (window.parent !== window || document.querySelector('.demofab')) return;
  const el = document.createElement('div'); el.className = 'demofab';
  el.innerHTML = `<style>.demofab{position:fixed;right:0;top:38%;z-index:2147483000;font:600 14px/1.3 Pretendard,system-ui,sans-serif}
.demofab>button{display:grid;place-items:center;width:22px;height:52px;padding:0 0 0 2px;border:1px solid rgba(0,0,0,.14);border-right:0;border-radius:10px 0 0 10px;background:#1f2a44;color:#fff;font:inherit;font-size:10px;line-height:1.1;writing-mode:vertical-rl;cursor:pointer}
.demofab nav{position:absolute;right:28px;top:0;display:grid;gap:6px;width:min(240px,calc(100vw - 24px));padding:10px;border-radius:14px;background:#fff;color:#171717;box-shadow:0 8px 30px rgba(0,0,0,.25)}
.demofab nav[hidden]{display:none}.demofab nav p{margin:0 0 2px;color:#66685f;font-size:12px;font-weight:500}
.demofab nav a{display:grid;place-items:center;min-height:42px;border:1px solid #e0e0d6;border-radius:8px;color:inherit;text-decoration:none}
.demofab nav a[data-x]{border:0;background:#191919;color:#fff}</style>
<button type="button" aria-expanded="false" aria-label="예시 미리보기 메뉴">예시</button><nav hidden aria-label="예시 미리보기 메뉴"><p>예시 미리보기 · 실제 고객·매출 자료가 아닙니다. 바꾼 내용은 저장되지 않습니다.</p>
<a href="${ROOT}?demo=1" target="_blank" rel="noopener">고객 화면 보기</a><a href="#" data-r>처음 상태로</a><a href="${ROOT}biz/?demo=0" data-x>예시 끝내기</a></nav>`;
  const nav = el.querySelector('nav'), btn = el.querySelector(':scope>button');
  btn.onclick = () => { nav.hidden = !nav.hidden; btn.setAttribute('aria-expanded', !nav.hidden); };
  el.querySelector('[data-r]').onclick = async e => { e.preventDefault(); await clear(); location.reload(); };
  el.querySelector('[data-x]').onclick = async e => { e.preventDefault(); await clear(); window.name = ''; location.href = e.currentTarget.href; };
  document.body.append(el);
}
