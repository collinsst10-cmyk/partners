// 홍보 만들기(v4.65): 매물 1대 → 카드뉴스 이미지(인스타 4:5)·채널별 글(인스타·블로그·당근·카카오톡)·쇼츠 대본.
// PC 먼저(사용자 결정 2026-12-18): 넓은 화면은 [차량 | 카드뉴스 | 글] 3열, 좁은 화면은 위아래로 쌓는다.
// 등록된 정보만 쓴다(빈 값은 빼고, 허위 희소성·없는 혜택 금지 docs/BUSINESS.md). 자동 게시는 하지 않고 대표가 확인한 뒤 복사·저장한다.
// 글의 링크에는 채널 출처(?s=)가 붙어 데이터 분석 '순환' 탭에서 채널별 상담·구매로 집계된다(sharelink.js).
import { html, set, $, $$, man, num, toast, copyText } from '../../js/core/util.js';
import { fullName, HV, AP } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';
import * as AI from '../../admin/js/ai-service.js';
import { bar, empty, busy } from './ui.js';
import { taggedUrl } from './sharelink.js';

const W = 1080, H = 1350; // 인스타 세로 4:5
// 채널: [이름, 서버 문구 용도(functions/lib/ai/tasks.js COPY), 링크 출처(track.js SHARE_SRC)]
const CH = { insta: ['인스타그램', 'insta', 'instagram'], blog: ['블로그', 'blog', 'blog'], daangn: ['당근', 'daangn', 'daangn'], kakao: ['카카오톡', 'kakao', 'kakao'], shorts: ['유튜브 쇼츠', 'shorts', 'youtube'] };
// 지금 쓰는 채널(사용자 결정 2026-12-18: 유튜브·인스타 중심, 나머지는 숨겨 두고 나중에 켠다). 여기에 넣으면 탭이 다시 보인다
const ON = ['insta', 'shorts'];
const SLIDES = { cover: '표지', nums: '핵심 숫자', opts: '옵션', state: '차량 이력', cta: '상담 안내' };
const css = () => { if (!$('link[href="promo.css"]')) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'promo.css' })); };
const kmT = n => `${num(n)}km`;
const optList = v => String(v.condition?.options || '').split(/[\n,·]+/).map(s => s.trim()).filter(Boolean);
const flawT = v => String(v.condition?.flaws || '').trim();
const model = v => String(v.model || '').trim();

// 확인된 숫자만(우선순위: 고객이 가장 먼저 묻는 배터리·주행가능거리)
export function numbers(v) {
  const e = v.ev || {}, ap = v.tesla?.ap;
  return [e.soh != null && ['배터리 건강도', `${e.soh}%`], e.range > 0 && ['완충 주행가능거리', kmT(e.range)], v.km != null && ['주행거리', kmT(v.km)], v.year && ['연식', `${v.year}년식`], ap && ap !== 'unknown' && ['주행 보조', ap === 'fsd' ? 'FSD' : ap === 'eap' ? 'EAP' : '오토파일럿']].filter(Boolean).slice(0, 4);
}
// 확인된 이력만. 사고가 있으면 숨기지 않는다
export function hist(v) {
  const c = v.condition || {}, l = v.legal || {};
  return [c.accident?.v && c.accident.v !== 'unknown' && ['사고 이력', HV[c.accident.v] === '없음 확인' ? '없음' : '있음'], c.flood?.v && c.flood.v !== 'unknown' && ['침수 이력', HV[c.flood.v] === '없음 확인' ? '없음' : '있음'],
    l.owners > 0 && ['소유자', `${l.owners}명`], (l.inspectionNo || l.inspectionUrl) && ['성능·상태점검기록부', '공개'], v.ev?.warranty && ['보증', String(v.ev.warranty).slice(0, 18)]].filter(Boolean);
}
export const slidesFor = v => ['cover', numbers(v).length >= 2 && 'nums', optList(v).length && 'opts', hist(v).length >= 2 && 'state', 'cta'].filter(Boolean);

