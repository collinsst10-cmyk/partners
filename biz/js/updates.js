// 운영관리 > 업데이트 사항(v4.0). 저장소 CHANGELOG.md 하나를 그대로 읽는다(서버·DB 없음).
// 버전 제목(## v3.94 · 2026-12-16 제목) 바로 아래 '> ' 줄 = 대표가 읽는 쉬운 설명, '- ' 줄 = 자세한 변경 내용.
// 쉬운 설명이 없는 옛 항목은 자세한 내용에서 파일 이름·코드만 빼고 보여 준다. 새 항목 표시는 이 기기에만 기억(localStorage).
import { html, set, $ } from '../../js/core/util.js';
import { bar, ic, empty } from './ui.js';
import { fps } from './fps.js';
import { parse, cmp } from './updates-data.js';

const SRC = new URL('../../CHANGELOG.md', import.meta.url).href, KEY = 'partners-biz-updates';

let memo = null;
export function load() {
  return memo ||= fetch(SRC, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`업데이트 기록을 읽지 못했습니다(${r.status})`); return r.text(); }).then(parse).catch(e => { memo = null; throw e; });
}

// 새 업데이트: 기기마다 기준 버전 이후이면서 아직 열어 보지 않은 것. 처음 쓰는 기기는 가장 최근 날짜의 업데이트만 새것으로
function state(L) {
  let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  if (!s?.base) { const last = L.find(e => e.d < L[0]?.d); s = { base: last?.v || '0', read: [] }; save(s); }
  return s;
}
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
export const isNew = (s, e) => cmp(e.v, s.base) > 0 && !s.read.includes(e.key);
export async function unseen() { const L = await load(), s = state(L); return L.filter(e => isNew(s, e)); }
export async function markAll() { const L = await load(), s = state(L); for (const e of L) if (isNew(s, e)) s.read.push(e.key); save(s); }
export async function newCount() { const L = await load(), s = state(L); return { n: L.filter(e => isNew(s, e)).length, top: L[0] }; }

const md = d => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;

export default async function updatesView(box, { parts, alive }) {
  set(box, html`${bar('업데이트 사항', { back: parts[2] ? '#/ops/updates' : '#/ops' })}<section class="pad"><p class="muted small">불러오는 중…</p></section>`);
  let L; try { L = await load(); } catch (e) { if (alive()) set(box, html`${bar('업데이트 사항', { back: '#/ops' })}<section class="pad">${empty('업데이트 기록을 불러오지 못했어요', e.message)}</section>`); return; }
  if (!alive()) return;
  const s = state(L);
  return parts[2] ? detail(box, L, s, parts[2]) : list(box, L, s);
}

// 목록: 날짜마다 한 화면(풀 페이지 스크롤). 줄 = 제목 + 버전, 새 업데이트는 작은 점.
// 하루치가 화면에 다 안 들어가면 그 날짜를 여러 화면으로 나눈다(안쪽 스크롤·하단 메뉴 가림 없음)
function list(box, L, s) {
  if (!L.length) return set(box, html`${bar('업데이트 사항', { back: '#/ops' })}<section class="pad">${empty('아직 업데이트 기록이 없어요', '')}</section>`);
  const days = []; for (const e of L) { const g = days.at(-1); if (g?.d === e.d) g.L.push(e); else days.push({ d: e.d, L: [e] }); }
  const row = e => html`<li><a href="#/ops/updates/${e.key}"><span>${e.t || `v${e.v}`}<small>v${e.v}</small></span>${isNew(s, e) ? html`<i class="upd-dot" aria-label="새 업데이트"></i>` : ''}${ic('chev')}</a></li>`;
  const draw = per => {
    const pages = days.flatMap(g => { const n = Math.ceil(g.L.length / per); return Array.from({ length: n }, (_, k) => ({ g, k, n, L: g.L.slice(k * per, (k + 1) * per) })); });
    set(box, html`${bar('업데이트 사항', { back: '#/ops' })}
      <div class="fps upd-fps"><div class="fps__tr">${pages.map(p => html`<section data-t="${md(p.g.d)}"><div class="fps__sc">
        <h2 class="upd-day"><b>${md(p.g.d)}</b><small>${p.n > 1 ? `${p.k + 1} / ${p.n}` : `${p.g.L.length}개`}</small></h2>
        <ul class="dh-list upd-list">${p.L.map(row)}</ul>
      </div></section>`)}</div><nav class="fps__dots" aria-label="화면 이동"></nav></div>`);
    return $('.upd-fps', box);
  };
  // 한 화면에 들어가는 줄 수: 첫 화면을 그려 실제 높이로 잰다(머리·하단 메뉴 제외)
  const vp = draw(99), sc = $('.fps__sc', vp), li = $('.upd-list li', vp), head = $('.upd-day', vp);
  const room = innerHeight - vp.getBoundingClientRect().top - ($('.tab-dock')?.offsetHeight || 0);
  const pad = sc ? parseFloat(getComputedStyle(sc).paddingTop) + parseFloat(getComputedStyle(sc).paddingBottom) : 20;
  const per = Math.max(3, Math.floor((room - pad - (head?.offsetHeight || 30) - 16) / (li?.offsetHeight || 56)));
  const vp2 = draw(per), n = vp2.querySelectorAll('.fps__tr>section').length;
  vp2.classList.toggle('is-many', n * 14 > room - 24); // 점이 화면보다 길면 점 대신 날짜·쪽 표시만
  fps(vp2);
}

