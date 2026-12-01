// 고객용 차량 상세. 관리자 미리보기도 이 컴포넌트를 그대로 쓴다.
import { html, raw, set, $, $$, num, man, km, safeUrl, telHref, dateText, copyText, toast } from './util.js';
import { STATUS, HISTORY, HV, HW, AP, YN, LIEN, SALETYPE, fullName } from './model.js';
import { openViewer } from './viewer.js';

const para = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
const lines = t => String(t || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
const row = (k, v, cls = '') => v === '' || v == null ? '' : html`<div class="${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
const unk = v => v === 'unknown';

export function contactLinks(dealer, home = {}) {
  const d = dealer || {}, mode = home.ctaMode || 'both';
  let tel = telHref(d.phone), kakao = safeUrl(d.kakao);
  // 설정한 상담 방식의 연락처가 없으면 남은 연락처를 쓴다
  if (mode === 'phone' && tel) kakao = ''; if (mode === 'kakao' && kakao) tel = '';
  return { tel, kakao, phone: d.phone };
}
export function dealerBlock(d, home, opt = {}) {
  if (!d || !d.name) return '';
  const c = contactLinks(d, home);
  const sns = [['유튜브', d.youtube], ['인스타그램', d.instagram], ['SNS', d.otherSns]].filter(x => safeUrl(x[1]));
  return html`<section class="dealer" aria-labelledby="dealerT">
    ${d.photoUrl ? html`<img class="dealer__photo" src="${d.photoUrl}" alt="${d.name}" loading="lazy" width="112" height="112">` : ''}
    <div class="dealer__body">
      <h2 id="dealerT">${d.name}${d.title ? html` <small>${d.title}</small>` : ''}</h2>
      ${d.specialty ? html`<p class="dealer__sp">${d.specialty}</p>` : ''}
      ${d.intro ? html`<div class="dealer__intro">${para(d.intro)}</div>` : ''}
      <dl class="rows">${row('전시장', d.address)}${row('상담 시간', d.hours)}</dl>
      ${sns.length ? html`<p class="dealer__sns">${sns.map(([n, u]) => html`<a href="${safeUrl(u)}" target="_blank" rel="noopener">${n}</a>`)}</p>` : ''}
      ${opt.cta && (c.tel || c.kakao) ? html`<p class="dealer__cta">${c.tel ? html`<a class="btn btn--line" href="${c.tel}">전화 상담</a>` : ''}${c.kakao ? html`<a class="btn btn--line" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}</p>` : ''}
    </div></section>`;
}
export function sellerRows(d) {
  if (!d) return '';
  return html`${row('매매상사', d.company)}${row('상사 주소', d.companyAddress)}${row('상사 전화', d.companyPhone)}${row('종사원', [d.name, d.employeeNo && `사원증 ${d.employeeNo}`].filter(Boolean).join(', '))}${row('사업자 정보', d.bizInfo)}${row('광고 정보', d.adInfo)}`;
}
export const otherCard = (v, img) => html`<a class="mini" href="./?id=${v.id}"><img src="${img}" alt="" loading="lazy"><span><b>${fullName(v)}</b><small>${v.year}년, ${km(v.km)}</small><em>${man(v.price)}</em></span></a>`;

function facts(v) {
  const soh = v.ev.soh != null ? html`${v.ev.soh}%<small>${[v.ev.sohDate, v.ev.sohMethod].filter(Boolean).join(', ') || '진단 정보 미입력'}</small>` : html`<span class="unk">미확인</span>`;
  const isEv = v.fuel === '전기';
  const acc = v.condition.accident;
  return html`<dl class="facts">
    <div><dt>연식</dt><dd>${v.year ? `${v.year}년` : '미입력'}${v.firstReg ? html`<small>최초 등록 ${v.firstReg}</small>` : ''}</dd></div>
    <div><dt>주행거리</dt><dd>${km(v.km)}</dd></div>
    <div><dt>사고 이력</dt><dd>${unk(acc.v) ? html`<span class="unk">미확인</span>` : HV[acc.v]}</dd></div>
    ${isEv ? html`<div><dt>배터리 건강도</dt><dd>${soh}</dd></div>` : ''}
  </dl>`;
}

