// 고객용 차량 상세. 공유 링크, 추천 링크, 관리자 미리보기가 모두 이 컴포넌트를 쓴다.
import { html, raw, set, $, $$, num, man, km, safeUrl, telHref, dateText, copyText, toast } from './util.js';
import { STATUS, HISTORY, HV, HW, AP, YN, LIEN, SALETYPE, fullName, lines, photoGroup, photoGroups, priceDrop, isArrival, trustItems } from './model.js';
import { ytId } from './public-api.js';
import { demo } from './demo-flag.js';
import { emulator } from './firebase.js';
import { firebaseConfig } from '../config.js';
import { openViewer } from './viewer.js';
import { isFlaw, photoLabel } from './shots.js';
import { monthlyGuess, loanPlan, loanTerms, LOAN_GUESS, LOAN_MONTHS } from './calc.js';

const para = t => String(t || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<p>${s}</p>`);
const row = (k, v, cls = '') => v === '' || v == null ? '' : html`<div class="${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
const unk = v => v === 'unknown';
const UNK = ''; // 고객 화면에는 확인되지 않은 항목을 나열하지 않는다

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
      ${opt.cta && (c.tel || c.kakao) ? html`${opt.note ? html`<p class="dealer__note">${opt.note}</p>` : ''}<p class="dealer__cta">${c.tel ? html`<a class="btn btn--line" href="${c.tel}">전화 상담</a>` : ''}${c.kakao ? html`<a class="btn btn--line" href="${c.kakao}" target="_blank" rel="noopener">카카오톡 상담</a>` : ''}</p>` : ''}
    </div></section>`;
}
// 이름만 있는 판매자 카드는 띄우지 않는다(이름은 '차량 이력 및 판매자 정보'에 있다)
const hasProfile = d => !!(d?.name && (d.photoUrl || d.intro || d.specialty || d.title));
export function sellerRows(d) {
  if (!d) return '';
  return html`${row('매매상사', d.company)}${row('상사 주소', d.companyAddress)}${row('상사 전화', d.companyPhone)}${row('종사원', [d.name, d.employeeNo && `사원증 ${d.employeeNo}`].filter(Boolean).join(', '))}${row('사업자 정보', d.bizInfo)}${row('광고 정보', d.adInfo)}`;
}

/* 첫 화면 핵심 제원 3열: 주행거리·연식 + 배터리 SOH(없으면 확인된 주행가능거리·구동 방식). 확인된 값으로만 채운다 */
const driveShort = d => (String(d).match(/\(([A-Z]+)\)/) || [])[1] || d;
function stats(v) {
  const ev = v.fuel === '전기' ? v.ev : {};
  const third = [[ev.soh != null && html`${ev.soh}<i>%</i>`, '배터리 SOH'], [ev.range > 0 && html`${num(ev.range)}<i>km</i>`, '완충 주행거리'], [v.drive && driveShort(v.drive), '구동 방식']].find(x => x[0]);
  const s = [[v.km != null && html`${num(v.km)}<i>km</i>`, '주행거리'], [v.year && `${v.year}`, '연식'], third || [null]].filter(x => x[0]);
  return s.length ? html`<dl class="stats stats--${s.length}">${s.map(([x, l]) => html`<div><dd>${x}</dd><dt>${l}</dt></div>`)}</dl>` : '';
}
/* 차량 강점: 확인된 것만, 누르면 근거가 아래에 열린다 */
const PERK_ICON = {
  ok: '<path d="M12 3l7 3v5c0 4.500-3 8.200-7 10-4-1.800-7-5.500-7-10V6z"/><path d="M8.500 12l2.500 2.500 4.500-4.500"/>',
  fsd: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2"/><path d="M3.700 10.500L10 12M20.300 10.500L14 12M12 14v6.500"/>',
  hw: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  wty: '<circle cx="12" cy="9" r="5.500"/><path d="M8.500 13.500L7 21l5-2.500 5 2.500-1.500-7.500"/>',
  drop: '<path d="M12 4v15M6 13l6 6 6-6"/>' };
function perks(v, was) {
  const c = v.condition, t = v.tesla || {}, yn = (n, x) => unk(x) || !x ? '' : `${n} ${x === 'yes' ? '확인' : '해당 없음'}`;
  const p = [
    c.accident.v === 'none' && ['ok', 'ok', '무사고', ['사고 이력 없음', c.frame.v === 'none' && '주요 골격 사고 없음', c.flood.v === 'none' && '침수 없음'].filter(Boolean).join(' · ')],
    ['fsd', 'eap'].includes(t.ap) && ['fsd', 'gold', t.ap === 'fsd' ? 'FSD 포함' : 'EAP 포함', [AP[t.ap], yn('차량 적용', t.applied), yn('이전 가능', t.transfer)].filter(Boolean).join(' · ')],
    was && ['drop', 'red', '가격 인하', `${num(was)}만원 → ${num(v.price)}만원 (${num(was - v.price)}만원 인하)`],
    ['HW3', 'HW4'].includes(t.hw) && ['hw', 'blue', t.hw, [`하드웨어 ${t.hw}`, t.hwNote].filter(Boolean).join(' · ')],
    v.fuel === '전기' && v.ev.warranty && ['wty', 'ok', '보증 잔존', `배터리 보증: ${v.ev.warranty}`]].filter(Boolean).slice(0, 3);
  if (!p.length) return '';
  return html`<div class="perks"><div class="perks__row" role="group" aria-label="차량 강점">${p.map(([k, tone, label], i) => html`<button type="button" class="perk perk--${tone}" data-perk="${i}" aria-expanded="false" aria-controls="perkp"><svg viewBox="0 0 24 24" aria-hidden="true">${raw(PERK_ICON[k])}</svg>${label}</button>`)}</div>
    <p class="perks__p" id="perkp" aria-live="polite" hidden></p><template>${p.map(x => html`<span>${x[3]}</span>`)}</template></div>`;
}
function bindPerks(root) {
  const p = $('#perkp', root); if (!p) return;
  const tx = [...$('.perks template', root).content.children].map(x => x.textContent);
  $$('[data-perk]', root).forEach(b => { b.onclick = () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    $$('[data-perk]', root).forEach(x => x.setAttribute('aria-expanded', x === b && open));
    p.textContent = tx[b.dataset.perk]; p.hidden = !open;
  }; });
}
/* 구매 판단에 직접 영향을 주는 상태는 접지 않고 항상 보여준다 */
function checks(v) {
  const c = v.condition, h = Object.entries(HISTORY).filter(([k]) => !unk(c[k].v)).map(([k, n]) => html`<div class="ck ck--${c[k].v}"><dt>${n}</dt><dd>${HV[c[k].v] === '없음 확인' ? '없음' : HV[c[k].v]}${c[k].v === 'yes' && c[k].note ? html`<small>${c[k].note}</small>` : ''}</dd></div>`);
  const soh = v.fuel === '전기' && v.ev.soh != null ? html`<div class="ck ck--val"><dt>배터리 건강도</dt><dd>${v.ev.soh}%${v.ev.sohDate ? html`<small>${v.ev.sohDate} 진단</small>` : ''}</dd></div>` : '';
  return h.length || soh ? html`<dl class="cks">${h}${soh}</dl>` : '';
}
/* 구매 전 요약: 배터리(고객이 가장 많이 묻는 것) · 사고 · 소유 이력을 한 카드에. 확인된 값만 */
const DIAG_ICON = {
  bat: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.500v3M7 10v4M10.500 10v4"/>',
  own: '<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.800-3.500 3.600-5.500 7-5.500s6.200 2 7 5.500"/>' };
function since(d) {
  const m = /^(\d{4})-(\d{2})/.exec(d || ''); if (!m) return '';
  const now = new Date(), n = (now.getFullYear() - m[1]) * 12 + now.getMonth() + 1 - m[2]; if (n < 1) return '';
  return [n >= 12 && `${Math.floor(n / 12)}년`, n % 12 && `${n % 12}개월`].filter(Boolean).join(' ') + ' 운행';
}
function diag(v) {
  const c = v.condition, ev = v.fuel === '전기' ? v.ev : {}, l = v.legal || {}, r = [];
  if (ev.soh != null || ev.range > 0) r.push(['bat', '', ev.soh != null ? `배터리 ${ev.soh}%` : `완충 약 ${num(ev.range)}km`, [ev.soh != null && ev.range > 0 && `완충 시 약 ${num(ev.range)}km`, ev.soh != null && ev.sohDate && `${ev.sohDate} 진단`].filter(Boolean).join(' · ')]);
  const ks = Object.keys(HISTORY).filter(k => !unk(c[k].v)), bad = ks.filter(k => c[k].v === 'yes');
  if (ks.length) r.push(['ok', bad.length ? 'warn' : '', bad.length ? `${HISTORY[bad[0]]} 있음` : c.accident.v === 'none' ? '무사고' : '이력 깨끗', bad.length ? (c[bad[0]].note || (bad.length > 1 ? `외 ${bad.length - 1}건, 아래에서 확인` : '아래에서 확인')) : `${ks.map(k => HISTORY[k].replace(' 이력', '')).join(' · ')} 없음`]);
  const own = Number.isInteger(l.owners) && l.owners > 0 ? (l.owners === 1 ? '1인 소유' : `${l.owners}명 소유`) : '', sub = [l.region && `${l.region} 등록`, since(v.firstReg)].filter(Boolean).join(' · ');
  if (own || sub) r.push(['own', '', own || sub, own ? sub : '']);
  if (!r.length) return '';
  const icon = k => raw(DIAG_ICON[k] || PERK_ICON[k]);
  return html`<ul class="dg">${r.map(([k, tone, t, s]) => html`<li class="${tone ? `is-${tone}` : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon(k)}</svg><span><b>${t}</b>${s ? html`<small>${s}</small>` : ''}</span></li>`)}</ul>`;
}
// 안심 구매: 아이콘을 누르면 관리자가 적은 안내가 아래에 열린다
const TRUST_ICON = {
  warranty: '<path d="M12 3l7 3v5c0 4.500-3 8.200-7 10-4-1.800-7-5.500-7-10V6z"/><path d="M8.500 12l2.500 2.500 4.500-4.500"/>',
  refund: '<path d="M4 12a8 8 0 1 0 2.300-5.600"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>',
  delivery: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>',
  steps: '<path d="M7 4h10v16H7z"/><path d="M10 8h4M10 12h4M10 16h2"/>' };
function trustBlock(home) {
  const t = trustItems(home); if (!t.length) return '';
  return html`<div class="trust"><h2 class="trust__h">안심 구매</h2><div class="trust__row" style="--n:${t.length}">${t.map(x => html`<button type="button" class="trust__b" data-trust="${x.k}" aria-expanded="false" aria-controls="trustp"><svg viewBox="0 0 24 24" aria-hidden="true">${raw(TRUST_ICON[x.k])}</svg><span>${x.label}</span></button>`)}</div>
    <div class="trust__p" id="trustp" role="region" aria-live="polite" hidden>${t.map(x => html`<div data-tp="${x.k}" hidden>${x.k === 'steps' && /\n/.test(x.text) ? html`<ol>${x.text.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => html`<li>${s}</li>`)}</ol>` : para(x.text)}</div>`)}</div></div>`;
}
function bindTrust(root) {
  const p = $('#trustp', root); if (!p) return;
  $$('[data-trust]', root).forEach(b => { b.onclick = () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    $$('[data-trust]', root).forEach(x => x.setAttribute('aria-expanded', x === b && open));
    $$('[data-tp]', p).forEach(d => { d.hidden = d.dataset.tp !== b.dataset.trust; }); p.hidden = !open;
  }; });
}
/* 총 예상 구매비용: 운영관리의 취득세율·이전 등록 비용이 모두 있을 때만 보인다(구매 비용 계산 화면과 같은 계산) */
function costCard(v, D) {
  const ok = x => x !== '' && x != null && Number.isFinite(+x);
  if (!v.price || !D || !ok(D.taxRate) || !ok(D.reg)) return '';
  const own = (v.fees || []).map(f => [f.name, +f.amount || 0]); // 차량별로 안내한 비용이 있으면 기본 등록비·수수료 대신 쓴다
  const items = [...own, ['취득세(예상)', Math.round(v.price * D.taxRate / 100)], ...(own.length ? [] : [['이전 등록 비용', +D.reg], ok(D.fee) && ['수수료', +D.fee]])].filter(x => x && x[1] > 0);
  const total = v.price + items.reduce((a, x) => a + x[1], 0);
  return html`<section class="sec tc" aria-labelledby="tcT"><h2 id="tcT">총 예상 구매비용</h2><dl class="tc__l"><div><dt>차량 가격</dt><dd>${num(v.price)}만원</dd></div>${items.map(([n, a]) => html`<div><dt>${n}</dt><dd>${num(a)}만원</dd></div>`)}</dl>
    <p class="tc__sum"><span>합계</span><b>${num(total)}<i>만원</i></b></p><p class="tc__note">${D.taxNote || '취득세는 지역·감면에 따라 달라질 수 있어요.'}</p><a class="btn btn--line btn--w" href="../cost/?id=${v.id}">할부까지 직접 계산하기</a></section>`;
}
/* 자주 묻는 질문: 관리자 '자주 묻는 질문'에 공개한 것 중 앞의 5개. 없으면 아무것도 그리지 않는다 */
export function faqBlock(list) {
  const f = (list || []).filter(x => String(x.title || '').trim() && String(x.body || '').trim()).slice(0, 5); if (!f.length) return '';
  return html`<section class="sec faq"><h2>자주 묻는 질문</h2>${f.map(x => html`<details class="faq__i"><summary>${x.title}</summary><div class="faq__a">${para(x.body)}</div></details>`)}${list.length > f.length ? html`<a class="link faq__more" href="../guide/#faq">질문 모두 보기</a>` : ''}</section>`;
}
// 링크 미리보기(카카오톡 등)용 공유 주소. 운영에서는 서버 함수 share가 차량 제목·가격·사진을 담아 준 뒤 상세로 보낸다
export const carShareUrl = (id, fallback) => !demo && !emulator && firebaseConfig.projectId && id ? `https://asia-northeast3-${firebaseConfig.projectId}.cloudfunctions.net/share?id=${encodeURIComponent(id)}` : fallback;
const fold = (title, inner, brief = '') => html`<details class="fold"><summary><span>${title}</span>${brief ? html`<small>${brief}</small>` : ''}</summary><div class="fold__in">${inner}</div></details>`;

