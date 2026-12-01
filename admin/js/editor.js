import { $, $$, html, set, raw, uid, clone, getPath, setPath, num, toast, copyText } from '../../js/core/util.js';
import { newVehicle, newPrivate, STATUS, TESLA, PHOTO_CATS, HISTORY, HV, HW, AP, YN, LIEN, SALETYPE, PURPOSES, VIDEO_KIND, fullName, basicProblems, publishProblems, priceWarning, canFeature } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { sizesFrom, localUrls, decode, draw as drawTo } from './image.js';
import { guard, modal, confirmBox, sortable, hydrate, opts, busy, previewFrame, openPreview, deviceSeg } from './ui.js';
import { publicLink, confirmStatus } from './vehicles.js';

const TABS = { basic: '기본 정보', photo: '차량 사진', cond: '상태 및 옵션', sale: '판매 설정' };
const OTHER = '__other';

/* 입력 요소: data-k 경로로 폼 상태와 연결된다 */
const inp = (k, label, v, o = {}) => html`<label class="f ${o.cls || ''}"><span>${label}${o.req ? html` <i class="req" title="필수">*</i>` : ''}</span>${o.unit ? html`<span class="unit"><input data-k="${k}" data-t="${o.t || ''}" value="${v ?? ''}" inputmode="${o.mode || 'text'}" placeholder="${o.ph || ''}"><i>${o.unit}</i></span>` : html`<input data-k="${k}" data-t="${o.t || ''}" type="${o.type || 'text'}" value="${v ?? ''}" inputmode="${o.mode || 'text'}" placeholder="${o.ph || ''}" ${o.list ? raw(`list="${o.list}"`) : ''}>`}${o.hint ? html`<small class="hint">${o.hint}</small>` : ''}</label>`;
const area = (k, label, v, ph = '', rows = 3) => html`<label class="f f--w"><span>${label}</span><textarea data-k="${k}" rows="${rows}" placeholder="${ph}">${v ?? ''}</textarea></label>`;
const sel = (k, label, o, v, hint) => html`<label class="f"><span>${label}</span><select data-k="${k}">${opts(o, v)}</select>${hint ? html`<small class="hint">${hint}</small>` : ''}</label>`;

