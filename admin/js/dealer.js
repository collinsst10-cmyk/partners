import { $, html, set, toast, safeUrl, readUrl, telHref, raw } from '../../js/core/util.js';
import { fileUrl } from '../../js/core/firebase.js';
import { isListed } from '../../js/core/model.js';
import * as api from './api.js';
import { single } from './image.js';
import { guard, busy, confirmBox } from './ui.js';
import { needs, mark as markField, goTo } from './guide.js';

const G = [
  ['담당 딜러', [['name', '이름', { req: 1 }], ['title', '직함'], ['specialty', '전문 판매 분야'], ['intro', '소개 문구', { area: 1 }]]],
  ['상담', [['phone', '상담 전화번호', { req: 1, type: 'tel' }], ['kakao', '카카오톡 상담 링크', { type: 'url', ph: 'https://open.kakao.com/ 또는 https://pf.kakao.com/' }], ['address', '전시장 주소'], ['hours', '상담 가능 시간']]],
  ['공식 채널', [['youtube', '유튜브', { type: 'url' }], ['instagram', '인스타그램', { type: 'url' }], ['otherSns', '기타 공식 SNS', { type: 'url' }]]],
  ['판매자 정보(법정 게재)', [['company', '소속 매매상사', { req: 1 }], ['companyAddress', '매매상사 주소', { req: 1 }], ['companyPhone', '매매상사 전화번호', { req: 1, type: 'tel' }], ['employeeNo', '종사원증 번호', { req: 1 }], ['bizInfo', '사업자 정보', { ph: '사업자등록번호, 대표자, 자동차매매업 등록번호 등' }], ['adInfo', '기타 광고 표시 정보']]],
];
export default async function (box, { alive, p = {}, label = '딜러 정보 관리' }) {
  const show = p.groups ? p.groups.map(i => G[i]) : G;
  const d = await api.getDealer() || {}; delete d.updatedAt; for (const [, fs] of G) for (const [k, , o = {}] of fs) if (o.type === 'url' && d[k]) d[k] = readUrl(d[k]); let photo = null, dirty = false;
  guard.dirty = () => dirty && alive() && box.isConnected;
  set(box, html`<div class="ph"><div><h1>${label}</h1><p class="muted">HOME, 차량 상세, 상담 영역, 하단 정보에 함께 반영됩니다. 비워 둔 항목은 표시하지 않습니다.</p></div><div class="ph__btns"><span class="warn" id="dirty" hidden>저장 안 됨</span><button class="btn btn--main" type="button" id="save">저장</button></div></div>
    <div class="gbar" id="gbar"></div>
    <div class="f" ${show.includes(G[0]) ? '' : raw('hidden')}><span>프로필 사진</span><div class="filerow"><span id="ph"></span><label class="btn">사진 선택<input type="file" accept="image/*" id="pf" class="sr"></label></div></div>
    ${show.map(([t, fs]) => html`<h3>${t}</h3><div class="grid">${fs.map(([k, l, o = {}]) => html`<label class="f ${o.area ? 'f--w' : ''}"><span>${l}${o.req ? html` <i class="req" title="차량 공개에 필요">*</i>` : ''}</span>${o.area ? html`<textarea data-k="${k}" rows="4">${d[k] || ''}</textarea>` : html`<input data-k="${k}" type="${o.type || 'text'}" value="${d[k] || ''}" placeholder="${o.ph || ''}">`}<small class="hint warn" data-e="${k}"></small></label>`)}</div>`)}
    <p class="muted">* 표시는 차량을 공개할 때 필요한 항목입니다. 전화번호 대신 카카오톡 링크만 등록해도 됩니다.</p>`);
  const mark = () => { dirty = true; $('#dirty', box).hidden = false; guide(); };
  // 차량 공개에 필요한 항목. 전화와 카카오톡은 하나만 있으면 된다
  const req = show.flatMap(([, fs]) => fs).filter(([, , o = {}]) => o.req).map(([k, l]) => ({ key: k, label: k === 'phone' ? '상담 전화번호 또는 카카오톡' : l }));
  const lack = () => req.filter(q => !(q.key === 'phone' ? (d.phone || '').trim() || (d.kakao || '').trim() : (d[q.key] || '').trim()));
  function guide() {
    const g = $('#gbar', box); g.hidden = !req.length; if (!req.length) return;
    const L = lack(), el = k => $(`[data-k="${k}"]`, box), cur = req.find(q => el(q.key) === document.activeElement) || L[0], sig = L.map(q => q.key).join();
    if (g.dataset.sig !== sig) { g.dataset.sig = sig; g.className = `gbar ${L.length ? '' : 'is-done'}`; set(g, html`<p class="gbar__t">${L.length ? html`<b>차량 공개에 필요한 항목</b><span>${req.length}개 중 ${req.length - L.length}개를 입력했습니다. 누르면 입력할 곳으로 이동합니다.</span>` : html`<b class="good">차량 공개에 필요한 항목을 모두 입력했습니다</b><span>저장하면 반영됩니다.</span>`}</p>${needs(L, '남은 항목')}`); }
    for (const q of req) { const miss = L.includes(q); markField(el(q.key), { need: miss, now: q === cur && (miss || el(q.key) === document.activeElement), ok: !miss }); }
  }
  $('#gbar', box).addEventListener('click', e => { const b = e.target.closest('[data-need]'); if (b) goTo($(`[data-k="${b.dataset.need}"]`, box)); });
  box.addEventListener('focusin', guide);
  const pic = () => { const u = photo ? URL.createObjectURL(photo) : d.photoPath ? fileUrl(d.photoPath) : ''; set($('#ph', box), u ? html`<img src="${u}" alt="프로필" class="avatar">` : html`<span class="muted">없음</span>`); };
  box.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { d[k] = e.target.value; $(`[data-e="${k}"]`, box).textContent = ''; mark(); } });
  $('#pf', box).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) try { photo = await single(f, 640); mark(); pic(); } catch (x) { toast(x.message, 'bad'); } };
  $('#save', box).onclick = e => { const btn = e.currentTarget; return (async () => {
    let bad = ''; const err = (k, m) => { $(`[data-e="${k}"]`, box).textContent = m; bad ||= k; };
    for (const [, fs] of show) for (const [k, , o = {}] of fs) { d[k] = (d[k] || '').trim(); if (d[k] && o.type === 'url') { d[k] = readUrl(d[k]); $(`[data-k="${k}"]`, box).value = d[k]; } if (d[k] && o.type === 'url' && !safeUrl(d[k])) err(k, 'https:// 로 시작하는 전체 주소를 입력해 주세요.'); if (d[k] && o.type === 'tel' && !telHref(d[k])) err(k, '전화번호를 확인해 주세요.'); }
    if (d.kakao && safeUrl(d.kakao) && !/(^|\.)kakao\.com$|^kko\.to$/.test(new URL(d.kakao).hostname)) err('kakao', '카카오톡 채널 또는 오픈채팅 링크인지 확인해 주세요.');
    if (bad) { $(`[data-k="${bad}"]`, box).focus(); return toast('입력한 주소나 번호를 확인해 주세요', 'bad'); }
    if (!d.phone && !d.kakao && (await api.listVehicles()).some(isListed) && !await confirmBox('연락 수단이 없습니다', '공개 중인 차량에서 고객이 상담할 수 없게 됩니다. 그래도 저장할까요?', '저장', true)) return;
    await busy(btn, '저장 중', async () => { try { const r = await api.saveDealer(d, photo); if (r.photoPath) d.photoPath = r.photoPath; photo = null; dirty = false; $('#dirty', box).hidden = true; pic(); toast('저장했습니다', 'good'); } catch (x) { console.error(x); toast(api.errText(x), 'bad'); } });
  })(); };
  pic(); guide();
}