/* 영상: 누르기 전에는 재생기를 불러오지 않는다 */
function videoBlock(v, name, dealer) {
  const url = safeUrl(v.videoUrl); if (!url) return '';
  const id = ytId(url), model = v.videoKind === 'model', title = v.videoTitle || (model ? `${v.model} 모델 소개` : `${name} 소개 영상`);
  const kind = model ? '모델 소개 영상이며, 판매 중인 이 차량을 촬영한 것이 아닙니다.' : '';
  if (!id) return html`<section class="sec vid"><h2>${title}</h2>${kind ? html`<p class="muted">${kind}</p>` : ''}<a class="btn btn--line" href="${url}" target="_blank" rel="noopener">영상 보기</a></section>`;
  return html`<section class="sec vid"><h2>${model ? '모델 소개 영상' : '영상으로 보는 이 차량'}</h2>
    <div class="vid__box ${/\/shorts\//.test(url) ? 'vid__box--tall' : ''}" data-yt="${id}"><button type="button" data-play aria-label="${title} 재생"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" decoding="async"><i aria-hidden="true"></i></button></div>
    <p class="vid__t">${title}</p>${kind ? html`<p class="notice notice--warn">${kind}</p>` : ''}
    <p class="vid__m">${!model && dealer?.name ? html`<span>${dealer.name}${dealer.title ? ` ${dealer.title}` : ''}</span>` : ''}<a class="link" href="https://www.youtube.com/watch?v=${id}" data-video="${id}" target="_blank" rel="noopener">유튜브에서 보기</a></p></section>`;
}
/* 실제 차량을 살펴보는 사진 구역. 등록된 분류만 나온다 */
function explore(media, groups) {
  if (groups.length < 2) return '';
  return html`<section class="explore" aria-label="차량 살펴보기"><h2>차량 살펴보기</h2><div class="explore__g">${groups.map(g => { const i = g.name === '외관' && g.idx.length > 1 ? g.idx[1] : g.idx[0], m = media[i]; return html`<button type="button" data-i="${g.idx[0]}"><img src="${m.m}" srcset="${m.s} 480w, ${m.m} 1080w" sizes="(min-width:900px) 32vw, 100vw" alt="" loading="lazy" decoding="async"><span>${g.name}<small>${g.idx.length}</small></span></button>`; })}</div>
    <button class="btn btn--line explore__all" type="button" data-i="0">사진 ${media.length}장 모두 보기</button></section>`;
}