export function renderDetail(root, { vehicle: v, media, dealer, home = {} }, opt = {}) {
  const c = contactLinks(dealer, home), name = fullName(v), form = home.formsOpen === true;
  const wait = v.status === 'contract', sold = v.status === 'sold';
  if (sold) return renderSold(root, v, media);
  const cta = wait ? '대기 문의' : (home.ctaLabel || '구매 상담');
  const t = v.tesla, cond = v.condition, l = v.legal;
  const samples = media.some(m => !m.actual);
  const spec = html`${row('구동 방식', v.drive)}${row('연료', v.fuel)}${row('외장 색상', v.extColor)}${row('내장 색상', v.intColor)}`;
  const hist = Object.entries(HISTORY).map(([k, n]) => { const h = cond[k]; return html`<div><dt>${n}</dt><dd>${unk(h.v) ? html`<span class="unk">미확인</span>` : HV[h.v]}${h.note ? html`<small>${h.note}</small>` : ''}</dd></div>`; });
  const texts = [['정비 이력', cond.maintenance], ['외관 상태', cond.exterior], ['실내 상태', cond.interior], ['차량 특이사항', cond.features], ['단점 및 사용 흔적', cond.flaws]].filter(x => x[1]);
  const opts = lines(cond.options);
  const U = (m, x) => unk(x) ? html`<span class="unk">미확인</span>` : m[x];
  const video = safeUrl(v.videoUrl), insp = safeUrl(l.inspectionUrl);

  set(root, html`
  <article class="detail">
    <section class="gal" aria-label="차량 사진">
      ${media.length ? html`<div class="gal__track" tabindex="0">${media.map((m, i) => html`<button type="button" class="gal__item" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기${m.category ? `, ${m.category}` : ''}">
        <img ${i ? raw('loading="lazy"') : raw('fetchpriority="high"')} src="${m.m}" srcset="${m.s} 480w, ${m.m} 1080w, ${m.l} 2048w" sizes="(min-width:900px) 62vw, 100vw" alt="${name} ${m.category || ''}" draggable="false">
        ${m.actual ? '' : html`<span class="tag">예시 이미지</span>`}</button>`)}</div>
        <p class="gal__count" aria-hidden="true"><b>1</b> / ${media.length}</p>
        <button class="gal__nav gal__nav--p" type="button" aria-label="이전 사진">‹</button><button class="gal__nav gal__nav--n" type="button" aria-label="다음 사진">›</button>`
      : html`<p class="gal__empty">등록된 사진이 없습니다</p>`}
    </section>

    <div class="head">
      <span class="st st--${v.status}">${STATUS[v.status]}</span>
      <h1>${v.make === 'Tesla' ? html`<small>Tesla</small>` : html`<small>${v.make}</small>`}${v.model} <span>${v.trim}</span></h1>
      <p class="price">${v.price ? html`<b>${num(v.price)}</b>만원` : '가격 미정'}</p>
      ${v.fees?.length ? html`<p class="fees">별도 비용: ${v.fees.map(f => `${f.name} ${man(f.amount)}`).join(', ')}</p>` : ''}
      ${wait ? html`<p class="notice notice--warn">다른 고객과 계약을 협의 중인 차량입니다. 바로 구매할 수 없으며, 협의가 끝나지 않을 경우를 위한 대기 문의만 가능합니다.</p>` : ''}
      ${facts(v)}
    </div>

    <div class="body">
      ${v.intro ? html`<section class="sec sec--lead">${para(v.intro)}</section>` : ''}
      ${v.dealerNote ? html`<section class="sec"><h2>담당 딜러의 추천</h2><blockquote>${para(v.dealerNote)}</blockquote></section>` : ''}
      ${media.length > 1 ? html`<section class="sec"><h2>사진 ${media.length}장</h2>${samples ? html`<p class="muted">‘예시 이미지’로 표시된 사진은 실제 차량 사진이 아닙니다.</p>` : ''}<div class="thumbs">${media.map((m, i) => html`<button type="button" data-i="${i}" aria-label="${m.category || '사진'} ${i + 1}"><img src="${m.s}" alt="" loading="lazy">${m.actual ? '' : html`<span class="tag">예시</span>`}</button>`)}</div></section>` : ''}
      ${video ? html`<section class="sec"><h2>차량 영상</h2><a class="btn btn--line" href="${video}" target="_blank" rel="noopener">영상 보기</a></section>` : ''}
      <section class="sec"><h2>기본 제원</h2><dl class="rows">${spec}</dl></section>
      ${v.fuel === '전기' ? html`<section class="sec"><h2>배터리와 충전</h2><dl class="rows">
        <div><dt>배터리 건강도</dt><dd>${v.ev.soh != null ? `${v.ev.soh}%` : html`<span class="unk">미확인</span>`}</dd></div>
        ${v.ev.soh != null ? html`${row('진단 일자', v.ev.sohDate)}${row('진단 방법', v.ev.sohMethod)}` : ''}${row('배터리 보증', v.ev.warranty)}${row('충전 특이사항', v.ev.charging)}</dl></section>` : ''}
      ${v.make === 'Tesla' ? html`<section class="sec"><h2>오토파일럿과 소프트웨어</h2><dl class="rows">
        <div><dt>하드웨어</dt><dd>${U(HW, t.hw)}${t.hwNote ? html`<small>${t.hwNote}</small>` : ''}</dd></div>
        <div><dt>주행 보조</dt><dd>${U(AP, t.ap)}</dd></div>
        ${['eap', 'fsd'].includes(t.ap) ? html`<div><dt>차량 적용 여부</dt><dd>${U(YN, t.applied)}</dd></div><div><dt>이전 가능 여부</dt><dd>${U(YN, t.transfer)}</dd></div>` : ''}${row('참고', t.note)}</dl></section>` : ''}
      ${opts.length ? html`<section class="sec"><h2>주요 옵션</h2><ul class="opts">${opts.map(o => html`<li>${o}</li>`)}</ul></section>` : ''}
      <section class="sec"><h2>차량 이력</h2><dl class="rows">${hist}</dl><p class="muted">‘미확인’은 아직 확인하지 않은 항목이며, 이력이 없다는 뜻이 아닙니다.</p></section>
      ${texts.length ? html`<section class="sec"><h2>차량 상태</h2>${texts.map(([n, x]) => html`<h3>${n}</h3>${para(x)}`)}</section>` : ''}
      ${v.publicNotes ? html`<section class="sec"><h2>확인해 주세요</h2>${para(v.publicNotes)}</section>` : ''}
      ${dealer?.name ? html`<section class="sec"><p class="sec__label">담당 딜러</p>${dealerBlock(dealer, home)}</section>` : ''}
      <details class="sec legal"><summary>차량 이력 및 판매자 정보</summary><dl class="rows">
        ${row('관리번호', v.stockNo)}${l.showPlate ? row('차량번호', l.plate) : ''}
        <div><dt>압류·저당</dt><dd>${U(LIEN, l.lien)}${l.lienNote ? html`<small>${l.lienNote}</small>` : ''}</dd></div>
        ${row('제시신고번호', l.presentationNo)}${row('성능점검기록부', insp ? html`${l.inspectionNo} <a class="link" href="${insp}" target="_blank" rel="noopener">기록부 보기</a>` : l.inspectionNo)}
        ${l.saleType ? row('매매 유형', html`${SALETYPE[l.saleType]}${l.saleTypeNote ? html`<small>${l.saleTypeNote}</small>` : ''}`) : ''}
        ${sellerRows(dealer)}${row('정보 수정일', dateText(v.updatedAt))}</dl></details>
    </div>
  </article>
  ${c.tel || c.kakao || form ? html`<div class="bar"><div class="bar__in">
    <p><small>${wait ? '계약 진행 중' : '판매 가격'}</small><b>${man(v.price)}</b></p>
    <button class="bar__wish" type="button" data-wish="${v.id || ''}" aria-pressed="false" aria-label="관심 차량"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z"/></svg></button>
    ${(c.tel && c.kakao) || form ? html`<button class="btn btn--main" type="button" data-cta aria-haspopup="dialog">${cta}</button>`
      : html`<a class="btn btn--main" href="${c.tel || c.kakao}" ${c.kakao ? raw('target="_blank" rel="noopener"') : ''}>${cta}</a>`}
  </div></div>
  <dialog class="sheet" aria-label="${cta}"><div class="sheet__in">
    <h2>${cta}</h2><p class="muted">${name}${v.stockNo ? `, 관리번호 ${v.stockNo}` : ''}</p>
    ${c.tel ? html`<a class="btn btn--main" href="${c.tel}">전화 걸기 ${c.phone}</a>` : ''}
    ${c.kakao ? html`<a class="btn btn--line" href="${c.kakao}" target="_blank" rel="noopener">카카오톡으로 상담</a>` : ''}
    ${form ? html`<a class="btn btn--line" href="../contact/?type=visit&v=${v.id}">방문 예약</a><a class="btn btn--line" href="../contact/?type=buy&v=${v.id}">상담 신청 남기기</a>` : ''}
    <button class="btn" type="button" data-close>닫기</button></div></dialog>` : ''}`);

  bindGallery(root, media);
  const dlg = $('.sheet', root);
  $('[data-cta]', root)?.addEventListener('click', () => dlg.showModal());
  dlg?.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
}

