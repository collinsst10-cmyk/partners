// 새 버전 반영(v5.13): 배포 직후 브라우저가 예전 파일과 새 파일을 섞어 쓰면 메뉴는 새것인데 화면은 예전 것이 나온다.
// 변경 기록 파일이 바뀐 것을 보면(배포마다 바뀐다) 관리 화면 파일을 모두 새로 받은 뒤 한 번만 다시 연다.
import { ROUTES } from './menu.js';

const KEY = 'partners.adminBuild';
const IMP = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
export const depsOf = (src, base) => [...src.matchAll(IMP)].map(m => new URL(m[1], base).href);

async function tag() {
  const r = await fetch(new URL('../../CHANGELOG.md', import.meta.url), { method: 'HEAD', cache: 'no-store' });
  return r.ok ? r.headers.get('etag') || r.headers.get('last-modified') || '' : '';
}
async function renew() {
  const here = new URL('.', import.meta.url), seen = new Set();
  let todo = [new URL('app.js', here).href, ...new Set(ROUTES.map(r => new URL(`${r.mod}.js`, here).href))];
  const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href).filter(u => u.startsWith(location.origin));
  await Promise.all(css.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  while (todo.length && seen.size < 400) {
    const now = todo.filter(u => !seen.has(u) && u.startsWith(location.origin)); now.forEach(u => seen.add(u)); todo = [];
    await Promise.all(now.map(async u => {
      try { const r = await fetch(u, { cache: 'reload' }); if (r.ok) todo.push(...depsOf(await r.text(), u)); } catch {}
    }));
  }
}
let last = 0, run = false;
// busy(): 저장하지 않은 입력이 있으면 true. 그때는 다음 기회로 미룬다.
export async function check(busy = () => false) {
  if (run || Date.now() - last < 300000 || location.search.includes('demo=1')) return;
  last = Date.now(); run = true;
  try {
    const t = await tag(), old = localStorage.getItem(KEY);
    if (!t || t === old) return;
    if (!old) return localStorage.setItem(KEY, t);
    if (busy()) { last = 0; return; }
    await renew();
    localStorage.setItem(KEY, t);
    if (!busy()) location.reload();
  } catch {} finally { run = false; }
}