/* 등록한 흠집·특이사항 사진과 설명. 사진이 없으면 아무것도 표시하지 않는다(흠집이 없다는 뜻이 아니다) */
function flawShots(media) {
  const list = media.map((m, i) => [m, i]).filter(([m]) => isFlaw(m) && m.actual); if (!list.length) return '';
  return html`<h3>실제 차량의 흠집과 특이사항</h3><ul class="flaws">${list.map(([m, i]) => html`<li><button type="button" data-i="${i}" aria-label="${photoLabel(m)} 크게 보기"><img src="${m.s}" alt="" loading="lazy" decoding="async" width="480" height="360"></button><p><b>${photoLabel({ ...m, note: '' })}</b>${m.note || ''}</p></li>`)}</ul>`;
}

export function renderDetail(root, { vehicle: v, media, dealer, home = {}, hot, rate = LOAN_GUESS.rate, cost }, opt = {}) {
  if (v.status === 'sold') return renderSold(root, v);
  const c = contactLinks(dealer, home), name = fullName(v), form = home.formsOpen === true, wait = v.status === 'contract';
  // 관리자가 바꾼 버튼 문구가 있으면 그대로 쓴다
  const ask = wait ? '대기 문의' : home.ctaLabel && !['구매 상담', '실차 확인 문의'].includes(home.ctaLabel) ? home.ctaLabel : '상담하기';
  const LT = rate && typeof rate === 'object' ? rate : loanTerms({ rate });
  const t = v.tesla, cond = v.condition, l = v.legal, ev = v.ev, groups = photoGroups(media), samples = media.some(m => !m.actual), was = priceDrop(v);
  const texts = [['정비 이력', cond.maintenance], ['외관 상태', cond.exterior], ['실내 상태', cond.interior]].filter(x => x[1]);
  const opts = lines(cond.options), U = (m, x) => unk(x) ? UNK : m[x], insp = safeUrl(l.inspectionUrl), ways = [c.tel, c.kakao, form].filter(Boolean).length;
  const tag = [wait ? STATUS.contract : v.status !== 'available' ? STATUS[v.status] : '', !wait && hot === 'rising' && '관심 증가', isArrival(v) && 'NEW', !wait && hot === 'steady' && '꾸준한 관심'].filter(Boolean).slice(0, 3);

  set(root, html`
  <article class="detail">
    <div class="scr1">
    <section class="gal" aria-label="차량 사진">
      ${media.length ? html`<div class="gal__view"><div class="gal__track" tabindex="0" role="group" aria-label="사진 ${media.length}장">${media.map((m, i) => html`<button type="button" class="gal__item ${m.h > m.w || m.w > m.h * 1.55 ? 'is-tall' : ''}" data-i="${i}" aria-label="사진 ${i + 1} 크게 보기${photoLabel(m) ? `, ${photoLabel(m)}` : ''}">
        <picture><source media="(min-width:900px)" srcset="${m.m} 1080w, ${m.l} 2048w" sizes="62vw"><img ${i ? raw('loading="lazy" decoding="async"') : raw('fetchpriority="high"')} src="${m.m}" srcset="${m.s} 480w, ${m.m} 1080w" sizes="100vw" alt="${name} ${photoLabel(m)}" draggable="false"></picture>
        ${m.actual ? '' : html`<span class="tag">예시 이미지</span>`}</button>`)}</div>
        <p class="gal__count" aria-hidden="true"><b>1</b> / ${media.length}<svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-6.500 6.500M4 20l6.500-6.500"/></svg></p>
        <button class="gal__nav gal__nav--p" type="button" aria-label="이전 사진">‹</button><button class="gal__nav gal__nav--n" type="button" aria-label="다음 사진">›</button></div>
        ${groups.length > 1 ? html`<div class="gal__cats" role="group" aria-label="사진 분류">${groups.map(g => html`<button type="button" data-g="${g.name}" aria-pressed="false">${g.name}</button>`)}</div>` : ''}
        ${samples ? html`<p class="gal__note">‘예시 이미지’로 표시된 사진은 실제 차량 사진이 아닙니다.</p>` : ''}`
      : html`<p class="gal__empty">등록된 사진이 없습니다</p>`}
    </section>
    <div class="name">
      ${tag.length ? html`<p class="name__st ${wait ? 'is-wait' : ''}">${tag.join(', ')}</p>` : ''}
      <h1>${v.make === 'Tesla' ? '' : v.make + ' '}${v.model}<span>${[v.trim, v.extColor].filter(Boolean).join(' · ')}</span></h1>
    </div>

    <div class="info">
      <div class="buy"><p class="price">${was ? html`<s><span class="sr">이전 판매 가격 </span>${num(was)}만원</s>` : ''}${v.price ? html`<b>${num(v.price)}</b>만원` : '가격 미정'}</p>
      ${v.price && monthlyGuess(v.price, LT) ? html`<button type="button" class="buy__mo" data-loan aria-haspopup="dialog">월 약 <b>${num(monthlyGuess(v.price, LT))}만원</b><span class="buy__i" aria-hidden="true">i</span><span class="sr">할부 조건 바꿔 보기</span></button>` : ''}
</div>
      ${perks(v, was)}
      ${stats(v)}
      <div class="info__more">
      ${v.fees?.length ? html`<p class="fees">차량가 외 별도: ${v.fees.map(f => `${f.name} ${man(f.amount)}`).join(', ')}</p>` : ''}
      ${wait ? html`<p class="notice notice--warn">다른 고객과 계약을 협의 중인 차량입니다. 바로 구매할 수 없으며, 협의가 끝나지 않을 경우를 위한 대기 문의만 가능합니다.</p>` : ''}
      </div>
    </div>
    <a class="scr__next" href="#body" aria-label="아래 내용 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6l5 5 5-5M7 13l5 5 5-5"/></svg></a>
    </div>

    <div class="body" id="body">
      ${costCard(v, cost)}
      ${v.dealerNote ? html`<section class="why"><h2>대표가 고른 이유</h2><blockquote class="why__q">${para(v.dealerNote)}</blockquote><button type="button" class="why__more" aria-expanded="false" hidden>더 보기</button>${dealer?.name ? html`<p class="why__by">${dealer.photoUrl ? html`<img src="${dealer.photoUrl}" alt="" loading="lazy" width="40" height="40">` : ''}<span>${dealer.name}${dealer.title ? html` <small>${dealer.title}</small>` : ''}</span></p>` : ''}</section>` : ''}
      ${v.intro ? html`<section class="sec sec--lead">${para(v.intro)}</section>` : ''}
      ${diag(v) || checks(v) || insp || flawShots(media) || cond.flaws || cond.features || v.publicNotes ? html`<section class="sec sec--state"><h2>차량 상태</h2>${diag(v)}${Object.keys(HISTORY).some(k => cond[k].v === 'yes') || !diag(v) ? checks(v) : ''}${insp ? html`<a class="btn btn--line btn--w ck__doc" href="${insp}" target="_blank" rel="noopener">성능·상태점검기록부 보기</a>` : ''}
        ${flawShots(media)}${cond.flaws ? html`<h3>단점 및 사용 흔적</h3>${para(cond.flaws)}` : ''}${cond.features ? html`<h3>차량 특이사항</h3>${para(cond.features)}` : ''}${v.publicNotes ? html`<h3>확인해 주세요</h3>${para(v.publicNotes)}` : ''}</section>` : ''}
      ${opts.length ? html`<section class="sec"><h2>주요 옵션</h2><ul class="opts">${opts.map(o => html`<li>${o}</li>`)}</ul></section>` : ''}
      ${explore(media, groups)}
      ${videoBlock(v, name, dealer)}
      <section class="sec folds"><h2>상세 정보</h2>
        ${fold('기본 제원', html`<dl class="rows">${row('모델', name)}${row('연식', v.year && `${v.year}년`)}${row('최초 등록일', v.firstReg)}${row('주행거리', v.km == null ? '' : km(v.km))}${row('연료', v.fuel)}${row('구동 방식', v.drive)}${row('외장 색상', v.extColor)}${row('내장 색상', v.intColor)}</dl>`)}
        ${v.fuel === '전기' && (ev.range > 0 || ev.soh != null || ev.warranty || ev.charging) ? fold('배터리와 보증', html`<dl class="rows">${row('완충 시 주행가능거리', ev.range > 0 ? `${num(ev.range)}km` : '')}${row('배터리 건강도', ev.soh != null ? `${ev.soh}%` : '')}${ev.soh != null ? html`${row('진단 일자', ev.sohDate)}${row('진단 방법', ev.sohMethod)}` : ''}${row('배터리 보증', ev.warranty)}${row('충전 특이사항', ev.charging)}</dl>`, ev.soh != null ? `SOH ${ev.soh}%` : '') : ''}
        ${v.make === 'Tesla' && !(unk(t.hw) && unk(t.ap)) ? fold('하드웨어와 소프트웨어', html`<dl class="rows">${unk(t.hw) ? '' : row('하드웨어', html`${HW[t.hw]}${t.hwNote ? html`<small>${t.hwNote}</small>` : ''}`)}${row('주행 보조', U(AP, t.ap))}
          ${['eap', 'fsd'].includes(t.ap) ? html`${row('차량 적용 여부', U(YN, t.applied))}${row('이전 가능 여부', U(YN, t.transfer))}` : ''}${row('참고', t.note)}</dl><p class="muted">차량에서 직접 확인한 내용만 표시하며, 모델과 연식으로 추정하지 않습니다.</p>`, [unk(t.hw) ? '' : HW[t.hw], unk(t.ap) ? '' : AP[t.ap]].filter(Boolean).join(', ')) : ''}
        ${texts.length ? fold('정비와 외관·실내 상태', html`${texts.map(([n, x]) => html`<h3>${n}</h3>${para(x)}`)}`) : ''}
        ${fold('차량 이력 및 판매자 정보', html`<dl class="rows">${row('관리번호', v.stockNo)}${l.showPlate ? row('차량번호', l.plate) : ''}
          ${unk(l.lien) ? '' : row('압류·저당', html`${LIEN[l.lien]}${l.lienNote ? html`<small>${l.lienNote}</small>` : ''}`)}
          ${row('제시신고번호', l.presentationNo)}${row('성능점검기록부', insp ? html`${l.inspectionNo} <a class="link" href="${insp}" target="_blank" rel="noopener">기록부 보기</a>` : l.inspectionNo)}
          ${l.saleType ? row('매매 유형', html`${SALETYPE[l.saleType]}${l.saleTypeNote ? html`<small>${l.saleTypeNote}</small>` : ''}`) : ''}${sellerRows(dealer)}${row('정보 수정일', dateText(v.updatedAt))}</dl>`)}
      </section>
      ${dealer?.name || trustItems(home).length || (form && !wait) ? html`<section class="sec sec--dealer">${trustBlock(home)}${form && !wait ? html`<a class="btn btn--line btn--w visit" href="../contact/?type=visit&car=${v.id}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>실차 보러 가기 예약</a>` : ''}${hasProfile(dealer) ? dealerBlock(dealer, home) : ''}</section>` : ''}
    </div>
    <section class="rels" id="others" hidden><h2>함께 볼 만한 차량</h2><div class="rels__list"></div></section>
  </article>
  ${ways ? html`<div class="bar"><div class="bar__in"><a class="btn btn--main bar__go" data-cta href="../contact/?car=${v.id}">${ask}</a></div></div>` : ''}
  ${v.price && LT ? loanSheet(v, LT) : ''}`);

  bindGallery(root, media, groups); bindPerks(root);
  // 첫 화면이 넘치면 '차량 상태' 안내를 숨겨 하단 상담 바 뒤에 걸치지 않게 한다
  const s1 = $('.scr1', root), nx = $('.scr__next', root);
  if (s1 && nx && innerWidth < 900) requestAnimationFrame(() => { if (s1.scrollHeight - nx.offsetHeight > parseFloat(getComputedStyle(s1).minHeight) + 1) nx.hidden = true; });
  nx?.addEventListener('click', e => { e.preventDefault(); $('#body', root)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); });
  bindLoan(root, v, LT);
  bindVideo(root, opt); bindTrust(root);
  const q = $('.why__q', root), more = $('.why__more', root);
  if (q && q.scrollHeight > q.clientHeight + 2) { more.hidden = false; more.onclick = () => { const on = q.classList.toggle('is-open'); more.textContent = on ? '접기' : '더 보기'; more.setAttribute('aria-expanded', on); }; }
}

