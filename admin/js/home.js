import { $, html, set, toast, uid, raw } from '../../js/core/util.js';
import { fileUrl } from '../../js/core/firebase.js';
import * as api from './api.js';
import { sizesFrom, single, localUrls } from './image.js';
import { guard, busy, sortable, opts, confirmBox } from './ui.js';
import { HOME_SECTIONS, homeSections } from '../../js/core/model.js';

// 저장은 이 화면에서 다루는 값만 한다
const KEYS = ['brandName', 'logoPath', 'heroTitle', 'heroSub', 'bannerEnabled', 'showFeatured', 'showDealer', 'ctaMode', 'ctaLabel', 'sections'];
export default async function (box, { alive, p = {}, label = 'HOME 화면 관리' }) {
  const part = p.part || 'main', on = k => part === k ? '' : raw('hidden');
  const [all, bs] = await Promise.all([api.getHome(), api.listBanners()]);
  const h = Object.fromEntries(KEYS.map(k => [k, all[k]])), formsOpen = all.formsOpen === true; h.sections = homeSections(all); let banners = bs, removed = [], logo = null, dirty = false;
  guard.dirty = () => dirty && alive() && box.isConnected;
  const sw = (k, l) => html`<label class="sw"><input type="checkbox" data-k="${k}" ${h[k] ? raw('checked') : ''}><i></i><span>${l}</span></label>`;
  set(box, html`<div class="ph"><h1>${label}</h1><div class="ph__btns"><span class="warn" id="dirty" hidden>저장 안 됨</span><a class="btn" href="#/site/preview">미리보기</a><button class="btn btn--main" type="button" id="save">저장</button></div></div>
    <div ${on('main')}><h3>브랜드</h3><div class="grid"><label class="f"><span>브랜드명</span><input data-k="brandName" maxlength="30" value="${h.brandName}"></label><div class="f"><span>브랜드 로고</span><div class="filerow"><span id="logo"></span><label class="btn">이미지 선택<input type="file" accept="image/*" id="logof" class="sr"></label><button class="btn btn--text" type="button" id="logox">로고 지우기</button></div><small class="hint">등록하지 않으면 브랜드명을 글자로 표시합니다. 배경이 투명한 PNG를 권장합니다.</small></div></div>
    <h3>첫 화면 문구</h3><div class="grid"><label class="f"><span>제목</span><input data-k="heroTitle" maxlength="40" value="${h.heroTitle}"></label><label class="f"><span>보조 문구</span><input data-k="heroSub" maxlength="60" value="${h.heroSub}"></label></div>
    <h3>HOME 영역 순서</h3><p class="muted">끌어서 순서를 바꾸고, 꺼 두면 고객 화면에서 보이지 않습니다. 등록된 내용이 없는 영역은 켜 두어도 표시되지 않습니다.</p><div class="seclist" id="secl"></div></div>
    <div ${on('banner')}>${sw('bannerEnabled', '메인 배너 사진 사용')}<p class="muted">공개한 사진이 없으면 기본 화면이 나옵니다. 여러 장이면 부드럽게 전환됩니다.</p>
    <label class="btn">배너 사진 추가<input type="file" accept="image/*" multiple id="bf" class="sr"></label><div class="banners" id="bl"></div></div>
    <div ${on('consult')}><p class="note">온라인 접수는 현재 <b>${formsOpen ? '받는 중' : '꺼짐'}</b>입니다. <a class="link" href="#/settings/data">데이터 연동 설정에서 변경</a>, 전화번호와 카카오톡 링크는 <a class="link" href="#/settings/channels">상담 채널 설정</a>에서 관리합니다.</p><h3>상담 버튼</h3><div class="grid"><label class="f"><span>상담 방식</span><select data-k="ctaMode">${opts({ both: '전화와 카카오톡', phone: '전화만', kakao: '카카오톡만' }, h.ctaMode)}</select><small class="hint">선택한 연락처가 등록되지 않았으면 등록된 연락처로 연결합니다.</small></label><label class="f"><span>버튼 문구</span><input data-k="ctaLabel" maxlength="12" value="${h.ctaLabel}"></label></div></div>`);
  const drawS = () => set($('#secl', box), html`${h.sections.map((s, i) => html`<div class="secrow" data-id="${s.id}"><button type="button" class="bn__drag" aria-label="${HOME_SECTIONS[s.id]} 끌어서 순서 변경">⠿</button><b>${HOME_SECTIONS[s.id]}</b><button type="button" class="icon" data-up="-1" aria-label="위로" ${i ? '' : raw('disabled')}>▲</button><button type="button" class="icon" data-up="1" aria-label="아래로" ${i < h.sections.length - 1 ? '' : raw('disabled')}>▼</button><label class="sw"><input type="checkbox" data-sv ${s.on ? raw('checked') : ''}><i></i><span class="sr">공개</span></label></div>`)}`);
  sortable($('#secl', box), '.secrow', '.bn__drag', ids => { h.sections = ids.map(i => h.sections.find(s => s.id === i)); mark(); drawS(); });
  $('#secl', box).addEventListener('click', e => { const b = e.target.closest('[data-up]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, i = h.sections.findIndex(s => s.id === id), j = i + +b.dataset.up; [h.sections[i], h.sections[j]] = [h.sections[j], h.sections[i]]; mark(); drawS(); $(`#secl [data-id="${id}"] [data-up="${b.dataset.up}"]`, box)?.focus(); });
  const mark = () => { dirty = true; $('#dirty', box).hidden = false; };
  const drawLogo = () => { const u = logo ? URL.createObjectURL(logo) : h.logoPath ? fileUrl(h.logoPath) : ''; set($('#logo', box), u ? html`<img src="${u}" alt="로고" style="max-height:32px">` : html`<span class="muted">없음</span>`); $('#logox', box).hidden = !u; };
  const drawB = () => set($('#bl', box), banners.length ? html`${banners.map(b => html`<div class="bn" data-id="${b.id}"><button type="button" class="bn__drag" aria-label="끌어서 순서 변경">⠿</button><img src="${b.local ? b.local.m : fileUrl(`site/banner_${b.id}_m.jpg`)}" alt=""><label class="sw"><input type="checkbox" data-bv ${b.visible !== false ? raw('checked') : ''}><i></i><span>공개</span></label><button type="button" class="btn btn--bad" data-bx>삭제</button></div>`)}` : html`<p class="muted">등록된 배너 사진이 없습니다.</p>`);
  box.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { h[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; mark(); } if ('sv' in e.target.dataset) { h.sections.find(x => x.id === e.target.closest('[data-id]').dataset.id).on = e.target.checked; mark(); } if ('bv' in e.target.dataset) { banners.find(b => b.id === e.target.closest('[data-id]').dataset.id).visible = e.target.checked; mark(); } });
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
  drawLogo(); drawB(); drawS();
}
