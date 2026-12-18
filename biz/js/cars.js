// 매물: 목록, 빠른 수정(상태·공개·가격·주행거리·메모), 등록·정보 채우기(공개에 필요한 정보 전부). 세밀한 사진 보정·딜러 정보는 PC 관리자에서.
import { html, raw, set, $, $$, man, km, num, uid, toast, toMs } from '../../js/core/util.js';
import { fs, demo } from '../../js/core/firebase.js';
import { fullName, isListed, STATUS, STATUS_ORDER, TESLA, HISTORY, HV, HW, AP, YN, LIEN, SALETYPE, newVehicle, newPrivate, basicProblems, publishProblems } from '../../js/core/model.js';
import { EXT_COLORS, INT_COLORS, OTHER_COLOR, colorsFor } from '../../js/core/colors.js';
import * as api from '../../admin/js/api.js';
import { list as listCol, listLeads, median } from '../../admin/js/data.js';
import { allEvents } from '../../admin/js/evcache.js';
import { aggregate } from '../../admin/js/interest-calc.js';
import { inStock, ageKey, missingInfo, koreaDay } from './home-data.js';
import { bar, ic, chip, empty, coverImg, fillCovers, busy, ask, dayKey, REG, regSteps, regCap, stepN, stepTag, stepSeen, sheet, setCarHome, carHome } from './ui.js';
import { mount as mountInsight, newInsight } from './insight.js';
import * as MT from './match.js';
import { open as openOptions, loadCheck, syncOptions, forgetCheck, countYes } from './smartopt.js';


// 추가 정보(PC 관리자에만 있던 항목): 배터리 진단 방법·보증·충전 특이사항, 보험처리·이력 조회, 차량가 외 별도 비용.
// 확인한 값만 넣는다. 보험 이력 자료를 올리면 AI가 읽은 값이 여기에 먼저 채워진다
const MORE = [['ev', 'sohMethod', '배터리 진단 방법', '예: 서비스센터 진단'], ['ev', 'warranty', '배터리 보증', '예: 2031-05까지 또는 192,000km'], ['ev', 'charging', '충전 특이사항', '예: 완속·급속 정상'],
  ['legal', 'insCount', '보험처리 건수', '0', '건'], ['legal', 'insAmount', '보험처리 금액', '0', '만원'], ['legal', 'histSrc', '이력 조회 출처', '예: 카히스토리'], ['legal', 'histAt', '이력 조회일', '', '', 'date']];
const moreN = F => MORE.filter(([g, k]) => F[g]?.[k] != null && F[g][k] !== '').length + ((F.fees || []).length ? 1 : 0);
function openMore(F, done) {
  const fees = (F.fees || []).map(x => ({ ...x }));
  const feeRows = () => fees.map((x, i) => html`<div class="mfee"><input data-fi="${i}" data-n="name" value="${x.name}" placeholder="항목 (예: 매도비)" aria-label="비용 항목"><span class="unit"><input data-fi="${i}" data-n="amount" inputmode="numeric" value="${x.amount ?? ''}" aria-label="금액"><i>만원</i></span><button type="button" class="btn btn--icon" data-fdel="${i}" aria-label="비용 삭제">✕</button></div>`);
  const d = sheet(html`<h2>추가 정보</h2><p class="muted">확인한 값만 넣어 주세요. 비워 두면 고객 화면에 나오지 않아요.</p>
    <form class="more" id="mf">${[[0, 1], [2], [3, 4], [5, 6]].map(ix => html`<div class="${ix.length > 1 ? 'grid2' : ''}">${ix.map(i => { const [g, k, n, ph, u, t] = MORE[i], v = F[g]?.[k] ?? ''; const inp = html`<input name="${g}.${k}" ${t ? raw(`type="${t}"`) : ''} ${u ? raw('inputmode="numeric"') : ''} value="${v}" placeholder="${ph}">`; return html`<label class="f"><span>${n}</span>${u ? html`<span class="unit">${inp}<i>${u}</i></span>` : inp}</label>`; })}</div>`)}
      <p class="pg__h">차량가 외 별도 비용</p><div id="mfees">${feeRows()}</div><button class="btn" type="button" id="mfAdd">비용 추가</button></form>
    <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" id="mfOk">넣기</button></div>`);
  const f = $('#mf', d), redraw = () => set($('#mfees', d), feeRows());
  f.addEventListener('input', e => { const x = e.target; if (x.dataset.fi) fees[x.dataset.fi][x.dataset.n] = x.dataset.n === 'amount' ? (x.value.replace(/\D/g, '') === '' ? null : +x.value.replace(/\D/g, '')) : x.value; });
  f.addEventListener('click', e => { const b = e.target.closest('[data-fdel]'); if (b) { fees.splice(+b.dataset.fdel, 1); redraw(); } if (e.target.id === 'mfAdd') { fees.push({ name: '', amount: null }); redraw(); $$('#mfees [data-n=name]', d).at(-1)?.focus(); } });
  $('#mfOk', d).onclick = () => {
    for (const [g, k, , , u] of MORE) { const v = f.elements[`${g}.${k}`].value.trim(); F[g][k] = u ? (v.replace(/\D/g, '') === '' ? null : +v.replace(/\D/g, '')) : v; }
    F.fees = fees.filter(x => x.name.trim()).map(x => ({ name: x.name.trim(), amount: x.amount })); d.close(); done();
  };
}

export default async function (box, ctx) {
  const [name, id, sub] = ctx.parts;
  if (name === 'reg') return id ? done(box, ctx, id) : regHome(box, ctx);
  if (name === 'new') return id === 'info' ? editor(box, ctx, null) : newStart(box, ctx);
  if (name === 'car' && id && sub === 'edit') return editor(box, ctx, id);
  if (name === 'car' && id && sub === 'photos') return (await import('./shoot.js')).photos(box, ctx, id);
  if (name === 'car' && id && sub === 'check') return (await import('./check.js')).default(box, ctx, id);
  if (name === 'car' && id) return detail(box, ctx, id);
  return list(box, ctx);
}