function bindVideo(root, opt) {
  $('[data-play]', root)?.addEventListener('click', e => {
    const box = e.currentTarget.parentNode, f = document.createElement('iframe'), id = box.dataset.yt;
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    f.title = e.currentTarget.getAttribute('aria-label'); f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(f); f.focus(); opt.onVideo?.(id);
  });
}
function bindGallery(root, media, groups) {
  const tr = $('.gal__track', root); if (!tr) return;
  const count = $('.gal__count b', root), cats = $$('[data-g]', root), bar = $('.gal__cats', root), P = $('.gal__nav--p', root), N = $('.gal__nav--n', root);
  const idx = () => Math.max(0, Math.min(media.length - 1, Math.round(tr.scrollLeft / tr.clientWidth)));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let cur = -1;
  function mark() {
    const i = idx(); if (i === cur) return; cur = i; count.textContent = i + 1; P.disabled = i === 0; N.disabled = i === media.length - 1;
    cats.forEach(b => { const on = b.dataset.g === photoGroup(media[i].category); b.setAttribute('aria-pressed', on); if (on) bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.clientWidth) / 2, behavior: calm ? 'instant' : 'smooth' }); });
    // 다음 사진은 미리 받아 넘길 때 기다리지 않게 한다
    const n = tr.children[i + 1]?.querySelector('img'); if (n && i) n.loading = 'eager';
  }
  const to = (i, b = calm ? 'instant' : 'smooth') => tr.scrollTo({ left: i * tr.clientWidth, behavior: b }), go = d => to(Math.max(0, Math.min(media.length - 1, idx() + d)));
  tr.addEventListener('scroll', mark, { passive: true }); mark();
  P.onclick = () => go(-1); N.onclick = () => go(1);
  tr.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } });
  // 분류를 누르면 그 분류의 사진으로, 다시 누르면 같은 분류의 다음 사진으로 간다
  cats.forEach(b => { b.onclick = () => { const g = groups.find(x => x.name === b.dataset.g).idx, i = idx(), k = g.indexOf(i); const n = k < 0 ? g[0] : g[(k + 1) % g.length]; to(n, Math.abs(n - i) > 3 ? 'instant' : undefined); }; });
  $$('[data-i]', root).forEach(b => b.addEventListener('click', () =>
    openViewer(media.map(m => ({ src: m.l, low: m.m, group: photoGroup(m.category), label: photoLabel(m) })), +b.dataset.i, i => to(i, 'instant'), groups)));
  if (media.length < 2) $$('.gal__nav,.gal__count', root).forEach(b => { b.hidden = true; });
}