// 채널별 기본 글(AI 없이 등록 정보로 채운다). 링크·출처는 호출하는 쪽에서 붙인다
export function template(ch, v, link) {
  const n = fullName(v), p = v.price != null ? man(v.price) : '', N = numbers(v), o = optList(v).slice(0, 5), f = flawT(v), hi = hist(v);
  const line = N.filter(([k]) => k !== '연식').map(([k, x]) => `${k} ${x}`); // 연식은 첫 줄에 이미 있다
  const tags = ['#테슬라중고', '#테슬라', model(v) && `#${model(v).replace(/\s+/g, '')}`, model(v) && `#테슬라${model(v).replace(/^Model\s*/i, '모델')}`, '#전기차중고', '#PARTNERS'].filter(Boolean);
  const head = `${v.year ? `${v.year}년식 ` : ''}${n}`, tidy = a => a.filter(x => x != null && x !== false).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const sec = (t, rows) => rows.filter(Boolean).length ? ['', `■ ${t}`, ...rows.filter(Boolean)] : [];
  if (ch === 'insta') return tidy([head, p && `판매가 ${p}`, '', ...line, o.length && `옵션 ${o.join(', ')}`, '', '상세 사진과 상담은 프로필 링크에서 보실 수 있어요.', '', tags.join(' ')]);
  if (ch === 'blog') return tidy([`${head}${p ? ` ${p}` : ''} 매물 소개`,
    ...sec('차량 요약', [[v.year && `${v.year}년식`, v.trim, v.extColor && `외장 ${v.extColor}`, v.intColor && `내장 ${v.intColor}`].filter(Boolean).join(' · '), p && `판매 가격 ${p}`]),
    ...sec('주요 숫자', line), ...sec('옵션', [o.join(', ')]),
    ...sec('차량 상태', [...hi.map(([k, x]) => `${k} ${x}`), f && `아쉬운 점도 말씀드립니다. ${f}`]),
    ...sec('상담 안내', ['실차 확인과 상담은 아래 링크에서 편하게 신청하실 수 있어요.', link])]);
  if (ch === 'daangn') return tidy([`${head}${v.km != null ? ` ${kmT(v.km)}` : ''}`, '', '테슬라 중고차 전문 PARTNERS에서 올리는 매물입니다.', ...line, o.length && `옵션 ${o.join(', ')}`, f && `아쉬운 점: ${f}`, p && '', p && `가격 ${p}`, '', '사진·이력 전체 보기와 상담 신청', link]);
  if (ch === 'kakao') return tidy([`${n}${p ? ` ${p}` : ''} 안내드립니다.`, '', ...line, o.length && `옵션 ${o.join(', ')}`, '', '자세한 사진과 이력은 아래에서 보실 수 있어요.', link]);
  // 쇼츠 대본: 찍을 수 있는 장면만, 자막은 등록된 사실만
  const sc = [['외관 앞 대각선', `${v.year ? `${v.year} ` : ''}${model(v) || n}`]];
  if (v.ev?.soh != null) sc.push(['차량 화면 배터리', `배터리 건강도 ${v.ev.soh}%`]);
  if (v.ev?.range > 0) sc.push(['계기판·주행가능거리', `완충 ${kmT(v.ev.range)}`]);
  if (v.km != null) sc.push(['측면 전체', `주행 ${kmT(v.km)}`]);
  if (o[0]) sc.push(['실내·옵션', o.slice(0, 2).join(' · ').slice(0, 16)]);
  if (p) sc.push(['뒤 대각선', p]);
  sc.push(['PARTNERS 로고·매장', '실차 확인은 프로필 링크']);
  const step = Math.max(3, Math.floor(30 / sc.length));
  return [`${n} 30초 쇼츠 대본`, '', ...sc.map(([s, t], i) => `${i * step}~${i === sc.length - 1 ? 30 : (i + 1) * step}초 | 화면: ${s} | 자막: ${t}`), '', '설명란', `${n}${p ? ` ${p}` : ''}`, ...line, link].join('\n').trim();
}