/* ---------- 매물등록: 새 차량 등록 + 등록 중인 차량(공개 전) ---------- */
// 매물관리 안의 두 화면: 매물 등록 / 매물조회
const seg = cur => html`<nav class="steps" aria-label="매물관리">${[['reg', '매물 등록'], ['cars', '매물조회']].map(([k, n]) => html`<a href="#/${k}" aria-current="${k === cur}">${n}</a>`)}</nav>`;
const carBar = () => bar('매물관리', { right: html`<a class="btn btn--main car-add" href="#/new">${ic('plus')}차량 등록</a>` });
const carMeta = v => [v.stockNo, v.year ? `${v.year}년식` : '연식 미입력'].filter(Boolean).join(' · ');
// 차량 화면의 뒤로: 들어온 목록(매물 등록·매물조회)으로 돌아간다(사용자 요청 2026-12-10)
let from = '#/reg';
async function regHome(box, { alive }) {
  from = '#/reg'; setCarHome('reg');
  const [all, dealer] = await Promise.all([api.listVehicles(), api.dealerWithUrl().catch(() => null)]); if (!alive()) return;
  const live = all.filter(v => !v.isTest && !v.deletedAt && v.status !== 'sold').sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  const vs = live.filter(v => !v.published);
  // 공개 완료: 최근 7일 안에 손본 공개 차량 5대까지(공개 시각 필드가 없어 수정 시각 기준). 전체는 매물조회
  const wk = Date.now() / 1000 - 7 * 86400, pub = live.filter(v => v.published && (v.updatedAt?.seconds || 0) > wk).slice(0, 5);
  const left = v => publishProblems({ ...v, status: 'available' }, dealer, null, null).filter(p => p.key !== 'pub' && p.key !== 'status' && p.key !== 'plate');
  // 공개 대기(다 채움)·수정 필요(하다 멈춤)·공개 완료를 알약으로 골라 그 분류만 보여 준다(사용자 요청 2026-12-10)
  const G = { wait: vs.filter(v => !left(v).length), fix: vs.filter(v => left(v).length), pub };
  const P = [['wait', '공개 대기'], ['fix', '수정 필요'], ['pub', '공개 완료']];
  if (!G[regTab]?.length) regTab = P.find(([k]) => G[k].length)?.[0] || 'wait';
  // 공개 대기에서 '선택'을 누르면 여러 대를 골라 한 번에 공개한다. pick: 고른 차량(null이면 평소 목록)
  let pick = null, running = false;
  const row = v => { const n = left(v).length, body = html`
      <span class="car__img">${coverImg(v)}<span class="car__n">${v.photoCount || 0}장</span></span>
      <span class="car__m"><b>${fullName(v)}</b><small class="muted">${carMeta(v)}</small>
        ${v.published ? html`<small class="muted">홈페이지 공개 중</small>` : html`<small class="${n ? 'car__pending' : 'muted'}">${n ? `공개까지 ${n}개 남음` : '공개 준비 완료'}</small>`}</span>`;
    return pick ? html`<li><label class="car car--pick"><input type="checkbox" data-pick="${v.id}" aria-label="${fullName(v)} 선택" ${pick.has(v.id) ? 'checked' : ''}>${body}</label></li>` : html`<li><a class="car" href="#/reg/${v.id}">${body}<span class="car__arrow">${ic('chev')}</span></a></li>`; };
  const publish = async () => {
    const ids = G.wait.filter(v => pick.has(v.id)).map(v => v.id), N = ids.length, names = new Map(G.wait.map(v => [v.id, fullName(v)]));
    if (!N || running || !await ask(`${N}대를 홈페이지에 공개할까요?`, '고객 화면에 바로 보입니다. 판매 준비 중 차량은 판매 가능으로 바뀝니다.', `${N}대 공개`) || !alive()) return;
    running = true; box.querySelectorAll('.pickbar button,.pickbar input,[data-pick],[data-g],#pubAll').forEach(x => { x.disabled = true; });
    const { done: ok, failed } = await api.publishMany(ids, (i, n) => { const b = $('#pubAll', box); if (b) b.textContent = `공개 중 ${i}/${n}`; });
    if (ok.length) toast(`${ok.length}대를 홈페이지에 공개했습니다`);
    if (!alive()) { if (failed.length) toast(`${failed.length}대는 공개하지 못했습니다. 공개 대기에서 확인해 주세요`, 'bad'); return; }
    if (ok.length === G.wait.length) regTab = 'pub';
    if (failed.length) sheet(html`<h2>${failed.length}대는 공개하지 못했습니다</h2><p class="muted">누르면 차량 화면으로 이동합니다.</p>
      <ul class="rgd__miss">${failed.map(({ id, error }) => html`<li><a href="#/reg/${id}" data-close><span>${names.get(id)}<small class="bad">${error instanceof api.PublishError ? `부족한 항목: ${error.problems.map(p => p.label).join(', ')}` : error.code === 'unavailable' ? '인터넷 연결을 확인해 주세요' : api.errText(error)}</small></span>${ic('chev')}</a></li>`)}</ul>`);
    await regHome(box, { alive });
  };
  const EMPTY = { wait: '공개 대기 차량이 없습니다', fix: '수정 필요 차량이 없습니다', pub: '최근 7일 공개 차량이 없습니다' };
  const draw = () => {
    set(box, html`${carBar()}${seg('reg')}<section class="pad">
    <div class="reg-totals" role="group" aria-label="공개 상태">${P.map(([k, t]) => html`<button type="button" data-g="${k}" aria-pressed="${regTab === k}"><b>${num(G[k].length)}</b><span>${t}</span></button>`)}</div>
    ${regTab === 'wait' && G.wait.length ? html`<div class="pickbar">${pick ? html`<label><input type="checkbox" id="pickAll"><b>전체 선택</b></label><button type="button" id="pickOff">취소</button>` : html`<button type="button" id="pickOn">선택해서 한꺼번에 공개</button>`}</div>` : ''}
    ${G[regTab].length ? html`<ul class="cars">${G[regTab].map(row)}</ul>` : empty(EMPTY[regTab], '')}
  </section>${pick ? html`<div class="savebar"><span id="pickN" role="status"></span><button class="btn btn--main" type="button" id="pubAll"></button></div>` : ''}`);
    box.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { regTab = b.dataset.g; pick = null; draw(); });
    const on = $('#pickOn', box); if (on) on.onclick = () => { pick = new Set(); draw(); };
    if (pick) {
      const all = $('#pickAll', box), go = $('#pubAll', box), boxes = [...box.querySelectorAll('[data-pick]')];
      const sync = () => { const n = pick.size; all.checked = n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; $('#pickN', box).textContent = n ? `${n}대 선택` : '차량을 선택하세요'; go.textContent = '홈페이지 공개'; go.disabled = !n; };
      boxes.forEach(c => c.onchange = () => { c.checked ? pick.add(c.dataset.pick) : pick.delete(c.dataset.pick); sync(); });
      all.onchange = () => { const v = all.checked; boxes.forEach(c => { c.checked = v; v ? pick.add(c.dataset.pick) : pick.delete(c.dataset.pick); }); sync(); };
      $('#pickOff', box).onclick = () => { pick = null; draw(); }; go.onclick = publish; sync();
    }
    fillCovers(box, G[regTab]);
  };
  draw();
}
let regTab = '';

/* ---------- 등록 완료: 홈페이지 공개 여부 결정 + 수정·미리보기(판매 상태·가격·메모·링크는 매물조회의 차량 화면) ---------- */
async function done(box, { alive }, id) {
  from = '#/reg'; setCarHome('reg');
  const top = bar('매물등록', { back: '#/reg' });
  let [r, dealer] = await Promise.all([api.loadVehicle(id), api.dealerWithUrl().catch(() => null)]); if (!alive()) return;
  if (!r || r.vehicle.deletedAt) return set(box, html`${top}<section class="pad">${empty('삭제된 차량입니다')}</section>`);
  // 판매 준비 중 차량은 공개할 때 판매 가능으로 함께 바꾼다. 딜러 정보를 못 읽었으면 그 항목은 저장할 때 서버 자료로 다시 확인한다
  const live = v => v.status === 'preparing' ? { ...v, status: 'available' } : v;
  const missing = () => publishProblems(live(r.vehicle), dealer, null, r.priv).filter(p => dealer || p.tab !== 'dealer');
  const fixUrl = p => p.tab === 'photo' ? `#/car/${id}/photos` : PAGE_OF[p.key] ? `#/car/${id}/edit/${PAGES.findIndex(x => x[0] === PAGE_OF[p.key])}` : p.tab === 'dealer' ? '../admin/#/dealer' : '';
  const showMissing = list => sheet(html`<h2>공개 전에 채워 주세요</h2><p class="muted">누르면 입력 화면으로 이동합니다.</p>
    <ul class="rgd__miss">${list.map(p => { const u = fixUrl(p); return html`<li>${u ? html`<a href="${u}" data-close><span>${p.label}${p.tab === 'dealer' ? html` <small class="muted">딜러 정보</small>` : ''}</span>${ic('chev')}</a>` : html`<p>${p.label}</p>`}</li>`; })}</ul>`);
  // 공개 전 확인(v4.40): 값 불일치·사고 내용·빠진 사진 등을 규칙으로 모아 한 줄로 보여 주고, 누르면 고칠 화면으로 간다
  const { review } = await import('./review-calc.js'); if (!alive()) return;
  const goUrl = g => g === 'photos' ? `#/car/${id}/photos` : g === 'check' ? `#/car/${id}/check` : `#/car/${id}/edit/${Math.max(0, PAGES.findIndex(x => x[0] === g))}`;
  const rvRow = x => html`<li><a href="${goUrl(x.go)}" data-close><span>${x.t}${x.d ? html`<small class="muted">${x.d}</small>` : ''}</span>${ic('chev')}</a></li>`;
  const showReview = R => sheet(html`<h2>공개 전 확인</h2>
    ${R.need.length ? html`<p class="rv__h bad">확인 필요 ${R.need.length}</p><ul class="rgd__miss">${R.need.map(rvRow)}</ul>` : html`<p class="muted">값이 서로 다른 항목은 없어요.</p>`}
    ${R.warn.length ? html`<p class="rv__h">알아 두기 ${R.warn.length}</p><ul class="rgd__miss">${R.warn.map(rvRow)}</ul>` : ''}
    ${R.filled.length ? html`<p class="rv__h">AI가 넣은 값 ${R.filled.length}</p><ul class="rv__ai">${R.filled.map(x => html`<li><span>${x.name}</span><b>${x.value}</b><small class="muted">${x.src}</small></li>`)}</ul>` : ''}`);
  const draw = () => {
    const v = r.vehicle, left = missing(), basic = !basicProblems(v).length, R = review(v, r.priv, r.media);
    set(box, html`${top}<section class="pad rgd">
      <div class="rgd__img">${coverImg(v)}</div>
      <div class="rgd__sum"><h2>${fullName(v)}</h2><p class="muted">${v.stockNo} · ${v.year ? `${v.year}년식` : '연식 미입력'} · 사진 ${v.photoCount || 0}장</p></div>
      <div class="card rgd__card">
        <div class="rgd__ok"><i class="${basic ? '' : 'is-left'}">${ic(basic ? 'check' : 'alert')}</i><span><b>${basic ? '매물등록 완료' : '차량 정보 입력 중'}</b>${left.length ? html`<small class="bad">공개 필수 정보 ${left.length}개 남음</small>` : html`<small class="muted">공개 필수 정보 입력 완료</small>`}</span>
          ${left.length ? html`<button class="rgd__see" type="button" id="miss">항목 보기</button>` : ''}</div>
        <button class="rgd__ok rgd__rv" type="button" id="rv"><i class="${R.need.length ? 'is-bad' : 'is-left'}">${ic(R.need.length ? 'alert' : 'check')}</i><span><b>공개 전 확인</b><small class="${R.need.length ? 'bad' : 'muted'}">${R.need.length ? `확인할 것 ${R.need.length}개` : R.warn.length ? `알아 두면 좋은 것 ${R.warn.length}개` : '확인할 것이 없어요'}${R.filled.length ? ` · AI가 넣은 값 ${R.filled.length}개` : ''}</small></span><em class="rgd__see">보기</em></button>
        <label class="sw rgd__sw ${v.published ? 'is-on' : ''}"><span><b>홈페이지 공개</b><small role="status">${v.published ? '고객에게 공개 중' : '현재 비공개 상태'}</small></span><input type="checkbox" role="switch" id="pub" ${v.published ? 'checked' : ''}></label>
      </div>
      <div class="rgd__two"><a class="btn" href="#/car/${id}/edit">${ic('edit')}매물 정보 수정</a><button class="btn" type="button" id="pv">${ic('eye')}고객 화면 미리보기</button></div>
      <a class="btn btn--main btn--block rgd__end" href="#/reg">완료</a></section>`);
    fillCovers(box, [v]);
    const ms = $('#miss', box); if (ms) ms.onclick = () => showMissing(left);
    $('#rv', box).onclick = () => showReview(R);
    const sw = $('#pub', box);
    sw.onchange = async () => {
      const on = sw.checked;
      if (on && left.length) { sw.checked = false; return showMissing(left); }
      if (on && R.need.length && !await ask('확인할 것이 있어요', `${R.need.map(x => x.t).join(', ')}. 그대로 공개할까요?`, '그대로 공개')) { sw.checked = false; return showReview(R); }
      sw.disabled = true; $('.rgd__sw small', box).textContent = '저장 중…';
      try {
        await api.quick(id, { published: on, ...(on && v.status === 'preparing' ? { status: 'available' } : {}) });
        // 저장은 끝났으므로, 다시 읽기에 실패해도 저장한 상태를 그대로 보여 준다
        r = await api.loadVehicle(id).catch(() => null) || { ...r, vehicle: { ...live(v), published: on } };
        toast(on ? '홈페이지에 공개했습니다' : '비공개로 바꿨습니다');
        if (alive()) draw();
      } catch (e) {
        if (!alive()) return toast(api.errText(e), 'bad');
        draw(); // 저장 전 상태로 되돌린다
        if (e instanceof api.PublishError) showMissing(e.problems); else toast(`${on ? '공개' : '비공개'} 상태를 저장하지 못했습니다. ${api.errText(e)}`, 'bad');
      }
    };
    const pv = $('#pv', box);
    // PC 관리자의 고객 화면 미리보기를 그대로 쓴다. 로그인한 관리자가 읽은 자료만 넘기므로 비공개 차량도 주소로는 열리지 않는다
    pv.onclick = async () => {
      pv.disabled = true;
      try {
        const [U, home, media] = await Promise.all([import('../../admin/js/ui.js'), api.getHome(), api.mediaWithUrls(id, r.media)]); if (!alive()) return;
        const d = U.modal(html`<div class="pvm__top"><h2>고객 화면 미리보기</h2><button class="bar__btn" type="button" data-close aria-label="닫기">✕</button></div><div class="pvm__body"></div>`, 'pvm');
        U.previewFrame($('.pvm__body', d), d, () => ({ vehicle: live(r.vehicle), media, dealer, home }), { mode: 'phone' });
        addEventListener('hashchange', () => d.close(), { once: true });
      } catch (e) { console.error(e); toast(api.errText(e), 'bad'); } finally { pv.disabled = false; }
    };
  };
  draw();
}