function bindGallery(root, media) {
  const tr = $('.gal__track', root); if (!tr) return;
  const count = $('.gal__count b', root);
  const idx = () => Math.round(tr.scrollLeft / tr.clientWidth);
  tr.addEventListener('scroll', () => { count.textContent = Math.min(media.length, idx() + 1); }, { passive: true });
  const go = d => tr.scrollTo({ left: (idx() + d) * tr.clientWidth, behavior: 'smooth' });
  $('.gal__nav--p', root).onclick = () => go(-1); $('.gal__nav--n', root).onclick = () => go(1);
  tr.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } });
  $$('[data-i]', root).forEach(b => b.addEventListener('click', () =>
    openViewer(media.map(m => ({ src: m.l, low: m.m, label: [m.category, m.actual ? '' : '예시 이미지'].filter(Boolean).join(', ') })), +b.dataset.i,
      i => tr.scrollTo({ left: i * tr.clientWidth, behavior: 'instant' }))));
  if (media.length < 2) $$('.gal__nav', root).forEach(b => { b.hidden = true; });
}

function renderSold(root, v) {
  set(root, html`<article class="detail detail--sold"><div class="soldbox">
    <span class="st st--sold">판매 완료</span><h1>${fullName(v)}</h1>
    <p>판매가 완료된 차량입니다. 관심 가져주셔서 감사합니다.</p>
    <a class="btn btn--main" href="../cars/">판매 중인 다른 차량 보기</a></div>
    <section class="others" id="others" hidden><h2>지금 판매 중인 차량</h2><div class="others__list"></div></section></article>`);
}
export function renderMissing(root, msg = '공개되지 않았거나 삭제된 차량입니다.', retry = false) {
  set(root, html`<article class="detail detail--sold"><div class="soldbox"><h1>차량을 볼 수 없습니다</h1><p>${msg}</p>
    ${retry ? html`<button class="btn btn--main" type="button" onclick="location.reload()">다시 시도</button>` : html`<a class="btn btn--main" href="../cars/">판매 중인 차량 보기</a>`}</div>
    <section class="others" id="others" hidden><h2>지금 판매 중인 차량</h2><div class="others__list"></div></section></article>`);
}
export async function shareLink(title, url) {
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  toast(await copyText(url) ? '링크를 복사했습니다' : `복사하지 못했습니다. 주소: ${url}`);
}