export default async function (box, { id, alive }) {
  const isNewPage = !id;
  let x = id ? await api.loadVehicle(id) : null;
  if (id && !x) { set(box, html`<div class="note note--bad"><b>차량을 찾을 수 없습니다</b><p>삭제된 차량일 수 있습니다.</p><a class="btn" href="#/vehicles">목록으로</a></div>`); return; }
  let isNew = isNewPage, savedPrice = x?.vehicle?.price; const vid = id || uid();
  const F = x ? x.vehicle : newVehicle(), P = x ? x.priv : newPrivate();
  let media = x ? x.media : [], removed = [], baseRev = F.rev || 0, featured = !!x?.featured, dirty = false, saving = false, adding = 0, tab = 'basic';
  const orig = { published: F.published, status: F.status };
  const [dealer, home] = await Promise.all([api.dealerWithUrl(), api.getHome()]);

  /* 입력 중 사고에 대비한 이 기기 백업(글자 입력만, 사진 제외) */
  const BK = 'editor:' + (id || 'new');
  let bk = null; try { bk = JSON.parse(localStorage.getItem(BK) || 'null'); } catch {}
  let bT; const backup = () => { clearTimeout(bT); bT = setTimeout(() => { try { localStorage.setItem(BK, JSON.stringify({ at: Date.now(), rev: baseRev, F: { ...F, createdAt: null, updatedAt: null, statusAt: null }, P })); } catch {} }, 500); };
  const clearBk = () => { clearTimeout(bT); try { localStorage.removeItem(BK); } catch {} };
  const mark = () => { dirty = true; backup(); $('#dirty', box).hidden = false; pv?.update(); };
  guard.dirty = () => (dirty || adding > 0) && alive() && box.isConnected;

  const known = m => F.make === 'Tesla' && TESLA[m];
  const modelSel = () => F.make !== 'Tesla' ? '' : !F.model ? '' : known(F.model) ? F.model : OTHER;
  let trimOther = !!F.trim && !(known(F.model) || []).includes(F.trim), modelOther = !!F.model && !known(F.model);

  function basicTab() {
    const tesla = F.make === 'Tesla';
    return html`<div class="grid">
      <label class="f"><span>차량 관리번호</span><input value="${F.stockNo || '저장할 때 자동으로 부여됩니다'}" disabled></label>
      <label class="f"><span>제조사</span><select id="make">${opts({ Tesla: 'Tesla', [OTHER]: '기타(직접 입력)' }, tesla ? 'Tesla' : OTHER)}</select></label>
      ${tesla ? '' : inp('make', '제조사 이름', F.make, { req: 1 })}
      ${tesla ? html`<label class="f"><span>모델명 <i class="req">*</i></span><select id="model">${opts({ '': '선택', ...Object.fromEntries(Object.keys(TESLA).map(m => [m, m])), [OTHER]: '기타(직접 입력)' }, modelOther ? OTHER : modelSel())}</select></label>` : ''}
      ${!tesla || modelOther ? inp('model', tesla ? '모델명 직접 입력' : '모델명', F.model, { req: 1 }) : ''}
      ${known(F.model) ? html`<label class="f"><span>세부 등급 <i class="req">*</i></span><select id="trim">${opts({ '': '선택', ...Object.fromEntries(TESLA[F.model].map(t => [t, t])), [OTHER]: '기타(직접 입력)' }, trimOther ? OTHER : F.trim)}</select></label>` : ''}
      ${!known(F.model) || trimOther ? inp('trim', known(F.model) ? '등급 직접 입력' : '세부 등급', F.trim, { req: 1 }) : ''}
      ${inp('year', '연식', F.year, { t: 'int', mode: 'numeric', unit: '년', ph: '2023', req: 1 })}
      ${inp('firstReg', '최초 등록일', F.firstReg, { type: 'date' })}
      ${inp('km', '주행거리', F.km, { t: 'int', mode: 'numeric', unit: 'km', req: 1 })}
      ${inp('price', '판매 가격', F.price, { t: 'int', mode: 'numeric', unit: '만원', req: 1, hint: ' ' })}
      ${sel('fuel', '연료 유형', ['전기', '하이브리드', '플러그인 하이브리드', '가솔린', '디젤', 'LPG', '수소', '기타'], F.fuel)}
      ${sel('drive', '구동 방식', { '': '선택', '후륜(RWD)': '후륜(RWD)', '사륜(AWD)': '사륜(AWD)', '전륜(FWD)': '전륜(FWD)' }, F.drive)}
      ${inp('extColor', '외장 색상', F.extColor)}${inp('intColor', '내장 색상', F.intColor)}
      <label class="f"><span>차량번호</span><input data-p="plate" value="${P.plate}" autocomplete="off"><small class="hint">관리자 전용으로 저장됩니다. 고객 화면 표시는 판매 설정에서 정합니다.</small></label>
    </div>`;
  }
  function photoTab() {
    return html`<div class="drop" id="drop"><p>사진을 끌어다 놓거나 선택하세요</p><div><label class="btn btn--main">사진 선택<input type="file" id="files" accept="image/*" multiple class="sr"></label><label class="btn">카메라<input type="file" id="cam" accept="image/*" capture="environment" class="sr"></label></div><p class="muted" id="prog" role="status"></p></div>
      <p class="muted">첫 번째 사진이 대표 사진이며, 이 순서 그대로 고객 화면에 나옵니다. 색이나 흠집을 바꾸는 보정은 하지 않고 크기만 최적화하며, 촬영 위치 정보는 지웁니다.</p>
      <div class="phead"><b id="pcount"></b><button class="btn" type="button" id="chkall">번호판·얼굴 모두 확인함</button></div>
      <div class="photos" id="photos"></div>
      <h3>차량 영상</h3><div class="grid">${inp('videoUrl', '유튜브 영상 링크', F.videoUrl, { type: 'url', ph: 'https://' })}${inp('videoTitle', '영상 제목', F.videoTitle)}${sel('videoKind', '영상 구분', VIDEO_KIND, F.videoKind)}</div>`;
  }
  function condTab() {
    const c = F.condition, e = F.ev, t = F.tesla;
    return html`<p class="note">확인하지 않은 항목은 ‘미확인’으로 두세요. 고객 화면에도 미확인으로 표시됩니다.</p>
      <h3>차량 이력</h3><div class="hgrid">${Object.entries(HISTORY).map(([k, n]) => html`<div class="hrow"><b>${n}</b><select data-k="condition.${k}.v" aria-label="${n}">${opts(HV, c[k].v)}</select><input data-k="condition.${k}.note" value="${c[k].note}" placeholder="내용 (선택)" aria-label="${n} 내용"></div>`)}</div>
      <h3>차량 상태</h3><div class="grid">${area('condition.maintenance', '정비 이력', c.maintenance)}${area('condition.exterior', '외관 상태', c.exterior)}${area('condition.interior', '실내 상태', c.interior)}${area('condition.options', '주요 옵션', c.options, '쉼표나 줄바꿈으로 구분')}${area('condition.features', '차량 특이사항', c.features)}${area('condition.flaws', '실제 차량의 단점 및 사용 흔적', c.flaws)}</div>
      <div id="evBox" ${F.fuel === '전기' ? '' : raw('hidden')}><h3>전기차 정보</h3><div class="grid">${inp('ev.soh', '배터리 건강도(SOH)', e.soh, { t: 'num', mode: 'decimal', unit: '%', hint: '진단으로 확인한 값만 입력하세요. 비워 두면 미확인입니다.' })}${inp('ev.sohDate', '배터리 진단 일자', e.sohDate, { type: 'date' })}${inp('ev.sohMethod', '배터리 진단 방법', e.sohMethod)}${inp('ev.warranty', '배터리 관련 보증 정보', e.warranty)}${area('ev.charging', '충전 관련 특이사항', e.charging, '', 2)}</div></div>
      <div id="tsBox" ${F.make === 'Tesla' ? '' : raw('hidden')}><h3>테슬라 정보</h3><div class="grid">${sel('tesla.hw', '주행 보조 하드웨어', HW, t.hw, '차량 화면에서 확인한 경우에만 선택')}${inp('tesla.hwNote', '하드웨어 참고', t.hwNote)}${sel('tesla.ap', '오토파일럿 등급', AP, t.ap)}${sel('tesla.applied', '차량에 실제 적용되어 있음', YN, t.applied)}${sel('tesla.transfer', '소프트웨어 이전 가능', YN, t.transfer)}${inp('tesla.note', '소프트웨어 옵션 참고', t.note)}</div></div>`;
  }
  function saleTab() {
    const l = F.legal;
    return html`<h3>판매와 공개</h3><div class="grid">${inp('price', '판매 가격', F.price, { t: 'int', mode: 'numeric', unit: '만원', hint: ' ' })}
      <label class="f"><span>판매 상태</span><select id="status">${opts(STATUS, F.status)}</select></label></div>
      <div class="pub"><label class="sw"><input type="checkbox" id="pub" ${F.published ? raw('checked') : ''}><i></i><span>고객용 홈페이지 공개</span></label><label class="sw"><input type="checkbox" id="feat" ${featured ? raw('checked') : ''}><i></i><span>HOME 추천 차량</span></label><label class="sw"><input type="checkbox" data-k="arrival" data-t="bool" ${F.arrival ? raw('checked') : ''}><i></i><span>신규 입고 표시 (등록 후 30일까지)</span></label><span id="dropBox"></span><div id="pubinfo" aria-live="polite"></div></div>
      <h3>소개</h3><div class="grid">${area('intro', '차량 소개 문구', F.intro)}${area('dealerNote', '이 차량을 추천하는 이유 (담당 딜러)', F.dealerNote, '첫 줄은 차량 목록에도 나옵니다')}${area('publicNotes', '고객에게 공개할 특이사항', F.publicNotes)}</div>
      <h3>구매 목적</h3><p class="muted">이 차량에 실제로 맞는 목적만 고르세요. 고객은 목적별로 차량을 찾을 수 있습니다.</p><div class="chks">${Object.entries(PURPOSES).map(([k, [n]]) => html`<label class="chk"><input type="checkbox" data-purpose="${k}" ${F.purposes.includes(k) ? raw('checked') : ''}> ${n}</label>`)}</div>
      <h3>관련 추천 차량</h3><p class="muted">지정한 차량이 상세 화면 아래에 먼저 나오고, 나머지는 같은 모델과 비슷한 가격의 차량으로 채웁니다.</p><div id="rel"></div>
      <h3>차량가 외 별도 비용</h3><div id="fees"></div><button class="btn" type="button" id="addfee">비용 추가</button>
      <h3>법정 게재 정보</h3><p class="muted">인터넷 중고차 광고에 필요한 항목입니다. 고객 화면 하단 ‘차량 이력 및 판매자 정보’에 표시됩니다.</p>
      <label class="sw"><input type="checkbox" data-k="legal.showPlate" data-t="bool" ${l.showPlate ? raw('checked') : ''}><i></i><span>차량번호를 고객 화면에 표시 (공개 필수, 판매 완료 시 자동 중단)</span></label>
      <div class="grid">${sel('legal.lien', '압류·저당', LIEN, l.lien)}${inp('legal.lienNote', '압류·저당 내용', l.lienNote)}${inp('legal.presentationNo', '제시신고번호', l.presentationNo)}${inp('legal.inspectionNo', '성능·상태점검기록부 번호', l.inspectionNo)}${inp('legal.inspectionUrl', '성능·상태점검기록부 링크', l.inspectionUrl, { type: 'url', ph: 'https://' })}${sel('legal.saleType', '매매 유형', SALETYPE, l.saleType)}${inp('legal.saleTypeNote', '매매 유형 참고(알선 시 소유 업체 등)', l.saleTypeNote)}</div>
      <h3>관리자 전용</h3><div class="grid"><label class="f f--w"><span>관리자 메모</span><textarea data-p="memo" rows="4">${P.memo}</textarea><small class="hint">별도의 비공개 문서에 저장되며 고객은 접근할 수 없습니다.</small></label></div>`;
  }

  set(box, html`<div class="ph ph--ed"><div><a class="backlink" href="#/vehicles">보유 차량</a><h1 id="edt"></h1></div>
      <div class="ph__btns"><span id="dirty" class="warn" hidden>저장 안 됨</span><button class="btn" type="button" id="pvbtn">크게 미리보기</button><button class="btn" type="button" id="copy" hidden>링크 복사</button><button class="btn" type="button" id="draft">임시 저장</button><button class="btn btn--main" type="button" id="save"></button></div></div>
    <div id="bkbox"></div>
    <div class="ed"><div class="ed__form"><div class="tabs tabs--ed" role="tablist">${Object.entries(TABS).map(([k, l]) => html`<button type="button" role="tab" id="t-${k}" aria-controls="p-${k}" data-tab="${k}">${l}</button>`)}</div>
      ${Object.keys(TABS).map(k => html`<section class="panel" role="tabpanel" id="p-${k}" aria-labelledby="t-${k}"></section>`)}</div>
      <aside class="ed__pv">${deviceSeg()}<div id="pv"></div></aside></div>`);

  const draw = { basic: () => set($('#p-basic', box), basicTab()), photo: () => { set($('#p-photo', box), photoTab()); bindPhotos(); }, cond: () => set($('#p-cond', box), condTab()), sale: () => { set($('#p-sale', box), saleTab()); fees(); dropBox(); related(); pubInfo(); hint(); } };
  const drawAll = () => { Object.values(draw).forEach(f => f()); head(); hint(); };
  function head() {
    $('#edt', box).textContent = isNew ? '신규 차량 등록' : fullName(F);
    $('#save', box).textContent = F.stage === 'draft' ? '등록 완료' : '저장';
    $('#draft', box).hidden = F.stage !== 'draft';
    $('#copy', box).hidden = isNew;
  }
  function showTab(t, focus) { tab = t; for (const k in TABS) { $(`#p-${k}`, box).hidden = k !== t; $(`#t-${k}`, box).setAttribute('aria-selected', k === t); $(`#t-${k}`, box).tabIndex = k === t ? 0 : -1; } if (t === 'sale') pubInfo(); if (focus) $(`#t-${t}`, box).focus(); }
  function hint() { $$('[data-k=price]', box).forEach(i => { if (i !== document.activeElement) i.value = F.price ?? ''; const w = priceWarning(F.price), h = i.closest('.f').querySelector('.hint'); h.textContent = w || (F.price ? `${num(F.price * 10000)}원` : '만원 단위로 입력합니다 (예: 3980)'); h.classList.toggle('warn', !!w); }); }
  const problems = () => publishProblems(F, dealer, media, P);
  function pubInfo() {
    const el = $('#pubinfo', box); if (!el) return; const p = problems(), on = F.published;
    set(el, p.length ? html`<p class="${on ? 'warn' : 'muted'}">공개하려면 다음 항목이 필요합니다.</p><ul class="need">${p.map(q => html`<li><button type="button" data-go="${q.tab}">${q.label}</button></li>`)}</ul>`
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
  const src = (m, z = 's') => m.local ? html`src="${m.local[z]}"` : html`data-path="${mediaPath(vid, m.id, z)}"`;
  function photos() {
    const el = $('#photos', box);
    $('#pcount', box).textContent = `사진 ${media.length}장`; $('#chkall', box).hidden = !media.length || media.every(m => m.checked);
    set(el, media.length ? html`${media.map((m, i) => photoItem(m, i))}` : html`<p class="muted">등록된 사진이 없습니다.</p>`);
    hydrate(el); pubInfo();
  }
  function photoItem(m, i) {
    return html`<figure class="ph-i ${m.checked ? '' : 'is-unchecked'}" data-id="${m.id}">
      <div class="ph-i__img"><button type="button" class="ph-i__zoom" data-pa="zoom" aria-label="사진 ${i + 1} 확대"><img ${src(m)} alt="" draggable="false"></button><button type="button" class="ph-i__drag" data-pa="drag" aria-label="끌어서 순서 변경">⠿</button>${i === 0 ? html`<b class="ph-i__cover">대표</b>` : ''}</div>
      <figcaption><select data-mk="category" aria-label="사진 분류">${opts(PHOTO_CATS, m.category)}</select><select data-mk="actual" aria-label="사진 구분">${opts({ true: '실제 차량', false: '예시·홍보 이미지' }, m.actual)}</select>
        <label class="chk"><input type="checkbox" data-mk="checked" ${m.checked ? raw('checked') : ''}> 번호판·얼굴 확인함</label>
        <div class="ph-i__b"><button type="button" data-pa="prev" aria-label="앞으로" ${i ? '' : raw('disabled')}>◀</button><button type="button" data-pa="next" aria-label="뒤로" ${i < media.length - 1 ? '' : raw('disabled')}>▶</button><button type="button" data-pa="cover" ${i ? '' : raw('disabled')}>대표</button><button type="button" data-pa="mask">가리기</button><button type="button" data-pa="del" class="bad">삭제</button></div></figcaption></figure>`;
  }
  async function addFiles(files) {
    const list = [...files].filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)); if (!list.length) return;
    adding += list.length; let done = 0; const prog = $('#prog', box); $('#save', box).disabled = $('#draft', box).disabled = true;
    for (const f of list) {
      prog.textContent = `사진 준비 중 ${done + 1} / ${list.length}`;
      try { const r = await sizesFrom(f); media.push({ id: uid(), category: media.length ? '기타' : '외관 전면', actual: true, checked: false, w: r.w, h: r.h, blobs: r.blobs, local: localUrls(r.blobs) }); photos(); mark(); }
      catch (e) { console.error(e); toast(e.message, 'bad'); }
      done++; adding--;
    }
    prog.textContent = adding ? '' : `${done}장을 추가했습니다. 저장해야 서버에 올라갑니다.`;
    if (!adding) $('#save', box).disabled = $('#draft', box).disabled = false;
  }
  function bindPhotos() {
    const drop = $('#drop', box);
    for (const s of ['#files', '#cam']) $(s, box).onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('is-over'); }; drop.ondragleave = () => drop.classList.remove('is-over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('is-over'); addFiles(e.dataTransfer.files); };
    $('#chkall', box).onclick = async () => { if (await confirmBox('개인정보 확인', '모든 사진에서 번호판, 타인의 얼굴 등 개인정보를 확인하거나 가렸나요?', '모두 확인함')) { media.forEach(m => { m.checked = true; }); photos(); mark(); } };
    sortable($('#photos', box), '.ph-i', '.ph-i__drag', ids => { const before = media.map(m => m.id).join(); media = ids.map(i => media.find(m => m.id === i)); if (media.map(m => m.id).join() !== before) mark(); photos(); });
    photos();
  }
  const drop1 = m => { media = media.filter(x => x !== m); if (!m.blobs) removed.push(m.id); };
  async function photoAct(a, m) {
    const i = media.indexOf(m);
    if (a === 'zoom') { const d = modal(html`<button class="icon zoomx" data-close type="button" aria-label="닫기">✕</button><img ${src(m, 'l')} alt="">`, 'zoom'); hydrate(d); return; }
    if (a === 'mask') return maskBox(m);
    if (a === 'prev' && i > 0) [media[i - 1], media[i]] = [media[i], media[i - 1]];
    else if (a === 'next' && i < media.length - 1) [media[i + 1], media[i]] = [media[i], media[i + 1]];
    else if (a === 'cover') { media.splice(i, 1); media.unshift(m); }
    else if (a === 'del') { if (!await confirmBox('사진 삭제', '이 사진을 삭제할까요? 저장할 때 서버에서도 지워집니다.', '삭제', true)) return; drop1(m); }
    else return;
    photos(); mark();
  }
  // 번호판·얼굴 가리기: 영역을 끌어 지정하면 단색으로 덮은 새 사진을 만든다
  async function maskBox(m) {
    let img;
    try { const b = m.blobs ? m.blobs.l : await (await fetch(await api.adminUrl(mediaPath(vid, m.id, 'l')))).blob(); img = await decode(b); }
    catch (e) { console.error(e); return toast('저장된 사진을 편집용으로 불러오지 못했습니다. 원본 사진을 다시 추가한 뒤 가려 주세요.', 'bad'); }
    const c = drawTo(img, 2048), base = drawTo(img, 2048), x = c.getContext('2d'); let rects = [], cur = null;
    const d = modal(html`<div class="mask"><p>가릴 부분을 끌어서 지정하세요.</p><div class="mask__c"></div><div class="modal__btns"><button class="btn" type="button" data-u>되돌리기</button><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-ok>적용</button></div></div>`, 'modal--lg');
    $('.mask__c', d).append(c);
    const paint = () => { x.drawImage(base, 0, 0); x.fillStyle = '#202225'; for (const r of cur ? [...rects, cur] : rects) x.fillRect(Math.min(r.x, r.x + r.w), Math.min(r.y, r.y + r.h), Math.abs(r.w), Math.abs(r.h)); };
    const pos = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); const [px, py] = pos(e); cur = { x: px, y: py, w: 0, h: 0 }; };
    c.onpointermove = e => { if (!cur) return; const [px, py] = pos(e); cur.w = px - cur.x; cur.h = py - cur.y; paint(); };
    c.onpointerup = c.onpointercancel = () => { if (cur && Math.abs(cur.w) > 4 && Math.abs(cur.h) > 4) rects.push(cur); cur = null; paint(); };
    $('[data-u]', d).onclick = () => { rects.pop(); paint(); };
    $('[data-ok]', d).onclick = async () => {
      if (!rects.length) return d.close();
      const r = await sizesFrom(c), n = { ...m, id: uid(), blobs: r.blobs, local: localUrls(r.blobs), w: r.w, h: r.h }, i = media.indexOf(m);
      drop1(m); media.splice(i, 0, n); photos(); mark(); d.close();
    };
  }

  /* ---------- 저장 ---------- */
  async function save(asDraft) {
    if (saving || adding) return;
    const prevStage = F.stage;
    if (!asDraft) {
      const p = basicProblems(F); if (p.length) { showTab(p[0].tab); toast(`필수 항목을 입력해 주세요: ${p.map(q => q.label).join(', ')}`, 'bad'); return; }
      F.stage = 'complete';
    }
    if (asDraft && F.published) { toast('임시 저장 차량은 공개할 수 없습니다. 등록 완료로 저장해 주세요.', 'bad'); return; }
    if (F.published) { const p = problems(); if (p.length) { F.stage = prevStage; showTab(p[0].tab === 'dealer' ? 'sale' : p[0].tab); pubInfo(); toast(`공개에 필요한 항목이 부족합니다: ${p.map(q => q.label).join(', ')}`, 'bad'); return; } }
    const w = priceWarning(F.price);
    if (w && F.price !== savedPrice && !await confirmBox('가격을 확인해 주세요', `${num(F.price)}만원 (${num(F.price * 10000)}원). ${w}`, '이 가격으로 저장')) { F.stage = prevStage; return; }
    if (F.published && !orig.published && !await confirmBox('홈페이지에 공개', '저장하면 누구나 이 차량을 볼 수 있습니다. 미리보기로 확인하셨나요?', '공개하고 저장')) { F.stage = prevStage; return; }
    saving = true; const btn = $(asDraft ? '#draft' : '#save', box);
    try {
      const snapshot = clone({ ...F, createdAt: null, updatedAt: null, statusAt: null });
      const r = await busy(btn, '저장 중', () => api.saveVehicle({ id: vid, isNew, data: snapshot, priv: clone(P), media, removed, baseRev, featuredWish: featured }, (a, b) => { btn.textContent = `사진 저장 ${a} / ${b}`; }));
      applySaved(r); toast(asDraft ? '임시 저장했습니다' : F.published ? '저장했습니다. 고객용 홈페이지에 반영됩니다' : '저장했습니다', 'good');
      if (isNewPage) { location.hash = `#/vehicles/${vid}`; return; }
    } catch (e) {
      console.error(e);
      if (e.saved) { applySaved(e.saved); F.published = orig.published = false; mark(); toast(`차량은 비공개로 저장했지만 공개하지 못했습니다. ${api.errText(e)}`, 'bad'); }
      else { F.stage = prevStage; toast(api.errText(e), 'bad'); }
    } finally { saving = false; head(); pubInfo(); }
  }
  function applySaved(r) {
    isNew = false; baseRev = r.rev; F.stockNo = r.stockNo; removed = []; savedPrice = F.price; F.priceWas = r.priceWas; F.showDrop = r.showDrop; dropBox();
    media.forEach(m => { delete m.blobs; });
    orig.published = F.published; orig.status = F.status; dirty = false;
    $('#dirty', box).hidden = true; clearBk(); head();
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
    if (el.id === 'make') { F.make = el.value === OTHER ? '' : 'Tesla'; F.model = F.trim = ''; modelOther = trimOther = false; draw.basic(); hint(); $('#tsBox', box).hidden = F.make !== 'Tesla'; mark(); }
    if (el.id === 'model') { modelOther = el.value === OTHER; F.model = modelOther ? '' : el.value; F.trim = ''; trimOther = false; draw.basic(); hint(); head(); $(modelOther ? '[data-k=model]' : '#trim', box)?.focus(); mark(); }
    if (el.id === 'trim') { trimOther = el.value === OTHER; F.trim = trimOther ? '' : el.value; draw.basic(); hint(); head(); if (trimOther) $('[data-k=trim]', box)?.focus(); mark(); }
    if (el.id === 'status') { if (await confirmStatus({ ...F, published: F.published }, el.value)) { F.status = el.value; if (F.status === 'preparing') { F.published = false; $('#pub', box).checked = false; } if (F.status === 'sold') { featured = false; $('#feat', box).checked = false; } mark(); } else el.value = F.status; pubInfo(); }
    if (el.dataset.purpose) { F.purposes = Object.keys(PURPOSES).filter(k => k === el.dataset.purpose ? el.checked : F.purposes.includes(k)); mark(); }
    if (el.id === 'reladd' && el.value) { F.related.push(el.value); related(); mark(); }
    if (el.id === 'pub') { F.published = el.checked; mark(); pubInfo(); }
    if (el.id === 'feat') { featured = el.checked; mark(); pubInfo(); }
    const mk = el.dataset.mk; if (mk) { const m = media.find(z => z.id === el.closest('[data-id]').dataset.id); m[mk] = mk === 'checked' ? el.checked : mk === 'actual' ? el.value === 'true' : el.value; if (mk === 'checked') photos(); else pubInfo(); mark(); }
  });
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) return showTab(t.dataset.tab);
    const g = e.target.closest('[data-go]'); if (g) { if (g.dataset.go === 'dealer') { location.hash = '#/dealer'; return; } return showTab(g.dataset.go, true); }
    const pa = e.target.closest('[data-pa]'); if (pa) return photoAct(pa.dataset.pa, media.find(m => m.id === pa.closest('[data-id]').dataset.id));
    const df = e.target.closest('[data-delfee]'); if (df) { F.fees.splice(+df.dataset.delfee, 1); fees(); mark(); }
    const dr = e.target.closest('[data-delrel]'); if (dr) { F.related = F.related.filter(i => i !== dr.dataset.delrel); related(); mark(); }
    if (e.target.id === 'addfee') { F.fees.push({ name: '', amount: null }); fees(); $$('#fees [data-n=name]', box).at(-1).focus(); mark(); }
  });
  $('.tabs--ed', box).addEventListener('keydown', e => { const k = Object.keys(TABS), i = k.indexOf(tab), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); showTab(k[(i + d + k.length) % k.length], true); } });
  $('#save', box).onclick = () => save(false); $('#draft', box).onclick = () => save(true);
  $('#copy', box).onclick = async () => toast(await copyText(publicLink(vid)) ? (orig.published ? '고객용 링크를 복사했습니다' : '링크를 복사했습니다. 공개 전까지 고객은 볼 수 없습니다') : publicLink(vid));
  const pvData = async () => ({ vehicle: { ...F, updatedAt: null, createdAt: null, statusAt: null, deletedAt: null, legal: { ...F.legal, plate: F.legal.showPlate ? P.plate : '' } }, media: await api.mediaWithUrls(vid, media.map(({ blobs, ...m }) => m)), dealer, home });
  $('#pvbtn', box).onclick = () => openPreview('고객 화면 미리보기', pvData);
  let pv = null;
  if (bk && (isNew || bk.rev === baseRev)) {
    set($('#bkbox', box), html`<div class="note"><b>저장하지 않은 입력 내용이 있습니다</b><p>${new Date(bk.at).toLocaleString('ko-KR')}에 이 기기에서 작성한 내용입니다. 사진은 포함되지 않습니다.</p><button class="btn btn--main" type="button" id="bkY">불러오기</button> <button class="btn" type="button" id="bkN">삭제</button></div>`);
    $('#bkY', box).onclick = () => { const keep = { stockNo: F.stockNo, createdAt: F.createdAt, updatedAt: F.updatedAt, statusAt: F.statusAt, rev: F.rev, id: F.id, cover: F.cover, deletedAt: F.deletedAt, isTest: F.isTest }; Object.assign(F, bk.F, keep); Object.assign(P, bk.P); modelOther = !!F.model && !known(F.model); trimOther = !!F.trim && !(known(F.model) || []).includes(F.trim); drawAll(); showTab(tab); mark(); $('#bkbox', box).innerHTML = ''; };
    $('#bkN', box).onclick = () => { clearBk(); $('#bkbox', box).innerHTML = ''; };
  }
  drawAll(); showTab('basic');
  // PC에서는 옆에 미리보기를 함께 띄운다
  if (matchMedia('(min-width:1320px)').matches) setTimeout(() => { if (!alive()) return; pv = previewFrame($('#pv', box), $('.ed__pv .seg', box), pvData, { mode: 'phone', fill: true }); }, 50);
}