/* ---------- 목록 ---------- */
const evText = v => [v.ev?.soh != null && `SOH ${v.ev.soh}%`, v.ev?.range != null && `완충 ${num(v.ev.range)}km`].filter(Boolean).join(' · ');
const FILTERS = [['live', '판매 중'], ['preparing', '준비 중'], ['contract', '계약 진행'], ['sold', '판매 완료'], ['all', '전체']];
// 장기 재고: HOME에서 넘어올 때만 쓰는 조건(#/cars/old/일수). 판매 가능 상태로 그 일수를 넘긴 차량
const oldDays = v => Math.floor((Date.now() - (toMs(v.statusAt) || toMs(v.createdAt))) / 864e5);
// HOME Inventory에서 넘어오는 조건(보유 재고 기준, home-data.js와 같은 계산): model/S · age/0|30|60|30+|none · hidden · fix · month
const HOME_F = { model: x => `Model ${x}`, age: x => ({ 0: '보유 30일 미만', 30: '보유 30~59일', 60: '보유 60일 이상', '30+': '보유 30일 이상', none: '등록일 미상' })[x], hidden: () => '홈페이지 미공개', fix: () => '정보 보완 필요', month: () => '이달 신규' };
const homePass = (v, f, x) => f === 'month' ? !!toMs(v.createdAt) && koreaDay(toMs(v.createdAt)).slice(0, 7) === koreaDay(Date.now()).slice(0, 7)
  : inStock(v) && (f === 'model' ? v.model === `Model ${x}` : f === 'age' ? (x === '30+' ? ['30', '60'].includes(ageKey(v)) : ageKey(v) === x) : f === 'hidden' ? !isListed(v) : missingInfo(v).length > 0);
const pass = (v, f, d, x) => f === 'all' || (HOME_F[f] ? homePass(v, f, x) : f === 'old' ? v.status === 'available' && oldDays(v) > d : f === 'live' ? v.status === 'available' : v.status === f);
let lastFilter = 'live';

