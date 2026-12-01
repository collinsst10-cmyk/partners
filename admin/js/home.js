import { $, html, set, toast, uid, raw } from '../../js/core/util.js';
import { fileUrl } from '../../js/core/firebase.js';
import * as api from './api.js';
import { sizesFrom, single, localUrls } from './image.js';
import { guard, busy, sortable, opts, confirmBox } from './ui.js';

export default async function (box, { alive }) {
  const [h, bs] = await Promise.all([api.getHome(), api.listBanners()]);
  delete h.updatedAt; let banners = bs, removed = [], logo = null, dirty = false;
  guard.dirty = () => dirty && alive() && box.isConnected;
  const sw = (k, l) => html`<label class="sw"><input type="checkbox" data-k="${k}" ${h[k] ? raw('checked') : ''}><i></i><span>${l}</span></label>`;
  set(box, html`<div class="ph"><h1>홈페이지 관리</h1><div class="ph__btns"><span class="warn" id="dirty" hidden>저장 안 됨</span><a class="btn" href="../" target="_blank" rel="noopener">홈페이지 열기</a><button class="btn btn--main" type="button" id="save">저장</button></div></div>
    <h3>브랜드</h3><div class="grid"><label class="f"><span>브랜드명</span><input data-k="brandName" maxlength="30" value="${h.brandName}"></label><div class="f"><span>브랜드 로고</span><div class="filerow"><span id="logo"></span><label class="btn">이미지 선택<input type="file" accept="image/*" id="logof" class="sr"></label><button class="btn btn--text" type="button" id="logox">로고 지우기</button></div><small class="hint">등록하지 않으면 브랜드명을 글자로 표시합니다. 배경이 투명한 PNG를 권장합니다.</small></div></div>
    <h3>메인 배너</h3>${sw('bannerEnabled', '메인 배너 사진 사용')}<p class="muted">공개한 사진이 없으면 기본 화면이 나옵니다. 여러 장이면 부드럽게 전환됩니다.</p>
    <div class="grid"><label class="f"><span>배너 제목</span><input data-k="heroTitle" maxlength="40" value="${h.heroTitle}"></label><label class="f"><span>배너 보조 문구</span><input data-k="heroSub" maxlength="60" value="${h.heroSub}"></label></div>
    <label class="btn">배너 사진 추가<input type="file" accept="image/*" multiple id="bf" class="sr"></label><div class="banners" id="bl"></div>
    <h3>노출 영역</h3><div class="sws">${sw('showFeatured', '추천 차량 영역')}${sw('showDealer', '딜러 소개 영역')}</div>
    <h3>상담 버튼</h3><div class="grid"><label class="f"><span>상담 방식</span><select data-k="ctaMode">${opts({ both: '전화와 카카오톡', phone: '전화만', kakao: '카카오톡만' }, h.ctaMode)}</select><small class="hint">선택한 연락처가 등록되지 않았으면 등록된 연락처로 연결합니다.</small></label><label class="f"><span>버튼 문구</span><input data-k="ctaLabel" maxlength="12" value="${h.ctaLabel}"></label></div>`);
  const mark = () => { dirty = true; $('#dirty', box).hidden = false; };
  const drawLogo = () => { const u = logo ? URL.createObjectURL(logo) : h.logoPath ? fileUrl(h.logoPath) : ''; set($('#logo', box), u ? html`<img src="${u}" alt="로고" style="max-height:32px">` : html`<span class="muted">없음</span>`); $('#logox', box).hidden = !u; };
  const drawB = () => set($('#bl', box), banners.length ? html`${banners.map(b => html`<div class="bn" data-id="${b.id}"><button type="button" class="bn__drag" aria-label="끌어서 순서 변경">⠿</button><img src="${b.local ? b.local.m : fileUrl(`site/banner_${b.id}_m.jpg`)}" alt=""><label class="sw"><input type="checkbox" data-bv ${b.visible !== false ? raw('checked') : ''}><i></i><span>공개</span></label><button type="button" class="btn btn--bad" data-bx>삭제</button></div>`)}` : html`<p class="muted">등록된 배너 사진이 없습니다.</p>`);
  box.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { h[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; mark(); } if ('bv' in e.target.dataset) { banners.find(b => b.id === e.target.closest('[data-id]').dataset.id).visible = e.target.checked; mark(); } });
  box.addEventListener('click', async e => { const x = e.target.closest('[data-bx]'); if (!x || !await confirmBox('배너 삭제', '이 배너 사진을 삭제할까요? 저장할 때 반영됩니다.', '삭제', true)) return; const id = x.closest('[data-id]').dataset.id, b = banners.find(z => z.id === id); banners = banners.filter(z => z !== b); if (!b.blobs) removed.push(id); mark(); drawB(); });
  sortable($('#bl', box), '.bn', '.bn__drag', ids => { banners = ids.map(i => banners.find(b => b.id === i)); mark(); drawB(); });
  $('#bf', box).onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) try { const r = await sizesFrom(f, { m: 1080, l: 2048 }); banners.push({ id: uid(), visible: true, blobs: r.blobs, local: localUrls(r.blobs) }); mark(); drawB(); } catch (x) { toast(x.message, 'bad'); } };
  $('#logof', box).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { logo = await single(f, 480, f.type === 'image/png' || f.type === 'image/webp'); mark(); drawLogo(); } catch (x) { toast(x.message, 'bad'); } };
  $('#logox', box).onclick = () => { logo = null; h.logoPath = ''; mark(); drawLogo(); };
  $('#save', box).onclick = e => busy(e.currentTarget, '저장 중', async () => {
    h.brandName = h.brandName.trim() || 'PARTNERS'; h.ctaLabel = h.ctaLabel.trim() || '구매 상담';
    try { Object.assign(h, await api.saveHome(h, logo)); delete h.updatedAt; logo = null; await api.saveBanners(banners, removed); banners.forEach(b => { delete b.blobs; }); removed = []; dirty = false; $('#dirty', box).hidden = true; drawLogo(); toast('저장했습니다. 홈페이지에 반영됩니다', 'good'); }
    catch (x) { console.error(x); toast(api.errText(x), 'bad'); }
  });
  drawLogo(); drawB();
}
