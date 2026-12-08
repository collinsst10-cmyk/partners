// 매물: 목록, 빠른 수정(상태·공개·가격·주행거리·메모), 새 차량 초안. 세부 정보 입력은 PC 관리자에서 한다.
import { html, set, $, man, km, num, uid, toast, copyText } from '../../js/core/util.js';
import { fs, demo } from '../../js/core/firebase.js';
import { fullName, STATUS, STATUS_ORDER, TESLA, newVehicle, newPrivate } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';
import { bar, ic, chip, empty, coverImg, fillCovers, busy, ask } from './ui.js';

export default async function (box, ctx) {
  const [name, id, sub] = ctx.parts;
  if (name === 'new') return draft(box, ctx);
  if (name === 'car' && id && sub === 'photos') return (await import('./shoot.js')).photos(box, ctx, id);
  if (name === 'car' && id) return detail(box, ctx, id);
  return list(box, ctx);
}

/* ---------- 목록 ---------- */
const evText = v => [v.ev?.soh != null && `SOH ${v.ev.soh}%`, v.ev?.range != null && `완충 ${num(v.ev.range)}km`].filter(Boolean).join(' · ');
const FILTERS = [['live', '판매 중'], ['preparing', '준비 중'], ['contract', '계약 진행'], ['sold', '판매 완료'], ['all', '전체']];
const pass = (v, f) => f === 'all' || (f === 'live' ? v.status === 'available' : v.status === f);
let lastFilter = 'live';