async function list(box, { parts = [], alive } = {}) {
  from = location.hash || '#/cars';
  const vs = (await api.listVehicles()).filter(v => !v.isTest && !v.deletedAt)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  const od = +parts[2] || 60, hx = parts[2] || '', home = HOME_F[parts[1]]?.(hx), st = { f: parts[1] === 'old' || home || FILTERS.some(x => x[0] === parts[1]) ? parts[1] : lastFilter, q: '' };
  const extra = parts[1] === 'old' ? [['old', `장기 재고 ${od}일+`]] : home ? [[parts[1], home]] : [];
  const draw = () => {
    const q = st.q.toLowerCase(), show = vs.filter(v => pass(v, st.f, od, hx) && (!q || `${fullName(v)} ${v.stockNo} ${v.year || ''} ${v.extColor}`.toLowerCase().includes(q)));
    set($('#res', box), show.length ? html`<ul class="cars">${show.map(v => html`<li><a class="car" href="#/car/${v.id}">
        <span class="car__img">${coverImg(v)}<span class="car__n">${v.photoCount || 0}장</span></span>
        <span class="car__m"><b>${fullName(v)}</b><small class="muted">${carMeta(v)} · ${km(v.km)}</small>
          <span class="car__top">${chip(v.status)}${v.published ? '' : html`<span class="chip chip--off">비공개</span>`}${held(v)}</span>
          ${evText(v) ? html`<small class="ev">${evText(v)}</small>` : ''}<span class="price">${man(v.price)}</span>${pulse(v)}</span><span class="car__arrow">${ic('chev')}</span></a></li>`)}</ul>` : empty('해당하는 차량이 없습니다'));
    fillCovers(box, show);
  };
  set(box, html`${carBar()}${seg('cars')}<section class="pad">
    <input class="search" type="search" placeholder="모델, 재고번호, 색상 검색" aria-label="검색" id="q">
    <div class="filters">${[...extra, ...FILTERS].map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t} <small>${vs.filter(v => pass(v, k, od, hx)).length}</small></button>`)}</div>
    <div id="res"></div></section>`);
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st.f = b.dataset.f; if (FILTERS.some(x => x[0] === st.f)) lastFilter = st.f; box.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  $('#q', box).oninput = e => { st.q = e.target.value.trim(); draw(); };
  draw();
  // 차량별 반응은 목록을 먼저 보여 준 뒤 채운다(이용 기록은 기기에 쌓아 둔 것을 쓰고 새 기록만 받는다)
  P = await signals(vs).catch(() => null); if (P && alive?.()) draw();
}
// 차량별 한 줄: 7일 조회·지금 관심·문의·보유일. 장기 재고(60일+)는 같은 모델·연식 최근 30일 호가 중앙값과 비교(3건 이상일 때만)
let P = null;
const OLD = 60;
async function signals(vs) {
  const stock = vs.filter(v => ['available', 'contract'].includes(v.status)); if (!stock.length) return null;
  const old = stock.filter(v => v.status === 'available' && v.price > 0 && oldDays(v) >= OLD);
  const [ev, leads, mk] = await Promise.all([allEvents().catch(() => null), listLeads().catch(() => null), old.length ? listCol('marketListings').catch(() => []) : []]);
  const A = ev && aggregate(ev), cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), out = new Map();
  for (const v of stock) {
    const a = A?.get(v.id), asks = old.includes(v) ? mk.filter(x => x.kind === 'ask' && x.price > 0 && (x.date || '') >= cut && String(x.model || '').includes(v.model) && +x.year === +v.year).map(x => +x.price) : [];
    out.set(v.id, { view: A ? a?.view7 || 0 : null, wish: A ? a?.now || 0 : null, ask: leads ? leads.filter(l => l.vehicleId === v.id && !l.isTest).length : null, mkt: asks.length >= 3 ? v.price - median(asks) : null });
  }
  return out;
}
const dash = n => n == null ? '—' : num(n);
function pulse(v) {
  const x = P?.get(v.id); if (!x) return '';
  const m = x.mkt;
  return html`<small class="pulse">7일 조회 <b>${dash(x.view)}</b> · 관심 <b>${dash(x.wish)}</b> · 문의 <b>${dash(x.ask)}</b>${m != null ? html` · <span class="${m > 0 ? 'pulse__old' : ''}">시세 ${m > 0 ? '+' : m < 0 ? '−' : '±'}${num(Math.abs(m))}만</span>` : ''}</small>`;
}
// 보유일은 상태 칩 옆에(판매 중·계약 진행만, 60일 이상은 강조)
const held = v => { if (!['available', 'contract'].includes(v.status) || !toMs(v.statusAt) && !toMs(v.createdAt)) return ''; const d = Math.floor((Date.now() - (toMs(v.createdAt) || toMs(v.statusAt))) / 864e5); return html`<small class="held ${v.status === 'available' && d >= OLD ? 'pulse__old' : ''}">보유 ${d}일</small>`; };

/* ---------- 빠른 수정 ---------- */
const publicUrl = id => new URL(`../car/?id=${encodeURIComponent(id)}`, location.href).href;
// 고객에게 차량 링크 보내기(차량 화면·HOME 차량 추천이 함께 쓴다)
// 보낼 곳(카카오톡·문자·유튜브 등)을 고르면 출처 표시가 붙은 링크로 보낸다(v4.36 biz/js/sharelink.js)
export async function shareCar(v) {
  const text = `${fullName(v)} ${man(v.price)}${v.ev?.soh != null ? ` · 배터리 SOH ${v.ev.soh}%` : ''}`;
  (await import('./sharelink.js')).shareLink({ path: `car/?id=${encodeURIComponent(v.id)}`, title: fullName(v), text });
}

async function detail(box, { alive }, id) {
  setCarHome('car');
  let r = await api.loadVehicle(id); if (!alive()) return;
  if (!r) return set(box, html`${bar('매물', { back: from })}<section class="pad">${empty('삭제된 차량입니다')}</section>`);
  let dealer = null, LL = []; try { [dealer, LL] = await Promise.all([api.dealerWithUrl(), listLeads().catch(() => [])]); } catch {} if (!alive()) return;
  // 희망 매물 자동 매칭: 이 차 조건에 맞는 희망 매물 고객(문자 한 번이면 안내 끝)
  const waits = () => MT.leadsFor(r.vehicle, LL).map(l => ({ l, v: r.vehicle }));
  MT.bind(box, waits, () => alive() && draw());
  const draw = () => {
    const v = r.vehicle, e = v.ev || {}, todo = v.status === 'sold' ? [] : publishProblems(v, dealer, null, r.priv).filter(p => p.key !== 'pub' && p.key !== 'status');
    set(box, html`${bar(fullName(v), { back: from, right: html`<a class="bar__btn bar__txt" href="#/car/${id}/edit">${ic('edit')} 수정</a>` })}
      <a class="hero" href="#/car/${id}/photos">${coverImg(v)}<span class="hero__cta">${ic('shoot')} 사진 ${v.photoCount || 0}장 · 촬영·정리</span></a>
      <section class="pad">
        <p class="sub">${chip(v.status)} <span class="muted">${v.stockNo} · ${v.year || '연식 미입력'} · ${v.trim || '등급 미입력'}</span></p>
        ${(W => W.length ? html`<div class="card mtc"><h2 class="h h--in">이 차를 기다리는 고객 <b>${W.length}명</b><small class="muted">희망 매물 조건과 맞아요</small></h2>${MT.rows(W, 'car')}</div>` : '')(waits())}
        <a class="card fill" href="#/car/${id}/edit"><span><b>정보 채우기</b><small class="muted">차량·가격·배터리·이력·법정 게재·소개를 화면별로</small>
          <small class="${todo.length ? 'bad' : 'ok'}">${todo.length ? `공개까지 ${todo.length}개 남음: ${todo.map(p => p.label).join(', ')}` : '공개 필수 정보 완료'}</small></span>${ic('chev')}</a>
        <a class="card fill" href="#/car/${id}/check"><span><b>점검·증빙자료</b><small class="muted">대표 직접 점검 · 성능점검기록부 등 공식 자료 올리기</small></span>${ic('chev')}</a>
        <form class="card form" id="qf">
          <fieldset class="f"><legend>판매 상태</legend><div class="segs">${STATUS_ORDER.map(s => html`<label><input type="radio" name="status" value="${s}" ${v.status === s ? 'checked' : ''}><span>${STATUS[s]}</span></label>`)}</div></fieldset>
          <label class="sw"><input type="checkbox" name="published" ${v.published ? 'checked' : ''} ${v.status === 'preparing' ? 'disabled' : ''}><span><b>홈페이지 공개</b><small class="muted">${v.status === 'preparing' ? '판매 준비 중에는 공개할 수 없습니다' : '끄면 고객 화면에서 바로 내려갑니다'}</small></span></label>
          <div class="grid2"><label class="f"><span>판매 가격(만원)</span><input name="price" type="number" inputmode="numeric" min="0" step="10" value="${v.price ?? ''}"></label>
            <label class="f"><span>주행거리(km)</span><input name="km" type="number" inputmode="numeric" min="0" value="${v.km ?? ''}"></label></div>
          <label class="f"><span>계약금(만원) <small class="muted">비우면 기본값</small></span><input name="deposit" type="number" inputmode="numeric" min="1" max="1000" step="1" value="${v.deposit ?? ''}" placeholder="기본값"></label>
          <label class="f" id="why" hidden><span>가격 변경 이유(관리자만 봄)</span><input name="reason" placeholder="예: 시세 하락 반영"></label>
          <button class="btn btn--main btn--block" type="submit">저장</button>
        </form>
        <div class="card"><h2 class="h h--in">배터리</h2><dl class="dl"><dt>SOH</dt><dd>${e.soh != null ? `${e.soh}%` : '미확인'}</dd><dt>완충 주행거리</dt><dd>${e.range != null ? `${num(e.range)}km` : '미확인'}</dd></dl></div>
        <form class="card form" id="mf"><label class="f"><span>내부 메모(고객에게 보이지 않음)</span><textarea name="memo" rows="3" maxlength="2000" placeholder="예: 앞범퍼 도색 예정, 키 2개">${r.priv.memo || ''}</textarea></label><button class="btn btn--block" type="submit">메모 저장</button></form>
        <div class="acts acts--wrap">
          ${v.published ? html`<button class="btn" type="button" id="share">${ic('share')} 고객에게 링크 보내기</button><a class="btn" href="${publicUrl(id)}" target="_blank" rel="noopener">고객 화면 보기</a>` : ''}
          ${v.status !== 'sold' ? html`<a class="btn" href="#/ops/promo/${id}">${ic('spark')} 홍보 만들기</a>` : ''}
          <a class="btn" href="../admin/#/vehicles/${id}">PC 관리자에서 열기</a>
        </div>
      </section>`);
    fillCovers(box, [v]);
    const f = $('#qf', box);
    f.price.oninput = () => { $('#why', box).hidden = +f.price.value === v.price || !f.price.value; };
    f.addEventListener('change', e => { if (e.target.name === 'status') { const p = e.target.value === 'preparing'; f.published.disabled = p; if (p) f.published.checked = false; } });
    f.onsubmit = ev => {
      ev.preventDefault();
      const patch = { status: f.status.value, published: f.published.checked, price: f.price.value === '' ? null : Math.round(+f.price.value), km: f.km.value === '' ? null : Math.round(+f.km.value), deposit: f.deposit.value === '' ? null : Math.round(+f.deposit.value) };
      if (patch.deposit != null && (patch.deposit < 1 || patch.deposit > 1000)) return toast('계약금은 1~1,000만원 사이로 입력해 주세요', 'bad');
      if (patch.status === 'sold' && v.status !== 'sold') patch.published = v.published;
      busy($('[type=submit]', f), '저장 중…', async () => {
        if (patch.status === 'sold' && v.status !== 'sold' && !await ask('판매 완료로 바꿀까요?', '추천 차량에서 빠지고 고객 화면에는 판매 완료로 보입니다.', '판매 완료')) return;
        const nowSold = patch.status === 'sold' && v.status !== 'sold';
        try {
          await api.quick(id, patch, undefined, f.reason.value.trim()); toast('저장했습니다'); r = await api.loadVehicle(id); if (alive()) draw();
          // 판매 완료 직후: 구매 고객을 MEMBERS로 초대(문자 한 번)
          if (nowSold && await ask('구매 고객을 회원으로 초대할까요?', '문자로 링크를 보내면 고객이 휴대전화 인증만으로 MY TESLA를 씁니다.', '초대 문자')) location.hash = `#/members/invite/${id}`;
        }
        catch (err) {
          if (err instanceof api.PublishError) toast(`공개하려면 먼저 채워야 합니다: ${err.problems.map(p => p.label).join(', ')} (정보 채우기)`, 'bad');
          else toast(api.errText(err), 'bad');
        }
      });
    };
    $('#mf', box).onsubmit = ev => {
      ev.preventDefault(); const memo = ev.target.memo.value.trim();
      busy($('[type=submit]', ev.target), '저장 중…', async () => {
        try { const F = await fs(); await F.setDoc(F.doc(F.db, 'vehicles', id, 'private', 'data'), { ...newPrivate(), ...r.priv, memo }); r.priv.memo = memo; toast('메모를 저장했습니다'); }
        catch (err) { toast(api.errText(err), 'bad'); }
      });
    };
    const sh = $('#share', box);
    if (sh) sh.onclick = async () => {
      await shareCar(v);
    };
  };
  draw();
}

