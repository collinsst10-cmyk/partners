import { $, $$, html, set, raw, uid, clone, getPath, setPath, num, toast, copyText } from '../../js/core/util.js';
import { newVehicle, newPrivate, STATUS, TESLA, HISTORY, HV, HW, AP, YN, LIEN, SALETYPE, PURPOSES, VIDEO_KIND, fullName, basicProblems, publishProblems, priceWarning, canFeature } from '../../js/core/model.js';
import { EXT_COLORS, INT_COLORS, OTHER_COLOR, colorsFor, colorCode } from '../../js/core/colors.js';
import { demo } from '../../js/core/demo-flag.js';
import * as api from './api.js';
import { guard, confirmBox, opts, busy } from './ui.js';
import { photoPanel } from './photos.js';
import { varsOf } from './studio-text.js';
import { attachPreview, touchPreview, openPreviewWindow } from './pvwin.js';
import { publicLink, confirmStatus } from './vehicles.js';
import { needs, mark as markField, goTo, eul } from './guide.js';
import { quality } from './inv-calc.js';

const TABS = { basic: '기본 정보', photo: '차량 사진', cond: '상태 및 옵션', sale: '판매 설정' };
const STEPS = Object.keys(TABS);
// 단계마다 공개까지 채워야 하는 입력칸
const REQ = { basic: ['model', 'trim', 'year', 'km', 'price', 'plate'], sale: ['status', 'legal.showPlate', 'legal.lien', 'legal.presentationNo', 'legal.inspectionNo', 'legal.saleType'] };
const tick = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>');
/* 단계 안의 묶음. no 가 있으면 순서대로, 없으면 선택 항목 */
const grp = (no, title, req, body) => html`<section class="stg" ${no ? html`data-no="${no}"` : ''} data-req="${req || ''}"><h3>${no ? html`<i class="stg__n">${no}</i>` : ''}${title}${req ? '' : html`<em class="opt">선택</em>`}</h3>${body}</section>`;
const OTHER = '__other', panelId = k => k === 'photo' ? 'pw-photo' : 'p-' + k;

/* 입력 요소: data-k 경로로 폼 상태와 연결된다 */
const inp = (k, label, v, o = {}) => html`<label class="f ${o.cls || ''}"><span>${label}${o.req ? html` <i class="req" title="필수">*</i>` : ''}</span>${o.unit ? html`<span class="unit"><input data-k="${k}" data-t="${o.t || ''}" value="${v ?? ''}" inputmode="${o.mode || 'text'}" placeholder="${o.ph || ''}"><i>${o.unit}</i></span>` : html`<input data-k="${k}" data-t="${o.t || ''}" type="${o.type || 'text'}" value="${v ?? ''}" inputmode="${o.mode || 'text'}" placeholder="${o.ph || ''}" ${o.list ? raw(`list="${o.list}"`) : ''}>`}${o.hint ? html`<small class="hint">${o.hint}</small>` : ''}</label>`;
const area = (k, label, v, ph = '', rows = 3) => html`<label class="f f--w"><span>${label}</span><textarea data-k="${k}" rows="${rows}" placeholder="${ph}">${v ?? ''}</textarea></label>`;
const sel = (k, label, o, v, hint) => html`<label class="f"><span>${label}</span><select data-k="${k}">${opts(o, v)}</select>${hint ? html`<small class="hint">${hint}</small>` : ''}</label>`;