async function list(box) {
  const vs = (await api.listVehicles()).filter(v => !v.isTest && !v.deletedAt)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  const st = { f: lastFilter, q: '' };
  const draw = () => {
    const q = st.q.toLowerCase(), show = vs.filter(v => pass(v, st.f) && (!q || `${fullName(v)} ${v.stockNo} ${v.year || ''} ${v.extColor}`.toLowerCase().includes(q)));
    set($('#res', box), show.length ? html`<ul class="cars">${show.map(v => html`<li><a class="car" href="#/car/${v.id}">
        <span class="car__img">${coverImg(v)}<span class="car__n">${v.photoCount || 0}장</span></span>
        <span class="car__m"><span class="car__top">${chip(v.status)}${v.published ? '' : html`<span class="chip chip--off">비공개</span>`}</span>
          <b>${fullName(v)}</b><small class="muted">${v.stockNo} · ${v.year || '연식 미입력'} · ${km(v.km)}</small>
          ${evText(v) ? html`<small class="ev">${evText(v)}</small>` : ''}<span class="price">${man(v.price)}</span></span></a></li>`)}</ul>` : empty('해당하는 차량이 없습니다'));
    fillCovers(box, show);
  };
  set(box, html`${bar('매물', { right: html`<a class="bar__btn" href="#/new" aria-label="차량 등록">${ic('plus')}</a>` })}<section class="pad">
    <input class="search" type="search" placeholder="모델, 재고번호, 색상 검색" aria-label="검색" id="q">
    <div class="filters">${FILTERS.map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t} <small>${vs.filter(v => pass(v, k)).length}</small></button>`)}</div>
    <div id="res"></div></section>`);
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st.f = lastFilter = b.dataset.f; box.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  $('#q', box).oninput = e => { st.q = e.target.value.trim(); draw(); };
  draw();
}

/* ---------- 빠른 수정 ---------- */
const publicUrl = id => new URL(`../car/?id=${encodeURIComponent(id)}`, location.href).href;

async function detail(box, { alive }, id) {
  let r = await api.loadVehicle(id); if (!alive()) return;
  if (!r) return set(box, html`${bar('매물', { back: '#/cars' })}<section class="pad">${empty('삭제된 차량입니다')}</section>`);
  const draw = () => {
    const v = r.vehicle, e = v.ev || {};
    set(box, html`${bar(fullName(v), { back: '#/cars' })}
      <a class="hero" href="#/car/${id}/photos">${coverImg(v)}<span class="hero__cta">${ic('shoot')} 사진 ${v.photoCount || 0}장 · 촬영·정리</span></a>
      <section class="pad">
        <p class="sub">${chip(v.status)} <span class="muted">${v.stockNo} · ${v.year || '연식 미입력'} · ${v.trim || '등급 미입력'}</span></p>
        <form class="card form" id="qf">
          <fieldset class="f"><legend>판매 상태</legend><div class="segs">${STATUS_ORDER.map(s => html`<label><input type="radio" name="status" value="${s}" ${v.status === s ? 'checked' : ''}><span>${STATUS[s]}</span></label>`)}</div></fieldset>
          <label class="sw"><input type="checkbox" name="published" ${v.published ? 'checked' : ''} ${v.status === 'preparing' ? 'disabled' : ''}><span><b>홈페이지 공개</b><small class="muted">${v.status === 'preparing' ? '판매 준비 중에는 공개할 수 없습니다' : '끄면 고객 화면에서 바로 내려갑니다'}</small></span></label>
          <div class="grid2"><label class="f"><span>판매 가격(만원)</span><input name="price" type="number" inputmode="numeric" min="0" step="10" value="${v.price ?? ''}"></label>
            <label class="f"><span>주행거리(km)</span><input name="km" type="number" inputmode="numeric" min="0" value="${v.km ?? ''}"></label></div>
          <label class="f" id="why" hidden><span>가격 변경 이유(관리자만 봄)</span><input name="reason" placeholder="예: 시세 하락 반영"></label>
          <button class="btn btn--main btn--block" type="submit">저장</button>
        </form>
        <div class="card"><h2 class="h h--in">배터리·주행</h2><dl class="dl"><dt>배터리 SOH</dt><dd>${e.soh != null ? `${e.soh}%` : '미확인'}${e.sohDate ? html` <small class="muted">${e.sohDate}</small>` : ''}</dd><dt>완충 주행가능거리</dt><dd>${e.range != null ? `${num(e.range)}km` : '미확인'}</dd></dl><p class="muted small">배터리 정보와 세부 사양은 PC 관리자에서 수정합니다.</p></div>
        <form class="card form" id="mf"><label class="f"><span>내부 메모(고객에게 보이지 않음)</span><textarea name="memo" rows="3" maxlength="2000" placeholder="예: 앞범퍼 도색 예정, 키 2개">${r.priv.memo || ''}</textarea></label><button class="btn btn--block" type="submit">메모 저장</button></form>
        <div class="acts acts--wrap">
          ${v.published ? html`<button class="btn" type="button" id="share">${ic('share')} 고객에게 링크 보내기</button><a class="btn" href="${publicUrl(id)}" target="_blank" rel="noopener">고객 화면 보기</a>` : ''}
          <a class="btn" href="../admin/#/vehicles/${id}">PC 관리자에서 열기</a>
        </div>
      </section>`);
    fillCovers(box, [v]);
    const f = $('#qf', box);
    f.price.oninput = () => { $('#why', box).hidden = +f.price.value === v.price || !f.price.value; };
    f.addEventListener('change', e => { if (e.target.name === 'status') { const p = e.target.value === 'preparing'; f.published.disabled = p; if (p) f.published.checked = false; } });
    f.onsubmit = ev => {
      ev.preventDefault();
      const patch = { status: f.status.value, published: f.published.checked, price: f.price.value === '' ? null : Math.round(+f.price.value), km: f.km.value === '' ? null : Math.round(+f.km.value) };
      if (patch.status === 'sold' && v.status !== 'sold') patch.published = v.published;
      busy($('[type=submit]', f), '저장 중…', async () => {
        if (patch.status === 'sold' && v.status !== 'sold' && !await ask('판매 완료로 바꿀까요?', '추천 차량에서 빠지고 고객 화면에는 판매 완료로 보입니다.', '판매 완료')) return;
        try { await api.quick(id, patch, undefined, f.reason.value.trim()); toast('저장했습니다'); r = await api.loadVehicle(id); if (alive()) draw(); }
        catch (err) {
          if (err instanceof api.PublishError) toast(`공개하려면 먼저 채워야 합니다: ${err.problems.map(p => p.label).join(', ')} (PC 관리자에서 입력)`, 'bad');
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
      const url = publicUrl(id), text = `${fullName(v)} ${man(v.price)}${e.soh != null ? ` · 배터리 SOH ${e.soh}%` : ''}`;
      if (navigator.share) { try { await navigator.share({ title: fullName(v), text, url }); } catch {} }
      else { await copyText(`${text}\n${url}`); toast('링크를 복사했습니다'); }
    };
  };
  draw();
}

/* ---------- 새 차량 초안 ---------- */
// 판매 준비 중·비공개로만 만든다. 사진을 찍은 뒤 세부 정보는 PC에서 채운다
async function draft(box, { alive }) {
  const F = newVehicle(), P = newPrivate();
  let aiOk = false;
  if (!demo) try { const m = await import('../../admin/js/ai-service.js'); aiOk = m.ready(await m.settings()); } catch {}
  if (!alive()) return;
  const draw = () => {
    const trims = TESLA[F.model] || [];
    set(box, html`${bar('차량 등록', { back: '#/cars' })}<section class="pad">
      <p class="muted">기본 정보만 넣고 바로 사진을 찍을 수 있습니다. 판매 준비 중(비공개)으로 만들어지며, 나머지 정보는 PC 관리자에서 채웁니다.</p>
      ${aiOk ? html`<button class="btn btn--block" type="button" id="doc">서류 사진으로 채우기(AI)</button><p class="muted small">등록증·점검기록부·계기판 사진을 AI가 읽어 초안을 만듭니다. 소유자 이름·주민번호·주소는 손가락으로 가린 뒤 보냅니다.</p>` : ''}
      <form class="card form" id="nf">
        <label class="f"><span>모델</span><select name="model" required><option value="">선택</option>${Object.keys(TESLA).map(m => html`<option ${F.model === m ? 'selected' : ''}>${m}</option>`)}</select></label>
        <label class="f"><span>세부 등급</span><select name="trim"><option value="">선택</option>${trims.map(t => html`<option ${F.trim === t ? 'selected' : ''}>${t}</option>`)}${F.trim && !trims.includes(F.trim) ? html`<option selected>${F.trim}</option>` : ''}</select></label>
        <div class="grid2"><label class="f"><span>연식</span><input name="year" type="number" inputmode="numeric" min="2012" max="2030" value="${F.year ?? ''}"></label>
          <label class="f"><span>주행거리(km)</span><input name="km" type="number" inputmode="numeric" min="0" value="${F.km ?? ''}"></label></div>
        <div class="grid2"><label class="f"><span>외장 색상</span><input name="extColor" value="${F.extColor}"></label>
          <label class="f"><span>희망 판매가(만원)</span><input name="price" type="number" inputmode="numeric" min="0" step="10" value="${F.price ?? ''}"></label></div>
        <label class="f"><span>차량번호(관리자만 봄)</span><input name="plate" value="${P.plate}" autocomplete="off"></label>
        <button class="btn btn--main btn--block" type="submit">만들고 사진 찍기</button>
      </form></section>`);
    const f = $('#nf', box);
    const read = () => { F.model = f.model.value; F.trim = f.trim.value; F.year = f.year.value ? +f.year.value : null; F.km = f.km.value === '' ? null : +f.km.value; F.extColor = f.extColor.value.trim(); F.price = f.price.value ? +f.price.value : null; P.plate = f.plate.value.trim(); };
    f.model.onchange = () => { read(); F.trim = ''; draw(); };
    const doc = $('#doc', box); if (doc) doc.onclick = () => { read(); import('../../admin/js/docai.js').then(m => m.open(F, P, () => draw())); };
    f.onsubmit = e => {
      e.preventDefault(); read(); const vid = uid();
      busy($('[type=submit]', f), '만드는 중…', async () => {
        try { await api.saveVehicle({ id: vid, isNew: true, data: { ...F, status: 'preparing', published: false }, priv: { ...P }, media: [], look: null, removed: [], baseRev: 0 }); toast('차량을 만들었습니다. 사진을 찍어 주세요'); location.hash = `#/car/${vid}/photos`; }
        catch (err) { toast(api.errText(err), 'bad'); }
      });
    };
  };
  draw();
}