// 한 버전: 날짜·제목 → 쉬운 설명 → (접힘) 자세한 변경 내용 → 이전·다음 버전
function detail(box, L, s, key) {
  const i = L.findIndex(e => e.key === key), e = L[i];
  if (!e) return set(box, html`${bar('업데이트 사항', { back: '#/ops/updates' })}<section class="pad">${empty('이 버전을 찾지 못했어요', '목록에서 다시 골라 주세요.')}</section>`);
  if (!s.read.includes(e.key) && cmp(e.v, s.base) > 0) { s.read.push(e.key); save(s); }
  const main = e.easy.length ? e.easy : e.more, more = e.easy.length ? e.more : [];
  const nav = (x, dir) => x ? html`<a class="upd-nav upd-nav--${dir}" href="#/ops/updates/${x.key}">${dir === 'prev' ? ic('back') : ''}<span><small>${dir === 'prev' ? '이전' : '다음'}</small>v${x.v}</span>${dir === 'next' ? ic('chev') : ''}</a>` : html`<span class="upd-nav is-off"></span>`;
  set(box, html`${bar(`v${e.v}`, { back: '#/ops/updates' })}<section class="pad upd">
    <small class="upd-date">${e.d.slice(0, 4)}년 ${md(e.d)}</small>
    <h2 class="upd-t">${e.t}</h2>
    <ul class="upd-easy">${main.map(x => html`<li>${x}</li>`)}</ul>
    ${more.length ? html`<details class="upd-more"><summary>자세한 변경 내용<small>${more.length}개</small>${ic('chev')}</summary><ul>${more.map(x => html`<li>${x}</li>`)}</ul></details>` : ''}
    <div class="upd-navs">${nav(L[i + 1], 'prev')}${nav(L[i - 1], 'next')}</div>
  </section>`);
}

// HOME 위 알림(v4.0): 안 본 업데이트가 있으면 머리 아래에 내려오는 한 줄. 누르면 가장 새 업데이트, ✕는 모두 본 것으로
export async function homeNotice(root, alive) {
  const L = await unseen().catch(() => []); if (!L.length || !alive() || !root.isConnected) return;
  const e = L[0], el = document.createElement('div'); el.className = 'upd-pop'; el.setAttribute('role', 'status');
  set(el, html`<a href="#/ops/updates/${e.key}"><i class="upd-pop__dot" aria-hidden="true"></i><span><small>업데이트 내역이 있습니다${L.length > 1 ? ` · ${L.length}개` : ''}</small><b>v${e.v} ${e.t}</b></span>${ic('chev')}</a><button type="button" aria-label="닫기">${ic('x')}</button>`);
  $('button', el).onclick = () => { el.classList.add('is-out'); markAll(); setTimeout(() => el.remove(), 260); };
  root.append(el);
}
