const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => MAP[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
const out = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(out).join('') : v instanceof Raw ? v.s : esc(v);
// 끼워 넣는 값은 모두 이스케이프된다
export const html = (st, ...v) => raw(st.reduce((a, s, i) => a + s + (i < v.length ? out(v[i]) : ''), ''));
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const set = (el, h) => { el.innerHTML = String(h); return el; };
// 기다리는 동안 글자('불러오는 중') 대신 내용 자리에 옅은 빛이 흐르는 칸(css/page-loading.css .ld). row=카드 높이 줄
export const loading = (n = 2, row = true) => html`<div class="ld${row ? ' ld--row' : ''}" role="status" aria-label="불러오는 중">${raw('<i></i>'.repeat(n))}</div>`;

export const num = n => Number(n).toLocaleString('ko-KR');
export const man = n => n == null || n === '' ? '가격 미정' : `${num(n)}만원`;
export const km = n => n == null ? '주행거리 미입력' : `${num(n)}km`;
export const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
// 한글 주소(%EC%A0…)를 사람이 읽는 글자로 바꾼다. 주소 구분 문자(%2F 등)는 그대로 둔다
export const readUrl = u => { try { return decodeURI(u); } catch { return u; } };
export const telHref = p => { const d = String(p || '').replace(/[^\d+]/g, ''); return d.length >= 8 ? `tel:${d}` : ''; };
export const toMs = t => !t ? 0 : t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : +t || 0;
export const dateText = t => { const m = toMs(t); return m ? new Date(m).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' }) : ''; };
export const uid = (n = 12) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map(x => a[x % a.length]).join(''); };
export const clone = o => JSON.parse(JSON.stringify(o));
export const getPath = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);
export const setPath = (o, p, v) => { const k = p.split('.'), l = k.pop(); k.reduce((x, y) => x[y] ??= {}, o)[l] = v; };

export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0';
  (document.querySelector('dialog[open]') || document.body).append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch {}
  a.remove(); return ok;
}
let tT;
export function toast(msg, kind = '') {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); }
  // 열린 대화상자보다 위에 보이도록 최상위 레이어를 쓴다
  if (t.showPopover) { document.body.append(t); t.popover = 'manual'; try { t.hidePopover(); } catch {} t.showPopover(); }
  else ($$('dialog[open]').at(-1) || document.body).append(t);
  t.className = 'toast ' + kind; t.textContent = msg; requestAnimationFrame(() => t.classList.add('is-on'));
  clearTimeout(tT); tT = setTimeout(() => t.classList.remove('is-on'), kind === 'bad' ? 6000 : 3000);
}