/* ---------- 매물 등록·정보 편집 ---------- */
// 공개에 필요한 정보를 휴대폰에서 모두 채운다. 영역(기본·배터리·테슬라·이력·법정 게재·소개)별로 한 화면씩.
// 이력 화면에는 '미확인' 버튼을 두지 않는다(확인한 값만 누른다. 안 누르면 저장값은 unknown 그대로)
// 고르는 항목은 버튼, 숫자는 숫자 자판. 새 차량은 판매 준비 중·비공개로 만들고 바로 사진을 찍는다
const YEARS = (() => { const y = new Date().getFullYear(); return Array.from({ length: y - 2016 }, (_, i) => y - i); })();
const pick = (name, list, cur, cls = '') => html`<div class="segs ${cls}">${list.map(([val, label, sw]) => html`<label><input type="radio" name="${name}" value="${val}" ${String(cur ?? '') === String(val) ? 'checked' : ''}><span>${sw ? html`<i class="sw8" style="background:${sw}"></i>` : ''}${label}</span></label>`)}</div>`;
const ent = o => Object.entries(o);
const PAGES = ['car', 'bat', 'hist', 'legal', 'intro'].map((k, i) => [k, REG[i]]);
const PAGE_OF = { model: 'car', trim: 'car', year: 'car', km: 'bat', price: 'bat', plate: 'legal', 'legal.showPlate': 'legal', 'legal.lien': 'legal', 'legal.presentationNo': 'legal', 'legal.inspectionNo': 'legal', 'legal.saleType': 'legal' };
const req = html`<i class="req">필수</i>`;
const SNAP = { soft: '차량 소프트웨어 화면으로 자동생성', charge: '차량 충전화면으로 자동생성', car: '차량 번호판 사진으로 자동생성', paper: '등록증·점검기록부로 자동생성' }, LAST = 'biz.regLast';
const DRIVES = ['후륜(RWD)', '사륜(AWD)'], FX = ['flood', 'total', 'usage'];
const row = (name, label, list, cur) => html`<div class="hrow"><b>${label}</b>${pick(name, list, cur, `segs--${list.length} segs--sm`)}</div>`;
// 새 차량: 지난번에 고른 법정 게재 값(매매 유형·압류·번호 표시)을 기본으로
const lastLegal = F => { try { const d = JSON.parse(localStorage.getItem(LAST) || 'null'); if (d) { F.legal.saleType ||= d.saleType || ''; if (d.lien && d.lien !== 'yes') F.legal.lien = d.lien; if (typeof d.showPlate === 'boolean') F.legal.showPlate = d.showPlate; } } catch {} return F; };
// 차량 등록 첫 화면 = 사진. 사진을 고르면 준비 중 차량을 만들고 사진 화면으로 넘긴다. 사진 없이 정보부터 넣어도 된다
// AI 설정 확인은 화면을 먼저 그린 뒤 결과가 오면 안내만 덧붙인다(설정 읽기를 기다리느라 첫 화면이 늦지 않게)
const aiReady = () => import('../../admin/js/ai-service.js').then(async m => m.ready(await m.settings())).catch(() => false);
async function newStart(box, { alive }) {
  setCarHome('reg');
  const aiP = aiReady();
  // 겹친 사진 카드: 사용자가 올린 테슬라 라인업 사진(검은 배경)을 그대로 쓴다
  const art = html`<span class="stu__art" aria-hidden="true">${['s', '3', 'y'].map(m => html`<img src="../assets/lineup/model-${m}.webp?v=2" alt="" width="480" height="360" decoding="async">`)}<i>+</i></span>`;
  const inputs = html`<label class="stu__chip">${raw('<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="10" r="1.6" fill="currentColor"/><path d="M5 17l4.5-4.5 3 3 2.5-2.5 4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>')}앨범에서 선택<input type="file" accept="image/*" multiple hidden></label><label class="stu__chip">${ic('shoot')}직접 촬영<input type="file" accept="image/*" capture="environment" hidden></label>`;
  set(box, html`${bar('차량 등록', { back: from, right: stepN(1) })}${regSteps(null)}
    <section class="pad stu">
      <h2 class="stu__h">차량 사진${stepTag(1)}</h2><p class="stu__p">사진으로 차량 등록을 시작하세요.</p>
      <button class="stu__card" type="button" id="stuAdd">${art}<b>차량 사진 추가</b><span>여러 장을 한 번에 선택할 수 있어요</span></button>
      <div class="stu__guide"><b>이렇게 찍어 두세요</b>${[['외관', ['45도', '정면', '옆면', '후면']], ['실내', ['운전석', '앞좌석', '뒷좌석', '트렁크']]].map(([t, l]) => html`<p><em>${t}</em>${l.map(x => html`<i>${x}</i>`)}</p>`)}</div>
      </section>`);
  const start = async list => {
    const files = [...list].filter(f => f.type.startsWith('image/')); if (!files.length) return;
    set($('.stu', box), html`<div class="empty"><span class="spin" aria-hidden="true"></span><p>차량을 만드는 중…</p></div>`);
    try {
      const vid = uid(), sh = await import('./shoot.js');
      await api.saveVehicle({ id: vid, isNew: true, data: { ...lastLegal(newVehicle()), status: 'preparing', published: false }, priv: { ...newPrivate() }, media: [], look: null, removed: [], baseRev: 0 });
      sh.stash(vid, files); location.hash = `#/car/${vid}/photos`;
    } catch (err) { toast(api.errText(err), 'bad'); newStart(box, { alive }); }
  };
  aiP.then(ok => { const k = $('#stuAdd', box); if (ok && alive() && k && !$('.stu__ai', box)) $('.stu__guide', box).insertAdjacentHTML('afterend', String(html`<div class="stu__ai"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9zM18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z"/></svg><p><b>AI 차량 정보 인식</b>아래 사진도 함께 올리면 다음 단계 정보를 자동으로 채웁니다.<span>${['소프트웨어', '충전 화면', '번호판'].map(x => html`<i>${x}</i>`)}</span></p></div>`)); });
  // 큰 카드: 앨범·촬영 가운데 고르는 창(카메라가 바로 열리지 않는다)
  $('#stuAdd', box).onclick = () => { const d = sheet(html`<h2>차량 사진 추가</h2><div class="stu__chips stu__chips--sheet">${inputs}</div>`); d.addEventListener('change', e => { if (e.target.type !== 'file') return; const f = [...e.target.files]; d.close(); start(f); }); };
}
async function editor(box, { alive, parts }, id) {
  let F = newVehicle(), P = newPrivate(), r = null, aiOk = false, dealer = null, cur = Math.max(0, Math.min(PAGES.length - 1, +parts[id ? 3 : 2] || 0)), dirty = false;
  // 차량·AI 설정·딜러 정보를 한꺼번에 요청한다(차례로 기다리지 않게)
  const aiP = aiReady(), dealerP = api.dealerWithUrl().catch(() => null);
  if (id) { r = await api.loadVehicle(id); if (!r) return alive() && set(box, html`${bar('정보 채우기', { back: from })}<section class="pad">${empty('삭제된 차량입니다')}</section>`); F = structuredClone(r.vehicle); P = { ...newPrivate(), ...r.priv }; }
  let aiFacts = null;
  [aiOk, dealer] = await Promise.all([aiP, dealerP]);
  if (aiOk) try { aiFacts = (await import('../../admin/js/ai.js')).facts; } catch {}
  if (!alive()) return;
  const back = id ? carHome(id) : from, last = PAGES.length - 1;
  const leftNow = () => publishProblems({ ...F, status: 'available' }, dealer, null, P).filter(p => PAGE_OF[p.key]);
  // 사진으로 채우기는 선택 기능: 읽을 수 있는 화면마다 버튼만 두고, 누르면 찍기·올리기를 고른다
  const snapBtn = (k, t) => aiOk ? html`<button class="btn btn--block btn--ai" type="button" data-snap="${k}"><svg class="ai__ic" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9zM18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z"/></svg><i class="ai__tag">AI</i>${t || SNAP[k]}<em class="ai__n" hidden></em></button>` : '';
  if (!id) lastLegal(F);
  // 대표의 생각: 차량 정보와 따로 비공개 문서에 둔다. 쓰는 도중 값은 기기에 자동 저장했다가 다시 열면 되살린다
  const CKEY = `biz.ceo.${id || 'new'}`, CE = { I: { ...newInsight(), ...(P.ceoInsight || {}) }, C: P.ceoCopy || null };
  try { const d = JSON.parse(localStorage.getItem(CKEY) || 'null'); if (d?.I) Object.assign(CE, { I: { ...newInsight(), ...d.I }, C: d.C || CE.C, skip3: !!d.skip3, skip4: !!d.skip4 }); } catch {}
  const keep = () => { try { localStorage.setItem(CKEY, JSON.stringify({ I: CE.I, C: CE.C, skip3: CE.skip3, skip4: CE.skip4 })); } catch {} };
  const forget = () => { try { localStorage.setItem(CKEY, 'null'); } catch {} };
  loadCheck(F, P, id);
  // 자동 읽기: 올린 사진(디스플레이·배터리 화면·번호판 외관)을 고르지 않아도 읽어 두고, 버튼에 읽은 개수를 보여 준다. 넣기 확인은 그대로
  const AUTO = {}; let snapM = null, readNow = () => {}, introTried = false;
  // 증빙자료에서 읽어 둔 서류(v4.39): 기록부·등록 자료 결과를 '등록증·기록부' 버튼의 읽은 값으로 쓴다
  const paperAuto = () => { const a = P.aiRead || {}; AUTO.paper = [...(a.insp?.items || []), ...(a.reg?.items || [])]; };
  paperAuto();
  const autoMark = () => { if (snapM) $$('[data-snap]', box).forEach(b => { const n = snapM.freshCount(AUTO[b.dataset.snap], F, P), e = $('em', b); if (e) { e.hidden = !n; e.textContent = n; e.title = `AI가 ${n}개 읽음`; } }); const g = $('#optGo span', box), n = snapM ? snapM.freshCount((AUTO.soft || []).filter(x => x.field === 'mcu' || x.field === 'opts'), F, P) : 0; if (g && n) g.textContent = `AI가 ${n}개 읽음`;
    const ab = $('#aiRead', box); if (!ab || !snapM) return;
    const per = ['soft', 'charge', 'car'].map(k => [k, snapM.freshCount(AUTO[k], F, P)]), tot = per.reduce((a, x) => a + x[1], 0), go = per.find(x => x[1]);
    ab.hidden = !(autoWait || tot || autoNone);
    set(ab, autoWait && !tot ? html`<span class="spin spin--sm" aria-hidden="true"></span><p>AI가 올린 사진을 읽는 중</p>`
      : tot ? html`<p>AI가 올린 사진에서 <b>${tot}개</b>를 읽었어요</p><button type="button" data-aigo="${go[0]}">확인하고 넣기</button>`
      : html`<p>읽을 화면 사진이 없어요. 소프트웨어·충전 화면을 찍어 올리면 모델·주행거리까지 채워져요</p>`);
    $('[data-aigo]', ab)?.addEventListener('click', e => $(`.btn--ai[data-snap="${e.currentTarget.dataset.aigo}"]`, box)?.click());
  };
  // 읽는 중·읽은 결과를 차량 단계 맨 위 한 줄로 알린다(넣기 확인은 그대로)
  let autoWait = 0, autoNone = false;
  if (aiOk && id && r.media?.length) import('./snap.js').then(m => { snapM = m; const ks = ['soft', 'charge', 'car']; autoNone = !m.hasCands('soft', { media: r.media }) && !m.hasCands('charge', { media: r.media }); for (const k of ks) { if (!m.hasCands(k, { media: r.media })) continue; autoWait++; m.autoRead(k, { vid: id, media: r.media }, P.aiRead?.[k]).then(x => { if (!x) return; if (P.aiRead?.[k]?.ids !== x.ids) { P.aiRead = { ...(P.aiRead || {}), [k]: { items: x.items, ids: x.ids, at: Date.now() } }; dirty = true; } const items = x.items; if (!items?.length) return; AUTO[k] = items; if (!alive()) return; readNow(); const got = m.autoApply(items, F, P); if (got.length) { dirty = true; draw(); toast(`AI가 사진에서 ${got.length}칸을 채웠어요. 저장하면 반영돼요`); } }).catch(e => console.warn('자동 읽기 실패', k, e)).finally(() => { autoWait--; if (alive()) autoMark(); }); } if (alive()) autoMark(); }).catch(() => {});
  // v4.39 전에 증빙자료에 올린 기록부 사진은 이 화면을 열 때 한 번 읽는다(결과는 저장 때 함께 남는다)
  if (aiOk && id && !P.aiRead?.insp) import('../../admin/js/suite.js').then(S => S.listDocs(id)).then(async ds => {
    const d = ds.find(x => x.kind === '성능점검기록부' && !x.pdf); if (!d) return;
    const m = await import('./snap.js'), items = await m.readDoc(id, await m.docBlob(d), 'insp');
    P.aiRead = { ...(P.aiRead || {}), insp: { items, at: Date.now(), doc: d.id } }; dirty = true; paperAuto(); if (!alive()) return;
    readNow(); const got = m.autoApply(items, F, P); if (got.length) { draw(); toast(`AI가 기록부에서 ${got.length}칸을 채웠어요. 저장하면 반영돼요`); } else autoMark();
  }).catch(e => console.warn('기록부 읽기 실패', e));
  let iv = F.intro || F.dealerNote ? 'copy' : 'think', fxOpen = false;
  const draw = () => {
    if (F.model && !F.trim && TESLA[F.model]?.length === 1) F.trim = TESLA[F.model][0];
    const trims = TESLA[F.model] || [], col = EXT_COLORS.find(c => c.code === F.extColorCode), other = F.extColorCode === OTHER_COLOR || (F.extColor && !col);
    const years = F.year && !YEARS.includes(F.year) ? [...YEARS, F.year] : YEARS;
    const ints = colorsFor(INT_COLORS, F).filter(x => x.code !== 'beige' || F.intColorCode === 'beige');
    const e = F.ev, t = F.tesla, c = F.condition, l = F.legal, left = leftNow();
    set(box, html`${bar(id ? '정보 채우기' : '차량 등록', { back, right: stepN(cur + 2) })}
      ${regCap(cur + 1, i => !i ? { href: id ? `#/car/${id}/photos` : '#/new', attr: 'id="toPh"' } : { href: '#', attr: `data-go="${i - 1}"`, badge: left.filter(p => PAGE_OF[p.key] === PAGES[i - 1][0]).length })}
      <form id="ef" class="pager" autocomplete="off">
      <section class="page" data-p="car"><h2 class="pgh">차량${stepTag(2)}</h2>
        ${aiOk && id ? html`<div class="airead" id="aiRead" role="status" hidden></div>` : ''}
        ${snapBtn('soft')}
        <fieldset class="f"><legend>모델 ${req}</legend><div class="segs segs--4 mpick">${['Model S', 'Model 3', 'Model X', 'Model Y'].map(m => html`<label><input type="radio" name="model" value="${m}" ${F.model === m ? 'checked' : ''}><span><img src="../assets/lineup/model-${m.slice(6).toLowerCase()}.webp?v=2" alt="" width="480" height="360" decoding="async"><b>${m.toUpperCase()}</b></span></label>`)}</div></fieldset>
        <fieldset class="f"><legend>세부 등급 ${req}</legend>${F.model ? pick('trim', [...trims, ...(F.trim && !trims.includes(F.trim) ? [F.trim] : [])].map(x => [x, x]), F.trim) : html`<p class="muted small">모델을 먼저 고르세요</p>`}</fieldset>
        <fieldset class="f"><legend>연식 ${req}</legend><div class="segs segs--row">${years.map(y => html`<label><input type="radio" name="year" value="${y}" ${F.year === y ? 'checked' : ''}><span>${y}</span></label>`)}</div></fieldset>
        ${row('drive', '구동', DRIVES.map(x => [x, x.slice(0, 2)]), F.drive)}
        ${row('intColor', '실내', ints.map(x => [x.code, x.name.replace(' & ', '·')]), F.intColorCode)}
      </section>
      <section class="page" data-p="bat"><h2 class="pgh">가격·배터리${stepTag(3)}</h2>
        ${snapBtn('charge')}
        <div class="grid2"><label class="f"><span>주행거리 ${req}</span><span class="unit"><input name="km" type="number" inputmode="numeric" min="0" value="${F.km ?? ''}" placeholder="42000"><i>km</i></span></label>
          <label class="f"><span>판매가 ${req}</span><span class="unit"><input name="price" type="number" inputmode="numeric" min="0" step="10" value="${F.price ?? ''}" placeholder="3990"><i>만원</i></span></label></div>
        <label class="f"><span>이 가격인 이유 <small class="muted">시세보다 비쌀 때 고객 화면 맨 위에 보여요</small></span><input name="priceWhy" maxlength="60" value="${F.priceWhy || ''}" placeholder="예: 타이어 4개 신품 교체, 정비 이력 전부 보유"></label>
        <fieldset class="f"><legend>외장 색상</legend>${pick('color', [...EXT_COLORS.map(x => [x.code, x.name, x.hex.length > 1 ? `linear-gradient(90deg,${x.hex[0]} 50%,${x.hex[1]} 50%)` : x.hex[0]]), [OTHER_COLOR, '기타']], other ? OTHER_COLOR : F.extColorCode, 'segs--4 segs--sm')}
          ${other ? html`<input name="extColor" value="${F.extColor}" placeholder="색상 이름" class="mt8">` : ''}</fieldset>
        <div class="bat"><p class="bat__h">배터리 <small>고객이 가장 먼저 묻는 정보 · 확인한 값만</small></p>
          <div class="grid2"><label class="f"><span>SOH</span><span class="unit"><input name="soh" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${e.soh ?? ''}" placeholder="미확인"><i>%</i></span></label>
            <label class="f"><span>완충 주행거리</span><span class="unit"><input name="range" type="number" inputmode="numeric" min="0" max="1000" value="${e.range ?? ''}" placeholder="미확인"><i>km</i></span></label></div>
          <label class="f"><span>SOH 측정일</span><input name="sohDate" type="date" value="${e.sohDate || ''}"></label></div>
      </section>
      <section class="page" data-p="hist"><h2 class="pgh">이력${stepTag(4)}</h2>
        <fieldset class="f"><legend>AP</legend>${pick('ap', [['basic', '기본'], ['eap', 'EAP'], ['fsd', 'FSD']], t.ap, 'segs--3 segs--lg')}</fieldset>
        <fieldset class="f"><legend>하드웨어</legend>${pick('hw', ent(HW).filter(([k]) => k !== 'unknown' && (k !== 'other' || t.hw === 'other')), t.hw, `segs--${t.hw === 'other' ? 4 : 3} segs--lg`)}</fieldset>
        <button class="optgo" type="button" id="optGo"><b>주요 옵션</b><span>${countYes(P) ? `${countYes(P)}개 확인` : '스마트 옵션 등록'}</span><i aria-hidden="true">›</i></button>
        <p class="pg__h">차량 이력 <small>사고 '있음'이면 세부 항목이 나옵니다</small></p>
        ${ent(HISTORY).filter(([k]) => k === 'accident' || c.accident.v === 'yes').map(([k, n]) => html`${row(`h_${k}`, n.replace(' 이력', '').replace('주요 골격 사고', '골격'), ent(HV).filter(([v]) => v !== 'unknown').map(([v, m]) => [v, m.replace(' 확인', '')]), c[k].v)}${c[k].v === 'yes' ? html`<input name="hn_${k}" value="${c[k].note}" placeholder="${n} 내용" class="mt8">` : ''}`)}
        ${c.accident.v === 'yes' ? '' : html`${fxOpen || FX.some(k => c[k].v === 'yes') ? FX.map(k => row(`h_${k}`, HISTORY[k].replace(' 이력', ''), [['none', '없음'], ['yes', '있음']], c[k].v)) : row('h_fx', '특수 이력', [['none', '없음'], ['yes', '있음']], FX.every(k => c[k].v === 'none') ? 'none' : '')}${row('h_insurance', '보험처리', [['none', '없음'], ['yes', '있음']], c.insurance.v)}`}
        <p class="pg__h">소유 이력</p><div class="grid2"><label class="f"><span>이전 소유자 수</span><input name="owners" inputmode="numeric" value="${l.owners ?? ''}" placeholder="1"></label>
          <label class="f"><span>등록 지역</span><input name="region" value="${l.region || ''}" placeholder="경기 부천"></label></div>
        <label class="f"><span>최초 등록일 <small class="muted">운행 기간으로 보여요</small></span><input name="firstReg" type="date" value="${F.firstReg || ''}"></label>
        <button class="optgo" type="button" id="moreGo"><b>추가 정보</b><span>${moreN(F) ? `${moreN(F)}개 입력` : '보증·보험이력·별도 비용'}</span><i aria-hidden="true">›</i></button>
      </section>
      <section class="page" data-p="legal"><h2 class="pgh">법정 게재${stepTag(5)}</h2>
        ${aiOk ? html`<div class="snap2">${snapBtn('paper', '등록증·기록부')}${snapBtn('car', '번호판 사진')}</div>` : ''}
        <label class="f"><span>차량번호 ${req}</span><input name="plate" value="${P.plate}" placeholder="12가 3456"></label>
        <label class="sw sw--sm"><input type="checkbox" name="showPlate" ${l.showPlate ? 'checked' : ''}><span><b>차량번호 고객 화면 표시 ${req}</b><small class="muted">판매 완료 시 자동으로 숨김</small></span></label>
        ${row('lien', html`압류·저당 ${req}`, ent(LIEN), l.lien)}${l.lien === 'yes' ? html`<input name="lienNote" value="${l.lienNote}" placeholder="압류·저당 내용" class="mt8">` : ''}
        <div class="grid2"><label class="f"><span>제시신고번호 ${req}</span><input name="presentationNo" value="${l.presentationNo}"></label>
          <label class="f"><span>점검기록부 번호 ${req}</span><input name="inspectionNo" value="${l.inspectionNo}" placeholder="${l.inspectionUrl ? '링크 등록됨' : ''}"></label></div>
        <fieldset class="f"><legend>매매 유형 ${req}</legend>${pick('saleType', ent(SALETYPE).filter(([k]) => k).map(([k, n]) => [k, n.replace('(자사 소유)', '')]), l.saleType)}</fieldset>
      </section>
      <section class="page page--intro" data-p="intro"><h2 class="pgh">소개${stepTag(6)}</h2>
        ${aiOk ? html`<div class="ivt"><button type="button" data-iv="think" aria-pressed="${iv === 'think'}">대표의 생각</button><button type="button" data-iv="copy" aria-pressed="${iv === 'copy'}">소개글</button></div>` : ''}
        <div class="iv" id="ivThink" ${aiOk && iv === 'think' ? '' : 'hidden'}></div>
        <div class="iv" id="ivCopy" ${aiOk && iv === 'think' ? 'hidden' : ''}>
        <div class="introhd"><b>차량 소개</b><small class="muted">고객이 상세 화면에서 읽는 글</small>${aiOk ? html`<button class="btn aibtn" type="button" id="aiIntro">${ic('spark')} 사실만으로 쓰기</button>` : ''}</div>
        <div id="aiNeed"></div>
        <textarea class="introtx" name="intro" maxlength="2000" aria-label="차량 소개" placeholder="예: 1인 신조, 실내 흡연 없음">${F.intro}</textarea>
        <label class="f"><span>대표 한마디 <small class="muted">첫 줄은 목록에도 보임</small></span><textarea name="dealerNote" rows="4" maxlength="1000">${F.dealerNote}</textarea></label>
        <div id="left">${left.length ? html`<p class="note note--bad small">공개까지 남은 항목: ${left.map(p => p.label).join(', ')}</p>` : html`<p class="note small">필수 정보를 모두 채웠습니다. 사진을 확인한 뒤 공개할 수 있습니다.</p>`}</div>
        </div>
      </section>
      </form>
      <div class="savebar savebar--pg"><button class="btn btn--icon" type="button" id="prev" aria-label="이전 화면" ${cur ? '' : 'disabled'}>${ic('back')}</button>
        <span id="pgi">${cur + 2} / ${PAGES.length + 1}</span>
        ${id ? html`<button class="btn" type="button" id="save" ${cur < last ? '' : 'hidden'}>저장</button>` : ''}
        <button class="btn btn--main" type="button" id="next">${cur < last ? '다음' : id ? '저장' : '만들고 사진 찍기'}</button></div>`);
    const f = $('#ef', box), pg = () => f.clientWidth || 1;
    f.scrollLeft = cur * pg();
    const val = n => f.elements[n]?.value ?? '', on = n => f.querySelector(`[name="${n}"]:checked`)?.value, numOr = (x, rd = Math.round) => x === '' ? null : rd(+x);
    const read = () => {
      F.model = on('model') || ''; F.trim = on('trim') || ''; F.year = on('year') ? +on('year') : F.year;
      F.km = numOr(val('km')); F.price = numOr(val('price')); F.priceWhy = val('priceWhy').trim().slice(0, 60);
      const cc = on('color') || ''; F.extColorCode = cc; F.extColor = cc === OTHER_COLOR ? val('extColor').trim() : (EXT_COLORS.find(x => x.code === cc)?.name || F.extColor);
      Object.assign(F.ev, { soh: numOr(val('soh'), x => Math.round(x * 10) / 10), range: numOr(val('range')), sohDate: val('sohDate') });
      if (F.ev.soh != null && !F.ev.sohDate) f.sohDate.value = F.ev.sohDate = dayKey(Date.now());
      Object.assign(F.tesla, { ap: on('ap') || 'unknown', hw: on('hw') || 'unknown' });
      // 대표가 EAP·FSD를 고르면 그 차에 적용된 것으로 본다(고객 화면 주요 옵션·시세 화면에 나오게)
      if (['eap', 'fsd'].includes(F.tesla.ap) && F.tesla.applied === 'unknown') F.tesla.applied = 'yes';
      F.drive = on('drive') ?? F.drive; const ic0 = on('intColor'); if (ic0) { F.intColorCode = ic0; F.intColor = INT_COLORS.find(x => x.code === ic0)?.name || F.intColor; }
      F.firstReg = val('firstReg');
      // 화면에 없는 항목은 그대로 둔다(사고 없음이면 세부 항목은 묻지 않음)
      for (const k in HISTORY) { const x = on(`h_${k}`); if (x || f.elements[`h_${k}`]) F.condition[k].v = x || 'unknown'; if (f.elements[`hn_${k}`]) F.condition[k].note = val(`hn_${k}`).trim(); }
      if (f.elements.h_fx) { const x = on('h_fx'); if (x === 'yes') fxOpen = true; else if (x) FX.forEach(k => { F.condition[k].v = x; }); }
      if (F.condition.accident.v === 'none') F.condition.frame.v = 'none';
      P.plate = val('plate').trim();
      Object.assign(F.legal, { showPlate: f.showPlate.checked, lien: on('lien') || 'unknown', presentationNo: val('presentationNo').trim(), inspectionNo: val('inspectionNo').trim(), saleType: on('saleType') || '', owners: /^\d+$/.test(val('owners').trim()) ? +val('owners').trim() : null, region: val('region').trim() });
      if (f.elements.lienNote) F.legal.lienNote = val('lienNote').trim();
      F.intro = val('intro').trim(); F.dealerNote = val('dealerNote').trim();
    };
    readNow = read;

    // 화면 이동: 넘기기(스와이프)·위 탭·이전/다음. 화면 안에서는 위치를 찾으며 스크롤하지 않는다
    const mark = () => { stepSeen(cur + 1); $$('[data-go]', box).forEach((a, i) => a.setAttribute('aria-current', i === cur)); $('#pgi', box).textContent = $('#barN', box).textContent = `${cur + 2} / ${PAGES.length + 1}`; $('#toPh', box).setAttribute('aria-current', false); $('#prev', box).disabled = !cur; $('#next', box).textContent = cur < last ? '다음' : id ? '저장' : '만들고 사진 찍기'; const sv0 = $('#save', box); if (sv0) sv0.hidden = cur >= last; $('[data-go][aria-current=true]', box)?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); };
    const go = i => { cur = Math.max(0, Math.min(last, i)); document.activeElement?.blur?.(); f.scrollTo({ left: cur * pg(), behavior: 'smooth' }); mark(); autoIntro(); };
    let st; f.addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { const i = Math.round(f.scrollLeft / pg()); if (i !== cur) { cur = i; mark(); autoIntro(); } }, 80); }, { passive: true });
    $$('[data-go]', box).forEach(a => a.onclick = ev => { ev.preventDefault(); go(+a.dataset.go); });
    $('#prev', box).onclick = () => go(cur - 1);
    // 남은 필수 개수: 버튼(라디오)은 다시 그리고, 글자 입력칸은 포커스가 끊기지 않게 숫자만 고친다
    const counts = () => { const L = leftNow(); $$('[data-go]', box).forEach((a, i) => { const n = L.filter(p => PAGE_OF[p.key] === PAGES[i][0]).length, em = $('em', a); em.hidden = !n; em.textContent = n; });
      $('#left', box).innerHTML = L.length ? `<p class="note note--bad small">공개까지 남은 항목: ${L.map(p => p.label).join(', ')}</p>` : '<p class="note small">필수 정보를 모두 채웠습니다. 사진을 확인한 뒤 공개할 수 있습니다.</p>'; };
    f.addEventListener('input', () => { dirty = true; });
    f.addEventListener('change', ev => { const x = ev.target; dirty = true; read(); if (x.name === 'model') F.trim = ''; if (x.type === 'radio') draw(); else counts(); });
    $$('[data-snap]', box).forEach(b => b.onclick = () => { read(); import('./snap.js').then(m => m.open(b.dataset.snap, F, P, () => { dirty = true; if (F.extColor && !F.extColorCode) F.extColorCode = OTHER_COLOR; draw(); }, id ? { vid: id, media: r.media } : null, AUTO[b.dataset.snap])); });
    autoMark();
    // 소개 화면: 대표의 생각(4단계) ↔ 소개글(최종 문구) 전환
    const showIv = v => { iv = v; $$('[data-iv]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.iv === v)); $('#ivThink', box).hidden = v !== 'think'; $('#ivCopy', box).hidden = v === 'think'; $('[data-p="intro"]', box).scrollTop = 0; };
    $$('[data-iv]', box).forEach(b => b.onclick = () => showIv(b.dataset.iv));
    // 스마트 옵션: 1단계에서 올린 차량 화면 사진을 그대로 골라 읽는다(따로 찍는 흐름 없음)
    const optSnap = () => import('./snap.js').then(m => m.open('soft', F, P, () => { dirty = true; draw(); $('#optGo', box).click(); }, id ? { vid: id, media: r.media } : null, AUTO.soft));
    const openOpt = () => { read(); const o = openOptions(F, P, { id, aiOk, snap: optSnap, onChange: () => { dirty = true; } }); o.addEventListener('close', () => draw()); };
    $('#optGo', box).onclick = openOpt;
    $('#moreGo', box).onclick = () => { read(); openMore(F, () => { dirty = true; draw(); }); };
    if (aiOk) mountInsight($('#ivThink', box), CE, { aiOk, vid: id || '', onChange: keep, current: () => { read(); return { intro: F.intro, dealerNote: F.dealerNote }; },
      payload: () => { read(); return { name: fullName(F), price: F.price ? man(F.price) : '', facts: aiFacts ? aiFacts(F).f : [], options: F.condition.options, flaws: F.condition.flaws }; },
      onApply: o => { F.intro = f.intro.value = o.intro; F.dealerNote = f.dealerNote.value = o.dealerNote; showIv('copy'); } });
    const save = (btn, to) => {
      read(); if (CE.I.updatedAt) { P.ceoInsight = CE.I; if (CE.C) P.ceoCopy = CE.C; }
      syncOptions(F, P);
      if (!F.model) { go(0); return toast('모델을 골라 주세요', 'bad'); }
      if (F.ev.soh != null && (F.ev.soh <= 0 || F.ev.soh > 100)) { go(1); return toast('SOH는 0~100% 사이로 넣어 주세요', 'bad'); }
      try { localStorage.setItem(LAST, JSON.stringify({ saleType: F.legal.saleType, lien: F.legal.lien, showPlate: F.legal.showPlate })); } catch {}
      busy(btn, '저장 중…', async () => {
        try {
          if (!id) { const vid = uid(); await api.saveVehicle({ id: vid, isNew: true, data: { ...F, status: 'preparing', published: false }, priv: { ...P }, media: [], look: null, removed: [], baseRev: 0 }); forget(); forgetCheck(null); toast('차량을 만들었습니다. 사진을 찍어 주세요'); location.hash = `#/car/${vid}/photos`; return; }
          const keys = ['model', 'trim', 'year', 'km', 'price', 'extColor', 'extColorCode', 'ev', 'tesla', 'condition', 'legal', 'intro', 'dealerNote', 'priceWhy', 'fees'];
          await api.quick(id, Object.fromEntries(keys.map(k => [k, F[k]])), undefined, F.price !== r.vehicle.price ? '모바일에서 수정' : '', { plate: P.plate, ...(P.optCheck ? { optCheck: P.optCheck } : {}), ...(P.aiRead ? { aiRead: P.aiRead } : {}), ...(P.ceoInsight ? { ceoInsight: P.ceoInsight } : {}), ...(P.ceoCopy ? { ceoCopy: P.ceoCopy } : {}) }); forget(); forgetCheck(id);
          toast('저장했습니다'); location.hash = to || carHome(id);
        } catch (err) {
          if (err instanceof api.PublishError) toast(`공개 중인 차량이라 먼저 채워야 합니다: ${err.problems.map(p => p.label).join(', ')}`, 'bad');
          else toast(api.errText(err), 'bad');
        }
      });
    };
    $('#next', box).onclick = ev => cur < last ? go(cur + 1) : save(ev.currentTarget);
    // 사진 단계로 갈 때 고친 내용이 있으면 먼저 저장한다(새 차량은 모델을 골랐으면 만들고 넘어간다)
    $('#toPh', box).onclick = ev => { read(); if (id ? dirty : F.model) { ev.preventDefault(); save($('#next', box), id ? `#/car/${id}/photos` : ''); } };
    const sv = $('#save', box); if (sv) sv.onclick = () => save(sv);
    // AI 차량 소개: 입력한 정보(미확인 제외)만 보내 초안을 받는다. 기존 문구가 있으면 바꿀지 묻는다
    // 고객이 가장 먼저 보는 정보(주행거리·가격·배터리)가 비면 빈 소개가 나오므로 먼저 채우게 한다
    // 비서처럼: 소개 화면에 왔는데 소개·대표 한마디가 비어 있고 핵심 정보가 있으면 사실만으로 초안을 바로 써 둔다(차량마다 한 번)
    function autoIntro() { const b = $('#aiIntro', box); if (!b || cur !== last || introTried) return; read(); if (F.intro || F.dealerNote || !F.model || F.km == null || F.price == null) return; introTried = true; const nd = $('#aiNeed', box); if (nd) nd.dataset.ok = '1'; b.click(); }
    const ai = $('#aiIntro', box), NEED = [['km', '주행거리', 1], ['price', '판매 가격', 1], ['soh', '배터리 건강도(SOH)', 1], ['range', '완충 주행거리', 1]];
    if (ai) ai.onclick = () => { read(); if (!F.model) return toast('모델을 먼저 골라 주세요', 'bad');
      const miss = NEED.filter(([k]) => (k === 'soh' || k === 'range' ? F.ev[k] : F[k]) == null);
      const need = $('#aiNeed', box);
      if (miss.length && !need.dataset.ok) { set(need, html`<div class="note note--bad small"><b>먼저 채우면 고객이 반응하는 소개가 나옵니다</b><br>${miss.map(([, n]) => n).join(', ')}이(가) 비어 있습니다. <button class="link" type="button" data-go="1">가격·배터리 채우기</button> · <button class="link" type="button" id="aiAnyway">있는 정보로 쓰기</button></div>`); $('[data-go]', need).onclick = () => go(1); $('#aiAnyway', need).onclick = () => { need.dataset.ok = '1'; set(need, ''); ai.click(); }; return; }
      set(need, '');
      busy(ai, 'AI가 쓰는 중…', async () => {
        try {
          const [A, { facts }] = await Promise.all([import('../../admin/js/ai-service.js'), import('../../admin/js/ai.js')]);
          const t = (await A.ask({ vid: id || '', task: 'copy', data: { kind: 'detail', name: fullName(F), price: F.price ? man(F.price) : '', facts: facts(F).f, options: F.condition.options, flaws: F.condition.flaws, emphasis: '' } })).trim();
          if (!t) return toast('AI가 문구를 만들지 못했습니다', 'bad');
          if (F.intro && !await ask('차량 소개 바꾸기', '지금 쓴 소개를 AI 초안으로 바꿀까요?', '바꾸기')) return;
          F.intro = t; f.intro.value = t; toast('초안을 넣었습니다. 사실과 맞는지 확인해 주세요');
        } catch (e) { toast(e.message || 'AI 문구를 만들지 못했습니다', 'bad'); }
      }); };
    // 화면 높이: 위 탭부터 아래 이전/다음 바 바로 위까지(기기마다 하단 여백이 달라 실제 위치로 맞춘다)
    const fit = () => { const sb = $('.savebar', box); if (!sb || !f.isConnected) return; f.style.height = `${Math.max(240, sb.getBoundingClientRect().top - f.getBoundingClientRect().top - 8)}px`; };
    fit(); requestAnimationFrame(fit); autoIntro();
  };
  draw();
}