export default async function (box, { id, q, alive }) {
  const isNewPage = !id;
  let x = id ? await api.loadVehicle(id) : null;
  if (id && !x) { set(box, html`<div class="note note--bad"><b>차량을 찾을 수 없습니다</b><p>삭제된 차량일 수 있습니다.</p><a class="btn" href="#/vehicles">목록으로</a></div>`); return; }
  let isNew = isNewPage, savedPrice = x?.vehicle?.price; const vid = id || uid();
  const F = x ? x.vehicle : newVehicle(), P = x ? x.priv : newPrivate();
  const S = { media: x ? x.media : [], removed: [], pending: [], adding: 0, look: x?.look || { style: '' } };
  let baseRev = F.rev || 0, featured = !!x?.featured, dirty = false, saving = false, lastDraft = false, tab = 'basic', tried = '';
  const seen = new Set(isNewPage ? [] : ['cond']);
  const orig = { published: F.published, status: F.status };
  let [dealer, home] = await Promise.all([api.dealerWithUrl(), api.getHome()]);
  // 서류 AI 버튼은 AI 설정(모델·단가·환율)이 끝났을 때만 보인다
  let aiOk = false; if (!demo) import('./ai-service.js').then(async m => { aiOk = m.ready(await m.settings()); const b = $('.docai', box); if (b) b.hidden = !aiOk; }).catch(() => {});

  /* 입력 중 사고에 대비한 이 기기 백업(글자 입력만, 사진 제외) */
  const BK = (demo ? 'demo-editor:' : 'editor:') + (id || 'new');
  let bk = null; try { bk = JSON.parse(localStorage.getItem(BK) || 'null'); } catch {}
  let bT; const backup = () => { clearTimeout(bT); bT = setTimeout(() => { try { localStorage.setItem(BK, JSON.stringify({ at: Date.now(), rev: baseRev, F: { ...F, createdAt: null, updatedAt: null, statusAt: null }, P })); } catch {} }, 500); };
  const clearBk = () => { clearTimeout(bT); try { localStorage.removeItem(BK); } catch {} };
  const mark = () => { dirty = true; backup(); $('#dirty', box).hidden = false; touchPreview(); guide(); };
  guard.dirty = () => (dirty || S.adding > 0) && alive() && box.isConnected;

  /* v5.50 입력 시간 측정: 화면이 보이고 1분 30초 안에 입력·클릭이 있었던 시간만 센다. 저장할 때와 화면을 떠날 때 관리자 전용 문서에 더한다 */
  let work = null, wMs = 0, wAct = Date.now(), wTick = Date.now(), wSent = false;
  if (id) api.loadWork(id).then(w => { work = w || {}; }).catch(() => { work = null; });
  const act = () => { wAct = Date.now(); };
  ['input', 'pointerdown', 'keydown'].forEach(t => box.addEventListener(t, act, true));
  function flushWork() {
    if (isNew || !work) return; const add = wMs; wMs = 0;
    const w = { ms: (work.ms || 0) + add }; if (!wSent) { w.sessions = (work.sessions || 0) + 1; wSent = true; }
    if (!work.firstAt) w.firstAt = work.firstAt = Date.now();
    if (F.stage !== 'draft' && !work.doneAt) { w.doneAt = Date.now(); w.doneMs = w.ms; }
    if (orig.published && !work.pubAt) { w.pubAt = Date.now(); w.pubMs = w.ms; }
    if (!add && Object.keys(w).length === 1) return;
    Object.assign(work, w); api.saveWork(vid, w).catch(e => { console.error(e); work.ms -= add; wMs += add; });
  }
  const wTimer = setInterval(() => {
    const n = Date.now(), on = box.isConnected && alive();
    if (on && document.visibilityState === 'visible' && n - wAct < 90e3) wMs += n - wTick; wTick = n;
    if (!on) { clearInterval(wTimer); if (wMs >= 10e3) flushWork(); }
  }, 5e3);
  addEventListener('pagehide', () => { if (box.isConnected && wMs >= 10e3) flushWork(); }, { once: true });

  // 테슬라는 모두 전기차다. 다른 제조사만 연료를 고른다
  const fuel = () => { if (F.make === 'Tesla') F.fuel = '전기'; };
  fuel();
  const known = m => F.make === 'Tesla' && TESLA[m];
  const modelSel = () => F.make !== 'Tesla' ? '' : !F.model ? '' : known(F.model) ? F.model : OTHER;
  let trimOther = !!F.trim && !(known(F.model) || []).includes(F.trim), modelOther = !!F.model && !known(F.model);

  function basicTab() {
    const tesla = F.make === 'Tesla';
    return html`<div class="docai" ${aiOk ? '' : raw('hidden')}><button class="btn" type="button" id="docai">서류 사진으로 채우기</button><small class="muted">등록증·점검기록부·계기판 사진을 AI가 읽어 초안을 만듭니다. 확인 후 저장하세요.</small></div>${grp('1-1', '차량', 'model,trim', html`<div class="grid grid--ed">
      <label class="f"><span>제조사</span><select id="make">${opts({ Tesla: 'Tesla', [OTHER]: '기타(직접 입력)' }, tesla ? 'Tesla' : OTHER)}</select></label>
      ${tesla ? '' : inp('make', '제조사 이름', F.make, { req: 1 })}
      ${tesla ? html`<label class="f"><span>모델명 <i class="req">*</i></span><select id="model">${opts({ '': '선택', ...Object.fromEntries(Object.keys(TESLA).map(m => [m, m])), [OTHER]: '기타(직접 입력)' }, modelOther ? OTHER : modelSel())}</select></label>` : ''}
      ${!tesla || modelOther ? inp('model', tesla ? '모델명 직접 입력' : '모델명', F.model, { req: 1 }) : ''}
      ${known(F.model) ? html`<label class="f"><span>세부 등급 <i class="req">*</i></span><select id="trim">${opts({ '': '선택', ...Object.fromEntries(TESLA[F.model].map(t => [t, t])), [OTHER]: '기타(직접 입력)' }, trimOther ? OTHER : F.trim)}</select></label>` : ''}
      ${!known(F.model) || trimOther ? inp('trim', known(F.model) ? '등급 직접 입력' : '세부 등급', F.trim, { req: 1 }) : ''}
      ${sel('drive', '구동 방식', { '': '선택', '후륜(RWD)': '후륜(RWD)', '사륜(AWD)': '사륜(AWD)', '전륜(FWD)': '전륜(FWD)' }, F.drive)}
      ${tesla ? '' : sel('fuel', '연료 유형', ['전기', '하이브리드', '플러그인 하이브리드', '가솔린', '디젤', 'LPG', '수소', '기타'], F.fuel)}
    </div>`)}
    ${grp('1-2', '연식과 가격', 'year,km,price', html`<div class="grid grid--ed">
      ${inp('year', '연식', F.year, { t: 'int', mode: 'numeric', unit: '년', ph: '2023', req: 1 })}
      ${inp('firstReg', '최초 등록일', F.firstReg, { type: 'date' })}
      ${inp('km', '주행거리', F.km, { t: 'int', mode: 'numeric', unit: 'km', req: 1 })}
      ${inp('price', '판매 가격', F.price, { t: 'int', mode: 'numeric', unit: '만원', req: 1, hint: ' ' })}
    </div>`)}
    ${grp('1-3', '등록 정보', 'plate', html`<div class="grid grid--ed">
      <label class="f"><span>차량번호 <i class="req2">공개 필수</i></span><input data-p="plate" value="${P.plate}" autocomplete="off"><small class="hint">관리자 전용. 고객 화면 표시는 판매 설정에서 정합니다.</small></label>
      <label class="f"><span>차량 관리번호</span><input value="${F.stockNo || '저장할 때 자동 부여'}" disabled></label>
    </div>`)}
    ${grp('', '색상', '', html`<div class="colors">${colors('ext', '외장 색상', EXT_COLORS)}${colors('int', '내장 색상', INT_COLORS)}</div>`)}`;
  }
  // 색상 칩. 고객 화면에는 이름(extColor, intColor)이, 관리에는 코드(extColorCode, intColorCode)가 쓰인다
  function colors(k, label, all) {
    const name = F[k + 'Color'], code = colorCode(all, F[k + 'ColorCode'], name), list = colorsFor(all, F), picked = all.find(c => c.code === code);
    if (picked && !list.includes(picked)) list.push(picked);
    const chip = (c, text, fill) => html`<button type="button" role="radio" class="cchip" data-color="${k}" data-code="${c}" aria-checked="${c === code}" tabindex="${c === code || (!code && c === list[0]?.code) ? 0 : -1}"><i ${raw(fill)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i><span>${text}</span></button>`;
    return html`<div class="colors__c"><p id="c-${k}">${label}</p><div class="cchips" role="radiogroup" aria-labelledby="c-${k}">${list.map(c => chip(c.code, c.name, `style="background:${c.hex[1] ? `linear-gradient(90deg,${c.hex[0]} 50%,${c.hex[1]} 50%)` : c.hex[0]}"`))}${chip(OTHER_COLOR, '기타', 'class="is-other"')}</div>
      ${code === OTHER_COLOR ? html`<input data-k="${k}Color" value="${name}" placeholder="색상명 직접 입력" aria-label="${label} 직접 입력" maxlength="30">` : ''}</div>`;
  }
  // 사진 작업공간의 마지막 요소. 상세 페이지에서 사진 갤러리 다음에 나온다. 상태 배지(#vstat)는 사진 작업 현황이 함께 갱신한다
  const videoPart = () => html`<section class="pvid"><div class="pvid__h"><h3>차량 영상</h3><span class="pbadge" id="vstat"></span></div><p class="muted">사진과 함께 상세 페이지에서 차량 소개를 완성합니다.</p><div class="grid">${inp('videoUrl', '유튜브 영상 링크', F.videoUrl, { type: 'url', ph: 'https://youtu.be/…' })}${inp('videoTitle', '영상 제목', F.videoTitle)}${sel('videoKind', '영상 구분', VIDEO_KIND, F.videoKind)}${area('videoMore', '추가 영상 (한 줄에 하나, 예: 실내 소개 | https://youtu.be/…)', F.videoMore, '외관, 실내, 기능 작동, 관리 과정 영상을 더 올릴 수 있습니다', 3)}</div></section>`;
  function condTab() {
    const c = F.condition, e = F.ev, t = F.tesla;
    return html`<p class="note">확인하지 않은 항목은 ‘미확인’으로 두세요. 고객 화면에도 미확인으로 표시됩니다.</p>
      <h3>차량 이력</h3><div class="hgrid">${Object.entries(HISTORY).map(([k, n]) => html`<div class="hrow"><b>${n}</b><select data-k="condition.${k}.v" aria-label="${n}">${opts(HV, c[k].v)}</select><input data-k="condition.${k}.note" value="${c[k].note}" placeholder="내용 (선택)" aria-label="${n} 내용"></div>`)}</div>
      <div class="grid">${inp('legal.insCount', '보험처리 건수', F.legal.insCount, { t: 'int', mode: 'numeric', unit: '건' })}${inp('legal.insAmount', '보험처리 금액 합계', F.legal.insAmount, { t: 'int', mode: 'numeric', unit: '만원' })}${inp('legal.histSrc', '이력 조회 출처', F.legal.histSrc, { ph: '예: 카히스토리' })}${inp('legal.histAt', '이력 조회 기준일', F.legal.histAt, { type: 'date' })}</div>
      <h3>차량 상태</h3><div class="grid">${area('condition.maintenance', '정비 이력', c.maintenance)}${area('condition.exterior', '외관 상태', c.exterior)}${area('condition.interior', '실내 상태', c.interior)}${area('condition.options', '주요 옵션', c.options, '쉼표나 줄바꿈으로 구분')}${area('condition.features', '차량 특이사항', c.features)}${area('condition.flaws', '실제 차량의 단점 및 사용 흔적', c.flaws)}</div>
      <div id="evBox" ${F.fuel === '전기' ? '' : raw('hidden')}><h3>전기차 정보</h3><div class="grid">${inp('ev.range', '완충 시 주행가능거리', e.range, { t: 'int', mode: 'numeric', unit: 'km', hint: '완충 상태에서 계기판에 표시된 값만 입력하세요. 비워 두면 고객 화면에 ‘상담 시 확인’으로 보입니다.' })}${inp('ev.soh', '배터리 건강도(SOH)', e.soh, { t: 'num', mode: 'decimal', unit: '%', hint: '진단으로 확인한 값만 입력하세요. 비워 두면 미확인입니다.' })}${inp('ev.sohDate', '배터리 진단(SOH 측정) 일자', e.sohDate, { type: 'date' })}${inp('ev.sohMethod', '배터리 진단 방법', e.sohMethod)}${inp('ev.warranty', '배터리 관련 보증 정보', e.warranty)}${area('ev.charging', '충전 관련 특이사항', e.charging, '', 2)}</div></div>
      <div id="tsBox" ${F.make === 'Tesla' ? '' : raw('hidden')}><h3>테슬라 정보</h3><div class="grid">${sel('tesla.hw', '주행 보조 하드웨어', HW, t.hw, '차량 화면에서 확인한 경우에만 선택')}${inp('tesla.hwNote', '하드웨어 참고', t.hwNote)}${sel('tesla.ap', '오토파일럿 등급', AP, t.ap)}${sel('tesla.applied', '차량에 실제 적용되어 있음', YN, t.applied)}${sel('tesla.transfer', '소프트웨어 이전 가능', YN, t.transfer)}${inp('tesla.note', '소프트웨어 옵션 참고', t.note)}</div></div>`;
  }
  function saleTab() {
    const l = F.legal;
    return html`${grp('4-1', '판매 상태와 가격', 'status', html`<div class="grid">${inp('price', '판매 가격', F.price, { t: 'int', mode: 'numeric', unit: '만원', hint: ' ' })}${inp('deposit', '계약금', F.deposit, { t: 'int', mode: 'numeric', unit: '만원', ph: '기본값', hint: '비워 두면 업무앱 설정의 기본 계약금(기본 100만원). 1~1,000만원.' })}
      <label class="f"><span>판매 상태 <i class="req2">공개 필수</i></span><select id="status">${opts(STATUS, F.status)}</select><small class="hint">공개하려면 ‘판매 가능’으로 바꿔 주세요.</small></label></div>`)}
      ${grp('4-2', '법정 게재 정보', 'legal.showPlate,legal.lien,legal.presentationNo,legal.inspectionNo,legal.saleType', html`<p class="muted">인터넷 중고차 광고에 필요한 항목입니다. 고객 화면 하단 ‘차량 이력 및 판매자 정보’에 표시됩니다.</p>
      <label class="sw"><input type="checkbox" data-k="legal.showPlate" data-t="bool" ${l.showPlate ? raw('checked') : ''}><i></i><span>차량번호를 고객 화면에 표시 (공개 필수, 판매 완료 시 자동 중단)</span></label>
      <div class="grid">${sel('legal.lien', html`압류·저당 <i class="req2">공개 필수</i>`, LIEN, l.lien)}${inp('legal.lienNote', '압류·저당 내용', l.lienNote)}${inp('legal.presentationNo', html`제시신고번호 <i class="req2">공개 필수</i>`, l.presentationNo)}${inp('legal.inspectionNo', html`성능·상태점검기록부 번호 <i class="req2">번호나 링크 중 하나</i>`, l.inspectionNo)}${inp('legal.inspectionUrl', '성능·상태점검기록부 링크', l.inspectionUrl, { type: 'url', ph: 'https://' })}${sel('legal.saleType', html`매매 유형 <i class="req2">공개 필수</i>`, SALETYPE, l.saleType)}${inp('legal.saleTypeNote', '매매 유형 참고(알선 시 소유 업체 등)', l.saleTypeNote)}${inp('legal.owners', '이전 소유자 수', l.owners, { t: 'int', mode: 'numeric', unit: '명', hint: '1명이면 고객 화면에 ‘1인 소유’' })}${inp('legal.region', '등록 지역', l.region, { ph: '예: 경기 부천' })}</div>`)}
      ${grp('', '소개', '', html`<div class="grid">${area('intro', '차량 소개 문구', F.intro)}${area('dealerNote', '이 차량을 추천하는 이유 (담당 딜러)', F.dealerNote, '첫 줄은 차량 목록에도 나옵니다')}${area('publicNotes', '고객에게 공개할 특이사항', F.publicNotes)}</div>`)}
      ${grp('', '구매 목적', '', html`<p class="muted">이 차량에 실제로 맞는 목적만 고르세요. 고객은 목적별로 차량을 찾을 수 있습니다.</p><div class="chks">${Object.entries(PURPOSES).map(([k, [n]]) => html`<label class="chk"><input type="checkbox" data-purpose="${k}" ${F.purposes.includes(k) ? raw('checked') : ''}> ${n}</label>`)}</div>`)}
      ${grp('', '관련 추천 차량', '', html`<p class="muted">지정한 차량이 상세 화면 아래에 먼저 나오고, 나머지는 같은 모델과 비슷한 가격의 차량으로 채웁니다.</p><div id="rel"></div>`)}
      ${grp('', '차량가 외 별도 비용', '', html`<div id="fees"></div><button class="btn" type="button" id="addfee">비용 추가</button>`)}
      ${grp('', '관리자 메모', '', html`<div class="grid"><label class="f f--w"><span>관리자만 보는 메모</span><textarea data-p="memo" rows="4">${P.memo}</textarea><small class="hint">별도의 비공개 문서에 저장되며 고객은 접근할 수 없습니다.</small></label></div>`)}
      ${grp('4-3', '홈페이지 공개', 'pub', html`<div class="pub"><label class="sw"><input type="checkbox" id="pub" ${F.published ? raw('checked') : ''}><i></i><span>고객용 홈페이지 공개</span></label><label class="sw"><input type="checkbox" id="feat" ${featured ? raw('checked') : ''}><i></i><span>HOME 추천 차량</span></label><label class="sw"><input type="checkbox" data-k="arrival" data-t="bool" ${F.arrival ? raw('checked') : ''}><i></i><span>신규 입고 표시 (등록 후 30일까지)</span></label><span id="dropBox"></span><div id="pubinfo" aria-live="polite"></div></div>`)}`;
  }

  // v4.94 PC 한 화면: 단계 머리와 이전·다음 버튼은 고정, 입력 칸만 그 안에서 넘친 만큼 스크롤
  box.classList.add('fit');
  set(box, html`<div class="ph ph--ed"><div><a class="backlink" href="#/vehicles">보유 차량</a><h1 id="edt"></h1></div>
      <div class="ph__btns"><span id="dirty" class="warn" hidden>저장 안 됨</span><a class="btn btn--text" id="rpt" href="#/report?id=${vid}" hidden>점검 리포트</a><button class="btn btn--text" type="button" id="copy" hidden>링크 복사</button><button class="btn btn--pv" type="button" id="pvbtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/></svg>미리보기</button><button class="btn" type="button" id="draft">임시 저장</button><button class="btn btn--main" type="button" id="save"></button></div></div>
    <div id="bkbox"></div>
    <div class="ed fit__main"><div class="ed__form"><div class="tabs tabs--ed" role="tablist">${Object.entries(TABS).map(([k, l]) => html`<button type="button" role="tab" id="t-${k}" aria-controls="${panelId(k)}" data-tab="${k}"><i class="stp__n" aria-hidden="true"></i><span class="stp__t">${l}<small></small></span></button>`)}</div>
      <div class="gbar" id="gbar"></div>
      ${Object.keys(TABS).map(k => html`<section class="panel" role="tabpanel" id="${panelId(k)}" aria-labelledby="t-${k}">${k === 'photo' ? html`<div id="p-photo"></div><div id="p-video"></div>` : ''}</section>`)}<div class="ed__nav" id="ednav"></div></div></div>`);

  const draw = { basic: () => set($('#p-basic', box), basicTab()), photo: () => { photo.draw(); set($('#p-video', box), videoPart()); photo.sum(); }, cond: () => set($('#p-cond', box), condTab()), sale: () => { set($('#p-sale', box), saleTab()); fees(); dropBox(); related(); pubInfo(); hint(); } };
  const drawAll = () => { Object.values(draw).forEach(f => f()); head(); hint(); guide(); };
  function head() {
    $('#edt', box).textContent = isNew ? '신규 차량 등록' : fullName(F);
    $('#save', box).textContent = F.stage === 'draft' ? '등록 완료' : '저장';
    $('#draft', box).hidden = F.stage !== 'draft';
    $('#copy', box).hidden = isNew;
    $('#rpt', box).hidden = isNew; // v5.4 PARTNERS REPORT 메뉴 대신 차량별로 연다
  }
  /* ---------- 단계 안내: 지금 할 차례는 진하게, 아직인 단계는 희미하게 ---------- */
  // 입력칸을 찾는다. 모델과 등급은 직접 입력 중이면 글자칸, 아니면 선택칸
  const fieldEl = k => ({ plate: '[data-p=plate]', status: '#status', pub: '#pub', cover: S.media.length ? '#cov [data-change]' : '#drop', checked: '#chkall', photos: '#drop', extColor: '#c-ext + .cchips > *' })[k] || (['model', 'trim'].includes(k) ? ($(`[data-k=${k}]`, box) ? `[data-k=${k}]` : '#' + k) : `[data-k="${k}"]`);
  const field = k => $(fieldEl(k), box);
  const left = (t, all = problems()) => all.filter(p => p.tab === t && p.key !== 'pub');
  // v5.50 등록 완성도: 필수 다음으로, 판매에 도움이 되는 권장 항목과 미확인으로 남은 항목
  const qual = () => quality(F, { photos: S.media.length });
  function stepState() {
    const all = problems(), done = Object.fromEntries(STEPS.map(k => [k, k === 'cond' ? seen.has('cond') && tab !== 'cond' || seen.has('cond') && !isNewPage : !left(k, all).length]));
    return { all, done, cur: STEPS.find(k => !done[k]) };
  }
  function guide() {
    if (!$('#gbar', box) || !$('#status', box)) return;
    const { all, done, cur } = stepState(), at = STEPS.indexOf(tab), curAt = cur ? STEPS.indexOf(cur) : STEPS.length;
    STEPS.forEach((k, i) => {
      const b = $(`#t-${k}`, box), n = left(k, all).length, st = k === tab ? 'now' : done[k] ? 'done' : k === cur ? 'next' : 'todo';
      b.className = `stp is-${st}`; set($('.stp__n', b), done[k] ? tick : i + 1); b.classList.toggle('has-done', done[k]);
      $('small', b).textContent = k === 'cond' ? '선택 입력' : n ? `필수 ${n}개 남음` : '완료';
    });
    /* 이 단계에서 할 일 */
    const mine = left(tab, all), reg = mine.filter(p => p.basic), pub = mine.filter(p => !p.basic), next = STEPS[at + 1], behind = cur && curAt < at ? left(cur, all) : [];
    const say = mine.length ? html`<b>${at + 1}단계 ${TABS[tab]}</b><span>남은 필수 항목을 누르면 입력할 곳으로 이동합니다.</span>`
      : tab === 'cond' ? html`<b>${at + 1}단계 ${TABS[tab]}</b><span>필수 항목은 없습니다. 확인한 내용만 입력하고 다음으로 넘어가세요.</span>`
      : html`<b class="good">${at + 1}단계를 모두 입력했습니다</b><span>${next ? `다음은 ${at + 2}단계 ${TABS[next]}입니다.` : all.filter(p => p.key !== 'pub').length ? '아래에서 남은 조건을 확인해 주세요.' : F.published ? '저장하면 홈페이지에 반영됩니다.' : '공개할 준비가 되었습니다. 4-3에서 공개를 켜고 저장하세요.'}</span>`;
    const far = all.filter(p => p.tab === 'dealer'), Q = qual(), qRec = Q.rec.filter(p => p.tab === tab), qUnk = Q.unk.filter(p => p.tab === tab);
    const sig = JSON.stringify([tab, mine, behind.length, tried, F.stage, F.published, done, far.length, qRec, qUnk, Q.pct]);
    if ($('#gbar', box).dataset.sig !== sig) {
      $('#gbar', box).dataset.sig = sig; $('#gbar', box).className = `gbar ${mine.length ? '' : 'is-done'} ${tried === 'publish' && mine.length || tried && reg.length ? 'is-tried' : ''}`;
      set($('#gbar', box), html`<p class="gbar__t">${say}</p>${needs(reg, '등록 완료에 필요', 'need-l--reg')}${needs(pub, '홈페이지 공개에 필요')}${tab === 'sale' ? needs(far, '딜러 정보에서 입력 (새 창)') : ''}${needs(qRec, `권장 · 완성도 ${Q.pct}%`, 'need-l--rec')}${needs(qUnk, '고객 화면에 미확인', 'need-l--unk')}${cur && curAt < at ? html`<p class="gbar__b"><span>${behind.length ? `${curAt + 1}단계 ${TABS[cur]}에 필수 항목 ${behind.length}개가 남아 있습니다.` : `${curAt + 1}단계 ${TABS[cur]}을 아직 확인하지 않았습니다.`}</span><button class="btn" type="button" data-step="${cur}">${curAt + 1}단계로</button></p>` : ''}`);
      set($('#ednav', box), html`${at ? html`<button class="btn" type="button" data-step="${STEPS[at - 1]}">이전: ${TABS[STEPS[at - 1]]}</button>` : html`<span></span>`}${next ? html`<button class="btn ${mine.length ? '' : 'btn--main'}" type="button" data-step="${next}">다음: ${at + 2}단계 ${TABS[next]}</button>` : html`<button class="btn ${all.some(p => p.basic) ? '' : 'btn--main'}" type="button" data-save>${F.stage === 'draft' ? '등록 완료' : '저장'}</button>`}`);
    }
    /* 입력칸과 묶음. 입력하는 동안에는 지금 칸의 표시를 옮기지 않는다 */
    const miss = new Map(all.filter(p => p.key).map(p => [p.key, p])), keys = REQ[tab] || [];
    const focused = keys.find(k => field(k) && field(k) === document.activeElement), now = focused || keys.find(k => miss.has(k));
    for (const t of STEPS) for (const k of REQ[t] || []) {
      const p = miss.get(k), need = tried && p && (tried === 'publish' || p.basic);
      markField(field(k), { need: !!p, now: t === tab && k === now && (!!p || k === focused), ok: !p, msg: need ? k === 'trim' && !F.model ? '모델을 먼저 선택해 주세요' : MISS[k] || `${p.label}${eul(p.label)} 입력해 주세요` : '' });
    }
    const fresh = F.stage === 'draft' || !F.published;
    for (const t of ['basic', 'sale']) {
      const gs = $$('#p-' + t + ' .stg', box), open = g => g.dataset.req.split(',').filter(k => k && k !== 'pub').some(k => miss.has(k)), first = gs.findIndex(open);
      gs.forEach((g, i) => { const req = !!g.dataset.req, d = req && g.dataset.req !== 'pub' && !open(g); g.classList.toggle('is-done', d); g.classList.toggle('is-now', i === first); g.classList.toggle('is-wait', fresh && first >= 0 && i > first && !d && !$('.miss', g)); });
    }
  }
  const MISS = { model: '모델을 선택해 주세요', trim: '세부 등급을 선택해 주세요', plate: '차량번호를 입력해 주세요', status: '판매 가능으로 바꿔 주세요', 'legal.showPlate': '공개하려면 켜 주세요', 'legal.lien': '압류·저당 여부를 선택해 주세요', 'legal.inspectionNo': '번호를 입력하거나 링크를 넣어 주세요', 'legal.saleType': '매매 유형을 선택해 주세요' };
  function goNeed(key) {
    if (key === 'dealer') { window.open('#/dealer', '_blank'); return; }
    const Q = qual(), p = problems().find(q => q.key === key) || Q.rec.find(q => q.key === key) || Q.unk.find(q => q.key === key); if (!p) return;
    showTab(p.tab); goTo(field(key));
  }
  // 새 창에서 딜러 정보를 채우고 돌아오면 다시 확인한다
  const back = async () => { if (!box.isConnected || !alive()) return removeEventListener('focus', back); if (!problems().some(p => p.tab === 'dealer')) return; try { dealer = await api.dealerWithUrl(); pubInfo(); touchPreview(); } catch (e) { console.error(e); } };
  addEventListener('focus', back);
  function showTab(t, focus) { if (t !== tab && box.isConnected && scrollY > 0) scrollTo({ top: 0, behavior: 'instant' }); if (t !== tab) seen.add(tab); tab = t; for (const k in TABS) { $('#' + panelId(k), box).hidden = k !== t; $(`#t-${k}`, box).setAttribute('aria-selected', k === t); $(`#t-${k}`, box).tabIndex = k === t ? 0 : -1; } if (t === 'sale') pubInfo(); guide(); if (focus) $(`#t-${t}`, box).focus(); }
  function hint() { $$('[data-k=price]', box).forEach(i => { if (i !== document.activeElement) i.value = F.price ?? ''; const w = priceWarning(F.price), h = i.closest('.f').querySelector('.hint'); h.textContent = w || (F.price ? `${num(F.price * 10000)}원` : '만원 단위로 입력합니다 (예: 3980)'); h.classList.toggle('warn', !!w); }); }
  const problems = () => publishProblems(F, dealer, S.media, P);
  function pubInfo() {
    const el = $('#pubinfo', box); if (!el) return; const p = problems(), on = F.published; guide();
    set(el, p.length ? html`<p class="${on ? 'warn' : 'muted'}">공개하려면 다음 항목이 필요합니다.</p><ul class="need">${p.map(q => html`<li><button type="button" data-need="${q.key || q.tab}">${q.tab === 'dealer' ? '딜러 정보: ' : q.tab !== 'sale' ? `${STEPS.indexOf(q.tab) + 1}단계: ` : ''}${q.label}</button></li>`)}</ul>`
      : html`<p class="good">${on ? '저장하면 고객용 홈페이지에 공개됩니다.' : '공개 조건을 모두 충족했습니다.'}</p>`);
    if (featured && !canFeature(F)) el.insertAdjacentHTML('beforeend', '<p class="muted">추천은 판매 가능하고 공개 중일 때만 HOME에 노출됩니다.</p>');
  }
  function dropBox() {
    const el = $('#dropBox', box); if (!el) return;
    set(el, F.priceWas > F.price ? html`<label class="sw"><input type="checkbox" data-k="showDrop" data-t="bool" ${F.showDrop ? raw('checked') : ''}><i></i><span>가격 인하 표시 (${num(F.priceWas)} → ${num(F.price)}만원, 30일까지)</span></label>` : '');
  }
  let others = null;
  async function related() {
    const el = $('#rel', box); if (!el) return;
    if (!others) { set(el, html`<p class="muted">차량을 불러오는 중입니다</p>`); try { others = (await api.listVehicles()).filter(v => v.id !== vid && !v.deletedAt && !v.isTest && v.status !== 'sold'); } catch (e) { console.error(e); return set(el, html`<p class="warn">차량 목록을 불러오지 못했습니다.</p>`); } }
    const V = i => others.find(v => v.id === i), name = v => `${fullName(v)} ${v.year || ''} ${v.price ? num(v.price) + '만원' : ''} ${v.stockNo}`, cand = others.filter(v => !F.related.includes(v.id));
    set($('#rel', box), html`${F.related.map(i => html`<div class="fee"><span>${V(i) ? html`${name(V(i))}${V(i).published && V(i).status === 'available' ? '' : html` <span class="warn">지금은 고객에게 나오지 않음</span>`}` : html`<span class="muted">판매되었거나 삭제된 차량</span>`}</span><button type="button" class="icon" data-delrel="${i}" aria-label="관련 차량 삭제">✕</button></div>`)}
      ${F.related.length < 6 && cand.length ? html`<select id="reladd" aria-label="관련 차량 추가"><option value="">차량 추가</option>${cand.map(v => html`<option value="${v.id}">${name(v)}</option>`)}</select>` : ''}${!cand.length && !F.related.length ? html`<p class="muted">지정할 수 있는 다른 차량이 없습니다.</p>` : ''}`);
  }
  function fees() {
    const el = $('#fees', box); if (!el) return;
    set(el, F.fees.length ? html`${F.fees.map((f, i) => html`<div class="fee"><input data-fee="${i}" data-n="name" value="${f.name}" placeholder="항목 (예: 매도비)" aria-label="비용 항목"><span class="unit"><input data-fee="${i}" data-n="amount" inputmode="decimal" value="${f.amount ?? ''}" aria-label="금액"><i>만원</i></span><button type="button" class="icon" data-delfee="${i}" aria-label="비용 삭제">✕</button></div>`)}` : html`<p class="muted">등록된 별도 비용이 없습니다.</p>`);
  }

  /* ---------- 사진 ---------- */
  const photo = photoPanel({ box, vid, S, mark: () => mark(), changed: () => pubInfo(), retry: () => save(lastDraft), save: () => save(F.stage === 'draft'), title: () => fullName(F) || '신규 차량', vars: () => varsOf(F) });

  /* ---------- 저장 ---------- */
  async function save(asDraft) {
    if (saving) return;
    // 글자에 차량 정보를 넣은 사진은 바뀐 정보로 다시 만든 뒤 저장한다
    if (!S.adding && await photo.syncText()) toast('차량 정보가 바뀌어 글자를 넣은 사진을 다시 만들었습니다');
    if (saving || S.adding) return;
    lastDraft = asDraft; fuel();
    const prevStage = F.stage;
    if (!asDraft) {
      const p = basicProblems(F); if (p.length) { tried = 'reg'; goNeed(p[0].key); guide(); toast(`필수 항목을 입력해 주세요: ${p.map(q => q.label).join(', ')}`, 'bad'); return; }
      F.stage = 'complete';
    }
    if (asDraft && F.published) { toast('임시 저장 차량은 공개할 수 없습니다. 등록 완료로 저장해 주세요.', 'bad'); return; }
    if (F.published) { const p = problems(); if (p.length) { F.stage = prevStage; tried = 'publish'; if (p[0].tab === 'dealer') { showTab('sale'); goTo($('#pubinfo [data-need]', box)); } else goNeed(p[0].key); pubInfo(); toast(`공개에 필요한 항목이 부족합니다: ${p.map(q => q.label).join(', ')}`, 'bad'); return; } }
    if (F.deposit != null && (F.deposit < 1 || F.deposit > 1000)) { F.stage = prevStage; showTab('sale'); goTo(field('deposit')); toast('계약금은 1~1,000만원 사이로 입력하거나 비워 주세요', 'bad'); return; }
    const w = priceWarning(F.price);
    if (w && F.price !== savedPrice && !await confirmBox('가격을 확인해 주세요', `${num(F.price)}만원 (${num(F.price * 10000)}원). ${w}`, '이 가격으로 저장')) { F.stage = prevStage; return; }
    if (F.published && !orig.published && !await confirmBox('홈페이지에 공개', '저장하면 누구나 이 차량을 볼 수 있습니다. 미리보기로 확인하셨나요?', '공개하고 저장')) { F.stage = prevStage; return; }
    saving = S.saving = true; const btn = $(asDraft ? '#draft' : '#save', box);
    try {
      const snapshot = clone({ ...F, createdAt: null, updatedAt: null, statusAt: null });
      const r = await busy(btn, '저장 중', () => api.saveVehicle({ id: vid, isNew, data: snapshot, priv: clone(P), media: S.media, look: S.look, removed: S.removed, baseRev, featuredWish: featured }, (a, b, m, p) => { btn.textContent = `사진 저장 ${a} / ${b}`; photo.progress(a, b, m, p); }));
      if (S.media.some(m => m.origFail)) { S.media.forEach(m => { delete m.origFail; }); toast('저장했습니다. 원본 사진은 보관하지 못했습니다(저장소 규칙 배포 필요).', 'bad'); }
      else toastOk(asDraft);
      applySaved(r);
      if (isNewPage) { location.hash = `#/vehicles/${vid}`; return; }
    } catch (e) {
      console.error(e);
      if (e.saved) { applySaved(e.saved); F.published = orig.published = false; mark(); toast(`차량은 비공개로 저장했지만 공개하지 못했습니다. ${api.errText(e)}`, 'bad'); }
      else { F.stage = prevStage; if (e instanceof api.UploadError) showTab('photo'); toast(api.errText(e), 'bad'); }
    } finally { saving = S.saving = false; head(); photo.refresh(); }
  }
  const toastOk = d => toast(d ? '임시 저장했습니다' : F.published ? '저장했습니다. 고객용 홈페이지에 반영됩니다' : '저장했습니다', 'good');
  function applySaved(r) {
    isNew = false; baseRev = r.rev; F.stockNo = r.stockNo; S.removed = []; savedPrice = F.price; F.priceWas = r.priceWas; F.showDrop = r.showDrop; dropBox();
    S.media.forEach(m => { delete m.blobs; delete m.file; delete m.sent; m.up = ''; });
    orig.published = F.published; orig.status = F.status; dirty = false; tried = '';
    $('#dirty', box).hidden = true; clearBk(); head(); guide(); flushWork();
  }

  /* ---------- 이벤트 ---------- */
  box.addEventListener('input', e => {
    const el = e.target, k = el.dataset.k;
    if (k) {
      const t = el.dataset.t; let v = el.type === 'checkbox' ? el.checked : el.value;
      if (t === 'int') { const s = el.value.replace(/[^\d]/g, ''); if (s !== el.value) el.value = s; v = s === '' ? null : +s; }
      if (t === 'num') { const s = el.value.replace(/[^\d.]/g, ''); if (s !== el.value) el.value = s; v = s === '' || isNaN(+s) ? null : Math.min(100, +s); }
      setPath(F, k, v); if (k === 'price') hint();
      if (k === 'fuel') $('#evBox', box).hidden = v !== '전기';
      if (k.startsWith('legal.')) pubInfo();
      if (['model', 'trim'].includes(k)) head();
      mark();
    } else if (el.dataset.p) { P[el.dataset.p] = el.value; mark(); }
    else if (el.dataset.fee) { const n = el.dataset.n; F.fees[el.dataset.fee][n] = n === 'amount' ? (el.value.replace(/[^\d.]/g, '') === '' ? null : +el.value.replace(/[^\d.]/g, '')) : el.value; mark(); }
  });
  box.addEventListener('change', async e => {
    const el = e.target;
    if (el.id === 'make') { F.make = el.value === OTHER ? '' : 'Tesla'; F.model = F.trim = ''; modelOther = trimOther = false; fuel(); draw.basic(); hint(); $('#tsBox', box).hidden = F.make !== 'Tesla'; $('#evBox', box).hidden = F.fuel !== '전기'; mark(); }
    if (el.id === 'model') { modelOther = el.value === OTHER; F.model = modelOther ? '' : el.value; F.trim = ''; trimOther = false; draw.basic(); hint(); head(); $(modelOther ? '[data-k=model]' : '#trim', box)?.focus(); mark(); }
    if (el.id === 'trim') { trimOther = el.value === OTHER; F.trim = trimOther ? '' : el.value; draw.basic(); hint(); head(); if (trimOther) $('[data-k=trim]', box)?.focus(); mark(); }
    if (el.id === 'status') { if (await confirmStatus({ ...F, published: F.published }, el.value)) { F.status = el.value; if (F.status === 'preparing') { F.published = false; $('#pub', box).checked = false; } if (F.status === 'sold') { featured = false; $('#feat', box).checked = false; } mark(); } else el.value = F.status; pubInfo(); }
    if (el.dataset.purpose) { F.purposes = Object.keys(PURPOSES).filter(k => k === el.dataset.purpose ? el.checked : F.purposes.includes(k)); mark(); }
    if (el.id === 'reladd' && el.value) { F.related.push(el.value); related(); mark(); }
    if (el.id === 'pub') { F.published = el.checked; mark(); pubInfo(); }
    if (el.id === 'feat') { featured = el.checked; mark(); pubInfo(); }
  });
  box.addEventListener('click', e => {
    if (e.target.closest('#docai')) return import('./docai.js').then(m => m.open(F, P, () => { modelOther = !!F.model && !known(F.model); trimOther = !!F.trim && !(known(F.model) || []).includes(F.trim); drawAll(); mark(); }));
    const t = e.target.closest('[data-tab]'); if (t) return showTab(t.dataset.tab);
    const g = e.target.closest('[data-need]'); if (g) return goNeed(g.dataset.need);
    const st = e.target.closest('[data-step]'); if (st) return showTab(st.dataset.step, true);
    if (e.target.closest('[data-save]')) return save(false);
    const cc = e.target.closest('[data-color]'); if (cc) return pickColor(cc.dataset.color, cc.dataset.code);
    const df = e.target.closest('[data-delfee]'); if (df) { F.fees.splice(+df.dataset.delfee, 1); fees(); mark(); }
    const dr = e.target.closest('[data-delrel]'); if (dr) { F.related = F.related.filter(i => i !== dr.dataset.delrel); related(); mark(); }
    if (e.target.id === 'addfee') { F.fees.push({ name: '', amount: null }); fees(); $$('#fees [data-n=name]', box).at(-1).focus(); mark(); }
  });
  function pickColor(k, code) {
    const all = k === 'ext' ? EXT_COLORS : INT_COLORS, wasOther = colorCode(all, F[k + 'ColorCode'], F[k + 'Color']) === OTHER_COLOR;
    F[k + 'ColorCode'] = code; if (code !== OTHER_COLOR) F[k + 'Color'] = all.find(c => c.code === code).name; else if (!wasOther) F[k + 'Color'] = '';
    draw.basic(); hint(); mark(); $(code === OTHER_COLOR ? `[data-k=${k}Color]` : `[data-color=${k}][data-code="${code}"]`, box)?.focus();
  }
  box.addEventListener('keydown', e => {
    const c = e.target.closest('[data-color]'), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!c || !d) return;
    e.preventDefault(); const list = $$('[data-color]', c.parentNode), n = list[(list.indexOf(c) + d + list.length) % list.length]; n.focus(); n.click();
    $(`[data-color=${n.dataset.color}][data-code="${n.dataset.code}"]`, box)?.focus();
  });
  // 입력칸을 옮길 때 표시를 다시 맞춘다
  for (const n of ['focusin', 'focusout']) box.addEventListener(n, e => { if (e.target.matches('input,select,textarea')) requestAnimationFrame(() => box.isConnected && guide()); });
  $('.tabs--ed', box).addEventListener('keydown', e => { const k = Object.keys(TABS), i = k.indexOf(tab), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); showTab(k[(i + d + k.length) % k.length], true); } });
  $('#save', box).onclick = () => save(false); $('#draft', box).onclick = () => save(true);
  $('#copy', box).onclick = async () => toast(await copyText(publicLink(vid)) ? (orig.published ? '고객용 링크를 복사했습니다' : '링크를 복사했습니다. 공개 전까지 고객은 볼 수 없습니다') : publicLink(vid));
  const pvData = async () => ({ title: isNew && !F.model ? '신규 차량' : fullName(F), vehicle: { ...F, id: vid, updatedAt: null, createdAt: null, statusAt: null, deletedAt: null, legal: { ...F.legal, plate: F.legal.showPlate ? P.plate : '' } }, media: (await api.mediaWithUrls(vid, S.media)).map(({ id, category, shot, note, actual, w, h, s, m, l }) => ({ id, category, shot, note, actual, w, h, s, m, l })), dealer, home });
  $('#pvbtn', box).onclick = openPreviewWindow;
  if (bk && (isNew || bk.rev === baseRev)) {
    set($('#bkbox', box), html`<div class="note"><b>저장하지 않은 입력 내용이 있습니다</b><p>${new Date(bk.at).toLocaleString('ko-KR')}에 이 기기에서 작성한 내용입니다. 사진은 포함되지 않습니다.</p><button class="btn btn--main" type="button" id="bkY">불러오기</button> <button class="btn" type="button" id="bkN">삭제</button></div>`);
    $('#bkY', box).onclick = () => { const keep = { stockNo: F.stockNo, createdAt: F.createdAt, updatedAt: F.updatedAt, statusAt: F.statusAt, rev: F.rev, id: F.id, cover: F.cover, deletedAt: F.deletedAt, isTest: F.isTest }; Object.assign(F, bk.F, keep); Object.assign(P, bk.P); fuel(); modelOther = !!F.model && !known(F.model); trimOther = !!F.trim && !(known(F.model) || []).includes(F.trim); drawAll(); showTab(tab); mark(); $('#bkbox', box).innerHTML = ''; };
    $('#bkN', box).onclick = () => { clearBk(); $('#bkbox', box).innerHTML = ''; };
  }
  drawAll(); showTab('basic');
  // PHOTO STUDIO 메뉴에서 차량을 고르면 사진 단계에서 바로 연다
  if (q?.get('studio')) { showTab('photo'); if (S.media.length) photo.studio(); }
  attachPreview(pvData, () => alive() && box.isConnected);
}