/* ---------- 할부 예상: 선수금·기간을 바꿔 보고 그 조건으로 상담 ---------- */
const DOWNS = [0, 10, 20, 30, 40, 50];
const seg = (k, list, on, unit) => html`<div class="loan__seg" role="radiogroup">${list.map(x => html`<button type="button" role="radio" data-${raw(k)}="${x}" aria-checked="${x === on}">${x}<small>${unit}</small></button>`)}</div>`;
function loanSheet(v, T) {
  const downs = [...new Set([...DOWNS, T.down])].sort((a, b) => a - b);
  return html`<dialog class="sheet loan" aria-labelledby="loanT"><div class="sheet__in">
    <div class="loan__h"><h2 id="loanT">할부 예상</h2><button type="button" class="loan__x" data-close aria-label="닫기">✕</button></div>
    <p class="loan__big"><span>월</span><b data-lo="pay"></b><span>만원</span></p>
    <p class="loan__sub" data-lo="sub"></p>
    <div class="loan__g"><p>선수금 <small data-lo="down"></small></p>${seg('dn', downs, T.down, '%')}</div>
    <div class="loan__g"><p>기간</p>${seg('mo', LOAN_MONTHS, T.months, '개월')}</div>
    <p class="loan__note">예상치이며 금융사 심사에 따라 달라집니다.</p>
    <div class="loan__a"><a class="btn btn--main" data-lo="ask" data-ev="cta" data-v="loan">이 조건으로 상담</a><a class="btn btn--line" data-lo="cost">총비용</a></div>
  </div></dialog>`;
}
function bindLoan(root, v, T) {
  const dlg = $('.loan', root), btn = $('[data-loan]', root); if (!dlg || !btn) return;
  const s = { down: T.down, months: T.months }, L = k => $(`[data-lo="${k}"]`, dlg);
  const draw = () => {
    const rate = T.rates[s.months] ?? T.rate, p = loanPlan({ price: v.price, down: v.price * s.down / 100, rate, months: s.months }), pay = Math.round(p.pay);
    L('pay').textContent = num(pay); L('down').textContent = `${num(Math.round(v.price * s.down / 100))}만원`;
    L('sub').textContent = `연 ${rate}% · 할부원금 ${num(Math.round(p.principal))}만원 · 총 이자 ${num(Math.round(p.interest))}만원`;
    L('ask').href = `../contact/?car=${v.id}&loan=${s.down}-${s.months}`;
    L('cost').href = `../cost/?id=${v.id}&down=${s.down}&months=${s.months}&rate=${rate}`;
    $$('[data-dn]', dlg).forEach(b => b.setAttribute('aria-checked', +b.dataset.dn === s.down));
    $$('[data-mo]', dlg).forEach(b => b.setAttribute('aria-checked', +b.dataset.mo === s.months));
    $('b', btn).textContent = `${num(pay)}만원`;
  };
  btn.onclick = () => { draw(); dlg.showModal(); };
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
    const d = e.target.closest('[data-dn]'), m = e.target.closest('[data-mo]');
    if (d) s.down = +d.dataset.dn; else if (m) s.months = +m.dataset.mo; else return;
    draw();
  });
}

