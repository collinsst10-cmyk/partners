// 오늘: 새 상담·문의·예약, 오늘 할 일, 확인 필요 매물
import { html, set, $, toMs, man, toast } from '../../js/core/util.js';
import { fullName, LEAD_TYPES } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';
import { listLeads, today as todayKey } from '../../admin/js/data.js';
import { bar, ic, ago, dayKey, empty, sheet, coverImg, fillCovers } from './ui.js';
import { state, logout } from './app.js';
import { read, write } from '../../admin/js/suite.js';
import { guessRate, bumpRate, rateAge, RATE_STALE_DAYS } from '../../js/core/calc.js';

const OPEN = l => !['done', 'lost'].includes(l.status);
export const visitDay = l => l.detail?.visitDate || '';
// 상담 채팅 목록을 한 번만 읽는다(실시간 구독은 바로 끊는다)
async function chatsOnce() {
  const c = await import('../../js/core/chat.js');
  return new Promise(res => { let stop, got = null; c.watchAll(l => { got = l || []; res(got); stop?.(); }).then(s => { stop = s; if (got) s(); }).catch(() => res([])); });
}

export default async function (box, { me, alive }) {
  const [vs, leads, chats, cost] = await Promise.all([api.listVehicles(), listLeads(), me.owner ? chatsOnce() : [], read('homepageSettings', 'cost').catch(() => null)]);
  if (!alive()) return;
  const t = todayKey(), live = vs.filter(v => !v.isTest && !v.deletedAt);
  const newChat = chats.filter(c => c.ownerNew && c.status !== 'closed');
  const newLead = leads.filter(l => l.status === 'new');
  // 직거래 매입이 가장 급하다: 새 판매 문의는 오늘 화면 맨 위에 따로 보인다
  const newSell = newLead.filter(l => l.type === 'sell');
  const visits = leads.filter(l => OPEN(l) && visitDay(l) === t);
  const follow = leads.filter(l => OPEN(l) && l.nextAt && l.nextAt <= t && !visits.includes(l));
  const selling = live.filter(v => v.published && v.status === 'available');
  // 확인 필요: 판매 중이거나 준비 중인 차량의 부족한 점
  const need = live.filter(v => v.status !== 'sold').map(v => {
    const w = [];
    if (!v.cover || v.photoCount < 8) w.push(`사진 ${v.photoCount || 0}장`);
    if (!(v.price > 0)) w.push('가격 미정');
    if (v.ev?.soh == null) w.push('배터리 SOH 미입력');
    if (v.status === 'available' && !v.published) w.push('비공개');
    if (v.status === 'preparing' && Date.now() - toMs(v.statusAt || v.createdAt) > 14 * 864e5) w.push('준비 14일 넘음');
    return { v, w };
  }).filter(x => x.w.length).slice(0, 6);
  const tasks = [
    ...newChat.map(c => ({ href: `#/talk/c/${c.id}`, tag: '채팅', cls: 'red', t: c.name || '고객', s: c.lastText, at: c.lastAt })),
    ...visits.map(l => ({ href: `#/talk/l/${l.id}`, tag: '방문', cls: 'blue', t: l.name, s: `${l.detail?.visitTime || ''} ${l.vehicleName || ''}`.trim(), at: l.createdAt })),
    ...newLead.filter(l => !visits.includes(l) && l.type !== 'sell').map(l => ({ href: `#/talk/l/${l.id}`, tag: '신규', cls: 'red', t: l.name, s: `${LEAD_TYPES[l.type] || '문의'} · ${l.vehicleName || l.detail?.topic || l.message || ''}`, at: l.createdAt })),
    ...follow.map(l => ({ href: `#/talk/l/${l.id}`, tag: '연락', cls: 'amber', t: l.name, s: (l.log?.at(-1)?.text) || LEAD_TYPES[l.type] || '', at: l.updatedAt || l.createdAt })),
  ];
  const d = new Date(), hello = d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
  set(box, html`${bar('오늘', { right: html`<button class="bar__btn" type="button" id="me" aria-label="계정">${ic('more')}</button>` })}
    <section class="pad">
      <p class="hello"><span class="muted">${hello}</span><b>${me.name || '대표'}님, 오늘 할 일 ${tasks.length + newSell.length}건</b></p>
      ${newSell.length ? html`<div class="sellnew"><h2 class="h">새 매입 문의 <small>${newSell.length}</small></h2><ul class="list">${newSell.map(l => { const d = l.detail || {}; return html`<li><a class="row" href="#/talk/l/${l.id}"><span class="tag tag--red">${d.kind === '대차' ? '대차' : '매입'}</span><span class="row__m"><b>${l.name} · ${[d.model, d.year && `${d.year}년`].filter(Boolean).join(' ')}</b><small>${[d.km && (/^\d+$/.test(d.km) ? `${Number(d.km).toLocaleString()}km` : d.km), d.options, d.photos && `사진 ${d.photos}장`].filter(Boolean).join(' · ')}</small></span><small class="muted">${ago(l.createdAt)}</small></a></li>`; })}</ul></div>` : ''}
      <div class="kpis">
        ${me.owner ? html`<a class="kpi ${newChat.length ? 'is-hot' : ''}" href="#/talk"><b>${newChat.length}</b><span>새 채팅</span></a>` : ''}
        <a class="kpi ${newLead.length ? 'is-hot' : ''}" href="#/talk/leads"><b>${newLead.length}</b><span>새 문의</span></a>
        <a class="kpi" href="#/talk/leads"><b>${visits.length}</b><span>오늘 방문</span></a>
        <a class="kpi" href="#/cars"><b>${selling.length}</b><span>판매 중</span></a>
      </div>
      <h2 class="h">오늘 할 일</h2>
      ${tasks.length ? html`<ul class="list">${tasks.map(x => html`<li><a class="row" href="${x.href}"><span class="tag tag--${x.cls}">${x.tag}</span><span class="row__m"><b>${x.t}</b><small>${x.s}</small></span><small class="muted">${ago(x.at)}</small></a></li>`)}</ul>` : empty('지금 처리할 일이 없습니다', '새 상담이 오면 여기에 먼저 보입니다.')}
      ${rateRow(cost)}
      <div class="quick">
        <a class="btn btn--main" href="#/shoot">${ic('shoot')} 사진 촬영</a>
        <a class="btn" href="#/new">${ic('plus')} 차량 등록</a>
      </div>
      <h2 class="h">확인 필요 매물</h2>
      ${need.length ? html`<ul class="list">${need.map(({ v, w }) => html`<li><a class="row row--car" href="#/car/${v.id}"><span class="thumb">${coverImg(v)}</span><span class="row__m"><b>${fullName(v)}</b><small>${v.stockNo} · ${man(v.price)}</small><span class="warns">${w.map(x => html`<em>${x}</em>`)}</span></span>${ic('chev')}</a></li>`)}</ul>` : empty('모든 매물이 준비됐습니다')}
    </section>`);
  fillCovers(box, need.map(x => x.v));
  $('#me', box).onclick = () => {
    const s = sheet(html`<h2>${me.name || me.email}</h2><p class="muted">${me.email}${me.owner ? ' · 대표' : ''}</p>
      <div class="sheet__list"><a class="btn btn--block" href="../admin/">PC 관리자 열기</a><a class="btn btn--block" href="../" target="_blank" rel="noopener">고객 홈페이지 보기</a><button class="btn btn--block btn--bad" type="button" id="out">로그아웃</button></div>`);
    $('#out', s).onclick = () => { s.close(); logout(); };
  };
  const rr = $('#rate', box); if (rr) rr.onclick = () => rateSheet(cost || {}, () => dispatchEvent(new HashChangeEvent('hashchange')));
  state.unread = newChat.length;
}