/* ---------- 카드뉴스 그리기 ---------- */
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', BRAND = 'Montserrat, ' + FONT;
function cover(g, img, x, y, w, h, dim = 0) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (img) { const s = Math.max(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s; g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
  else { g.fillStyle = '#141414'; g.fillRect(x, y, w, h); }
  if (dim) { g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect(x, y, w, h); }
  g.restore();
}
function fade(g, y0, y1, a = 1) { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(10,10,10,0)'); gr.addColorStop(1, `rgba(10,10,10,${a})`); g.fillStyle = gr; g.fillRect(0, y0, W, y1 - y0); }
const text = (g, t, x, y, size, { w = 700, c = '#fff', f = FONT, a = 'left', ls = 0 } = {}) => { g.font = `${w} ${size}px ${f}`; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'alphabetic'; if ('letterSpacing' in g) g.letterSpacing = `${ls}px`; g.fillText(t, x, y); if ('letterSpacing' in g) g.letterSpacing = '0px'; };
function fit(g, t, max, size, w = 700, f = FONT) { let s = size; g.font = `${w} ${s}px ${f}`; while (s > 28 && g.measureText(t).width > max) { s -= 2; g.font = `${w} ${s}px ${f}`; } return s; }
const mark = (g, sub) => { text(g, 'PARTNERS', 72, 112, 34, { w: 700, f: BRAND, ls: 8 }); if (sub) text(g, sub, W - 72, 112, 28, { w: 500, c: 'rgba(255,255,255,.62)', a: 'right' }); };
const rule = (g, y) => { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(72, y, W - 144, 2); };

export function draw(cv, kind, v, img, { host = '', page = '', i = 1, n = 1 } = {}) {
  cv.width = W; cv.height = H; const g = cv.getContext('2d'), name = fullName(v), num0 = `${i} / ${n}`;
  g.fillStyle = '#0A0A0A'; g.fillRect(0, 0, W, H);
  if (kind === 'cover') {
    cover(g, img, 0, 0, W, H); fade(g, 0, 260, 0); g.fillStyle = 'rgba(10,10,10,.35)'; g.fillRect(0, 0, W, 200); fade(g, 640, H, .96); mark(g, num0);
    if (v.year || v.trim) text(g, [v.year && `${v.year}년식`, v.trim].filter(Boolean).join(' · '), 72, 1030, 36, { w: 500, c: 'rgba(255,255,255,.72)' });
    text(g, model(v) || name, 72, 1130, fit(g, model(v) || name, W - 144, 108, 700, BRAND), { f: BRAND });
    if (v.price != null) text(g, man(v.price), 72, 1236, 64, { w: 700 });
  } else if (kind === 'nums') {
    cover(g, img, 0, 0, W, 640); fade(g, 360, 640, 1); g.fillStyle = 'rgba(10,10,10,.35)'; g.fillRect(0, 0, W, 200); mark(g, num0);
    text(g, name, 72, 720, fit(g, name, W - 144, 44), { w: 700 });
    numbers(v).forEach(([k, x], j) => { const cx = 72 + (j % 2) * 480, cy = 830 + Math.floor(j / 2) * 230; rule(g, cy - 46); text(g, k, cx, cy + 4, 32, { w: 500, c: 'rgba(255,255,255,.6)' }); text(g, x, cx, cy + 104, fit(g, x, 420, 84), { w: 700 }); });
  } else if (kind === 'opts') {
    cover(g, img, 0, 0, W, 640); fade(g, 360, 640, 1); g.fillStyle = 'rgba(10,10,10,.35)'; g.fillRect(0, 0, W, 200); mark(g, num0);
    text(g, '포함된 옵션', 72, 720, 44, { w: 700 });
    optList(v).slice(0, 5).forEach((t, j) => { const y = 810 + j * 100; rule(g, y); text(g, t, 72, y + 66, fit(g, t, W - 144, 40, 600), { w: 600 }); });
  } else if (kind === 'state') {
    cover(g, img, 0, 0, W, 640); fade(g, 360, 640, 1); g.fillStyle = 'rgba(10,10,10,.35)'; g.fillRect(0, 0, W, 200); mark(g, num0);
    text(g, '확인된 이력', 72, 720, 44, { w: 700 });
    hist(v).slice(0, 5).forEach(([k, x], j) => { const y = 810 + j * 100; rule(g, y); text(g, k, 72, y + 66, 38, { w: 500, c: 'rgba(255,255,255,.72)' }); text(g, x, W - 72, y + 66, 40, { w: 700, a: 'right' }); });
  } else {
    cover(g, img, 0, 0, W, H, .62); mark(g, num0);
    text(g, '실차 확인과 상담', W / 2, 560, 76, { a: 'center' });
    text(g, '사진·이력 전체와 상담 신청은', W / 2, 660, 38, { w: 500, c: 'rgba(255,255,255,.78)', a: 'center' });
    text(g, 'PARTNERS 홈페이지에서', W / 2, 716, 38, { w: 500, c: 'rgba(255,255,255,.78)', a: 'center' });
    if (host) text(g, host, W / 2, 1060, fit(g, host, W - 144, 40, 600, BRAND), { w: 600, f: BRAND, a: 'center' });
    if (v.stockNo) text(g, `매물번호 ${v.stockNo}`, W / 2, 1124, 32, { w: 500, c: 'rgba(255,255,255,.62)', a: 'center' });
    text(g, page || '테슬라 중고차 전문', W / 2, 1250, 28, { w: 500, c: 'rgba(255,255,255,.5)', a: 'center', ls: 2 });
  }
}

/* ---------- 화면 ---------- */
export default async function (box, { parts, alive }) {
  css();
  const all = (await api.listVehicles()).filter(v => !v.isTest && !v.deletedAt && v.status !== 'sold' && v.model)
    .sort((a, b) => (a.status === 'available' ? 0 : 1) - (b.status === 'available' ? 0 : 1) || (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  if (!alive()) return;
  if (!all.length) return set(box, html`${bar('홍보 만들기', { back: '#/ops' })}<section class="pad">${empty('홍보할 차량이 없어요', '판매 준비 중이거나 판매 중인 차량이 있으면 여기에 보여요.')}</section>`);
  const s = await AI.settings().catch(() => ({})), aiOn = AI.ready(s);
  let id = all.some(v => v.id === parts[2]) ? parts[2] : all[0].id, ch = localStorage.getItem('biz-promo-ch') || 'insta', pick = 0, my = 0;
  if (!ON.includes(ch)) ch = 'insta';
  const drafts = {}; // 차량·채널별로 고친 글(이 화면에 있는 동안만)
  const host = new URL('../', location.href).href.replace(/^https?:\/\//, '').replace(/\/$/, '');
  set(box, html`${bar('홍보 만들기', { back: '#/ops' })}
    <div class="pm">
      <aside class="pm__cars" aria-label="차량">
        <label class="pm__sel"><span class="sr">차량</span><select id="pmSel">${all.map(v => html`<option value="${v.id}" ${v.id === id ? 'selected' : ''}>${fullName(v)} · ${v.stockNo || ''}</option>`)}</select></label>
        <ul class="pm__list">${all.map(v => html`<li><button type="button" data-v="${v.id}" aria-pressed="${v.id === id}"><b>${fullName(v)}</b><small>${[v.year && `${v.year}년`, v.price != null && man(v.price), v.published ? '' : '비공개'].filter(Boolean).join(' · ')}</small></button></li>`)}</ul>
      </aside>
      <section class="pm__cards" aria-label="카드뉴스">
        <header class="pm__h"><h2>카드뉴스 <small>인스타 4:5 · 1080×1350</small></h2><button class="btn btn--main" type="button" id="pmAll">모두 저장</button></header>
        <div class="pm__grid" id="pmGrid"></div>
        <p class="pm__hint">카드를 누른 뒤 아래 사진을 누르면 그 카드의 사진이 바뀌어요.</p>
        <div class="pm__ph" id="pmPh"></div>
      </section>
      <section class="pm__text" aria-label="채널별 글">
        <div class="pm__tabs" role="tablist" style="--n:${ON.length}">${ON.map(k => [k, CH[k]]).map(([k, [t]]) => html`<button type="button" role="tab" data-ch="${k}" aria-selected="${k === ch}">${t}</button>`)}</div>
        <textarea id="pmTx" rows="18" spellcheck="false"></textarea>
        <p class="pm__link"><span id="pmLink"></span><button class="btn btn--text" type="button" id="pmLc">링크 복사</button></p>
        <p class="pm__warn" id="pmWarn" hidden>홈페이지 비공개 차량이라 공개 전까지 고객은 링크를 열 수 없어요.</p>
        <div class="pm__btns">${aiOn ? html`<button class="btn" type="button" id="pmAi">AI로 다듬기</button>` : ''}<button class="btn" type="button" id="pmRe">처음 글로</button><button class="btn btn--main" type="button" id="pmCp">글 복사</button></div>
        <p class="pm__note">등록된 정보만 썼어요. 올리기 전에 사실과 맞는지 한 번 확인해 주세요.</p>
      </section>
    </div>`);

  let car = null, imgs = [], sel = [], cvs = [];
  const linkOf = () => taggedUrl(`car/?id=${encodeURIComponent(id)}`, CH[ch][2]);
  const showText = () => {
    $$('[data-ch]', box).forEach(b => b.setAttribute('aria-selected', b.dataset.ch === ch));
    $('#pmTx', box).value = drafts[`${id}:${ch}`] ?? template(ch, car, linkOf());
    $('#pmLink', box).textContent = linkOf();
    $('#pmWarn', box).hidden = !!car.published;
  };
  const paint = () => {
    const K = slidesFor(car);
    cvs = K.map((k, i) => { const c = document.createElement('canvas'); draw(c, k, car, imgs[sel[i]] || null, { host, i: i + 1, n: K.length }); return c; });
    set($('#pmGrid', box), html`${K.map((k, i) => html`<figure class="pm__card ${i === pick ? 'is-on' : ''}" data-i="${i}"><button type="button" class="pm__pv" aria-label="${SLIDES[k]} 카드 고르기"></button><figcaption><span>${i + 1}. ${SLIDES[k]}</span><button class="btn btn--text" type="button" data-dl="${i}">저장</button></figcaption></figure>`)}`);
    $$('.pm__pv', box).forEach((b, i) => b.append(cvs[i]));
    set($('#pmPh', box), imgs.length ? html`${imgs.map((m, j) => html`<button type="button" data-p="${j}" aria-pressed="${sel[pick] === j}" aria-label="사진 ${j + 1}"></button>`)}` : html`<p class="muted">등록된 사진이 없어요. 사진 없이 어두운 배경으로 만들었어요.</p>`);
    $$('[data-p]', box).forEach((b, j) => { const t = imgs[j]; if (t) { const c = document.createElement('canvas'); c.width = 120; c.height = 90; cover(c.getContext('2d'), t, 0, 0, 120, 90); b.append(c); } });
  };
  const load = async () => {
    const me = ++my; pick = 0;
    $$('[data-v]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === id)); $('#pmSel', box).value = id;
    set($('#pmGrid', box), html`<p class="muted pm__wait">사진을 불러오는 중</p>`); set($('#pmPh', box), '');
    const r = await api.loadVehicle(id); if (me !== my || !alive()) return;
    car = r.vehicle; showText();
    const M = r.media.filter(m => !m.hidden).slice(0, 12), coverId = car.cover?.mid;
    M.sort((a, b) => (b.id === coverId) - (a.id === coverId));
    const U = await api.mediaWithUrls(id, M).catch(() => []);
    imgs = (await Promise.all(U.map(async m => { try { const b = await (await fetch(m.l || m.m)).blob(); return await createImageBitmap(b); } catch { return null; } }))).filter(Boolean);
    if (me !== my || !alive()) return;
    await document.fonts?.ready;
    const K = slidesFor(car); sel = K.map((k, i) => imgs.length ? Math.min(i, imgs.length - 1) : -1); if (sel.length) sel[sel.length - 1] = 0; // 마지막 상담 안내는 대표 사진을 어둡게
    paint();
  };
  const save = (i) => new Promise(ok => cvs[i].toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `PARTNERS-${car.stockNo || id}-${i + 1}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); ok(); }, 'image/jpeg', .92));

  box.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t || !box.contains(t)) return;
    if (t.dataset.v) { if (t.dataset.v !== id) { id = t.dataset.v; history.replaceState(null, '', `#/ops/promo/${id}`); load(); } return; }
    if (t.dataset.ch) { drafts[`${id}:${ch}`] = $('#pmTx', box).value; ch = t.dataset.ch; localStorage.setItem('biz-promo-ch', ch); return showText(); }
    if (t.classList.contains('pm__pv')) { pick = +t.closest('[data-i]').dataset.i; $$('.pm__card', box).forEach((f, i) => f.classList.toggle('is-on', i === pick)); $$('[data-p]', box).forEach((b, j) => b.setAttribute('aria-pressed', sel[pick] === j)); return; }
    if (t.dataset.p) { sel[pick] = +t.dataset.p; const k = slidesFor(car); draw(cvs[pick], k[pick], car, imgs[sel[pick]], { host, i: pick + 1, n: k.length }); $$('[data-p]', box).forEach((b, j) => b.setAttribute('aria-pressed', sel[pick] === j)); return; }
    if (t.dataset.dl) return save(+t.dataset.dl);
    if (t.id === 'pmAll') return busy(t, '저장 중', async () => { for (let i = 0; i < cvs.length; i++) { await save(i); await new Promise(r => setTimeout(r, 350)); } toast(`카드 ${cvs.length}장을 저장했어요`); });
    if (t.id === 'pmCp') return toast(await copyText($('#pmTx', box).value) ? '글을 복사했어요' : '복사하지 못했어요', 'good');
    if (t.id === 'pmLc') return toast(await copyText(linkOf()) ? '링크를 복사했어요' : '복사하지 못했어요', 'good');
    if (t.id === 'pmRe') { delete drafts[`${id}:${ch}`]; return showText(); }
    if (t.id === 'pmAi') return busy(t, '작성 중', async () => {
      const at = `${id}:${ch}`, c0 = ch, v = car;
      try {
        const { facts } = await import('../../admin/js/ai.js');
        const out = String(await AI.ask({ task: 'copy', vid: id, data: { kind: CH[c0][1], name: fullName(v), price: v.price != null ? man(v.price) : '', facts: facts(v).f, options: v.condition?.options || '', flaws: flawT(v), emphasis: '' } }) || '').trim();
        if (!out) throw new Error('빈 결과');
        drafts[at] = c0 === 'insta' ? out : `${out}\n\n${taggedUrl(`car/?id=${encodeURIComponent(v.id)}`, CH[c0][2])}`;
        if (at === `${id}:${ch}`) showText();
        toast('AI가 다듬었어요. 사실과 맞는지 확인해 주세요', 'good');
      } catch (err) { toast(/문구 용도/.test(err?.message || '') ? '이 채널의 AI 글은 서버 업데이트 뒤에 쓸 수 있어요. 지금은 기본 글을 쓰세요' : (err?.message || 'AI 글을 만들지 못했어요'), 'bad'); }
    });
  });
  $('#pmTx', box).addEventListener('input', e => { drafts[`${id}:${ch}`] = e.target.value; });
  $('#pmSel', box).addEventListener('change', e => { id = e.target.value; history.replaceState(null, '', `#/ops/promo/${id}`); load(); });
  await load();
  return () => { my++; };
}