const others = title => html`<section class="rels" id="others" hidden><h2>${title}</h2><div class="rels__list"></div></section>`;
function renderSold(root, v) {
  set(root, html`<article class="detail detail--sold"><div class="soldbox">
    <span class="st st--sold">판매 완료</span><h1>${fullName(v)}</h1>
    <p>판매가 완료된 차량입니다. 관심 가져주셔서 감사합니다.</p>
    <a class="btn btn--main" href="../cars/">판매 중인 다른 차량 보기</a> <a class="btn btn--line" href="../contact/?type=want">비슷한 차 추천 요청</a></div>
    ${others('지금 구매할 수 있는 차량')}</article>`);
}
export function renderMissing(root, msg = '공개되지 않았거나 삭제된 차량입니다.', retry = false) {
  set(root, html`<article class="detail detail--sold"><div class="soldbox"><h1>차량을 볼 수 없습니다</h1><p>${msg}</p>
    ${retry ? html`<button class="btn btn--main" type="button" onclick="location.reload()">다시 시도</button>` : html`<a class="btn btn--main" href="../cars/">판매 중인 차량 보기</a>`}</div>
    ${others('지금 구매할 수 있는 차량')}</article>`);
}
export async function shareLink(title, url) {
  if (demo) return toast('예시 미리보기에서는 공유하지 않습니다');
  if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  toast(await copyText(url) ? '링크를 복사했습니다' : `복사하지 못했습니다. 주소: ${url}`);
}