// 할부 금리: 캐피탈사 안내가 바뀌었을 때 숫자 하나만 고치거나, 그대로면 '맞음'으로 확인일만 남긴다
function rateRow(D) {
  const age = rateAge(D), old = age == null || age > RATE_STALE_DAYS;
  return html`<ul class="list"><li><button type="button" class="row" id="rate"><span class="tag tag--${old ? 'amber' : 'gray'}">금리</span><span class="row__m"><b>할부 금리 연 ${guessRate(D)}%</b><small>${age == null ? '확인한 기록 없음' : age ? `${age}일 전 확인` : '오늘 확인'}${old ? ' · 확인 필요' : ''}</small></span>${ic('chev')}</button></li></ul>`;
}
function rateSheet(D, done) {
  const s = sheet(html`<h2>할부 금리</h2><p class="muted">거래 캐피탈사 기준 금리. 고객 화면에는 ‘예상’으로만 보입니다.</p>
    <label class="f"><span>연 금리(%)</span><input id="rv" inputmode="decimal" value="${guessRate(D)}"></label>
    <div class="sheet__btns"><button class="btn" type="button" data-same>그대로 맞음</button><button class="btn btn--main" type="button" data-save>저장</button></div>`);
  const { updatedAt, ...keep } = D, day = todayKey();
  const save = async rate => { if (!(rate >= 0 && rate <= 30)) return toast('0~30% 사이로 입력해 주세요', 'bad'); try { await write(['homepageSettings', 'cost'], bumpRate(keep, rate, day)); toast('저장했습니다'); s.close(); done(); } catch (e) { toast(api.errText(e), 'bad'); } };
  $('[data-same]', s).onclick = () => save(guessRate(D));
  $('[data-save]', s).onclick = () => { const x = $('#rv', s).value.trim(); save(x === '' ? NaN : +x); };
}
