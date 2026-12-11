// 사진으로 채우기(선택 기능). 차량 화면·번호판 사진을 찍거나 올리면 AI(ai 함수, 작업 docs)가 읽어 입력칸 초안을 만든다
// 종이 서류 없이 차에서 바로 읽는다(개인정보 없음). 결과는 입력칸에만 넣고 저장은 기존 저장 버튼으로 한다
import { $, $$, html, set, setPath, toast } from '../../js/core/util.js';
import { TESLA, HW, AP } from '../../js/core/model.js';
import { EXT_COLORS } from '../../js/core/colors.js';
import { sheet, ic } from './ui.js';
import * as api from '../../admin/js/api.js';
import { mediaPath } from '../../js/core/firebase.js';
import { toField, vinInfo, fullRange, matchTrim } from '../../admin/js/docmap.js';
import { optKey, optName, OPT_MANAGED } from '../../js/core/options.js';

export const KINDS = {
  soft: { title: '소프트웨어 화면', guide: '터치스크린에서 차량 아이콘 → 소프트웨어. 차량 이름·주행거리·차대번호가 보이게, "추가 차량 정보"를 눌러 함께 찍으면 더 많이 채워집니다.' },
  charge: { title: '충전 화면', guide: '터치스크린 충전 화면이나 테슬라 앱 첫 화면. 배터리 %와 주행가능거리(km)가 보이게. 80% 이상 충전된 상태에서 정확합니다.' },
  car: { title: '번호판 사진', guide: '번호판이 또렷하게 보이는 차량 앞이나 뒤 사진.' },
};
// 이미 올린 차량 사진 가운데 읽을 만한 구도(사진 화면에서 분류한 값)
const FROM = { soft: ['display'], charge: ['battery', 'display'], car: ['front', 'rear', 'f45', 'r45'] };
const LABEL = { model: '모델', trim: '세부 등급', year: '연식', km: '주행거리', 'P.plate': '차량번호', extColor: '외장 색상', 'tesla.hw': '하드웨어', 'tesla.ap': 'AP', 'ev.range': '완충 주행거리' };
const MAX = 1600, LIMIT = 1_900_000;
const show = (k, v) => k.startsWith('opt.') ? optName(v) : k === 'km' || k === 'ev.range' ? `${Number(v).toLocaleString()}km` : k === 'tesla.hw' ? HW[v] : k === 'tesla.ap' ? AP[v] : String(v);
const cur = (F, P, k) => k.startsWith('opt.') ? '' : k === 'P.plate' ? P.plate : k.split('.').reduce((o, x) => o?.[x], F);

// AI 항목 → 화면에 넣을 값 목록 [{ key, value, note }]. 차대번호·배터리 잔량은 계산에만 쓰고 저장하지 않는다
export function toRows(items, F) {
  const got = {}, X = {};
  for (const x of items) { const t = toField(x.field, x.value); if (!t) continue; if (t[0].startsWith('X.')) X[t[0].slice(2)] = t[1]; else if (!(t[0] in got)) got[t[0]] = t[1]; }
  const rows = [], add = (key, value, note = '') => { if (value != null && value !== '' && !rows.some(r => r.key === key)) rows.push({ key, value, note }); };
  const vi = vinInfo(X.vin);
  add('model', got.model || vi?.model, got.model ? '' : '차대번호로 계산');
  const model = rows[0]?.key === 'model' ? rows[0].value : F.model;
  if (got.trim) add('trim', matchTrim(got.trim, TESLA[model] || []) || got.trim);
  add('year', vi?.year, '차대번호 기준. 등록증 연식과 다르면 고치세요');
  for (const k of ['km', 'tesla.hw', 'tesla.ap', 'P.plate']) add(k, got[k]);
  if (got.extColor) { const c = EXT_COLORS.find(c => got.extColor.replace(/\s/g, '').includes(c.name.replace(/\s/g, ''))); add('extColor', c ? c.name : got.extColor); }
  // 화면에 적힌 프로세서·구매 옵션 → 주요 옵션(대표가 넣기를 눌러야 확인으로 들어간다)
  for (const t of [X.mcu, ...String(X.opts || '').split(/[,·\n]+/)]) { const c = t && optKey(t.trim()); if (c && OPT_MANAGED.includes(c[0])) add('opt.' + c[0], c[0]); }
  const full = fullRange(X.rangeNow, X.battPct);
  add('ev.range', full, X.battPct === 100 ? '' : `${X.rangeNow}km ÷ ${X.battPct}% 로 계산`);
  return { rows, low: X.rangeNow && !full };
}
async function shrink(file) {
  // 올린 사진(주소에서 받은 것)도 읽도록, 바로 열리지 않는 형식은 img 요소로 한 번 더 연다
  const img = await createImageBitmap(file).catch(() => new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('사진을 열지 못했습니다')); }; im.src = u; }));
  const k = Math.min(1, MAX / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let q = .85, u; do { u = c.toDataURL('image/jpeg', q); q -= .15; } while (u.length > LIMIT && q > .3);
  return u;
}
// 올린 사진 가운데 이 종류로 읽을 후보(구도 우선순위 순)
const candsOf = (kind, car) => (car?.media || []).filter(m => FROM[kind].includes(m.shot)).sort((a, b) => FROM[kind].indexOf(a.shot) - FROM[kind].indexOf(b.shot)).slice(0, 8);
export const hasCands = (kind, car) => candsOf(kind, car).length > 0;
const blobOf = async (vid, m) => { const x = await fetch(await api.adminUrl(mediaPath(vid, m.id, 'l'))); if (!x.ok) throw new Error('사진을 불러오지 못했습니다'); return x.blob(); };
const CK = vid => `biz.snap.${vid}`;
// 자동 읽기: 1단계에서 올린 사진을 고르지 않아도 읽어 둔다. 같은 사진은 다시 보내지 않는다(기기에 결과 보관)
// 소프트웨어 화면은 디스플레이 사진 최대 3장을 한 번에, 충전·번호판은 가장 맞는 한 장만
export async function autoRead(kind, car) {
  const c = candsOf(kind, car).slice(0, kind === 'soft' ? 3 : 1); if (!c.length) return null;
  const ids = c.map(m => m.id).join(','); let all = {}; try { all = JSON.parse(localStorage.getItem(CK(car.vid)) || '{}') || {}; } catch {}
  if (all[kind]?.ids === ids) return all[kind].items;
  const images = []; for (const m of c) images.push(await shrink(await blobOf(car.vid, m)));
  const { call } = await import('../../admin/js/ai-service.js');
  const items = (await call('run', { task: 'docs', data: { kinds: c.map(() => kind) }, images })).text.items || [];
  try { all = JSON.parse(localStorage.getItem(CK(car.vid)) || '{}') || {}; all[kind] = { ids, items }; localStorage.setItem(CK(car.vid), JSON.stringify(all)); } catch {}
  return items;
}
// 읽은 값 가운데 지금 입력값과 다른(새로 넣을) 항목 수
export const freshCount = (items, F, P) => toRows(items || [], F).rows.filter(x => x.key.startsWith('opt.') ? P.optCheck?.[x.value]?.s !== 'yes' : String(cur(F, P, x.key) ?? '') !== String(x.value)).length;
export function open(kind, F, P, onApply, car, pre) {
  const K = KINDS[kind], cands = candsOf(kind, car);
  const d = sheet(html`<h2>${K.title}</h2><p class="muted small">${K.guide}</p>
    <div class="sheet__grid"><label class="btn btn--main">${ic('shoot')} 찍기<input type="file" accept="image/*" capture="environment" hidden></label><label class="btn">올리기<input type="file" accept="image/*" hidden></label></div>
    ${cands.length ? html`<p class="snapc__t">올린 사진에서 고르기</p><div class="snapc">${cands.map((m, i) => html`<button type="button" data-c="${i}" aria-label="올린 사진 ${i + 1}"><img data-ci="${i}" alt="" decoding="async"></button>`)}</div>` : ''}
    <div id="snapR" aria-live="polite"></div>`);
  cands.forEach((m, i) => api.adminUrl(mediaPath(car.vid, m.id, 's')).then(u => { const im = $(`[data-ci="${i}"]`, d); if (im) im.src = u; }).catch(() => {}));
  const R = $('#snapR', d); let rows = [];
  const showRows = items => {
      const out = toRows(items, F); rows = out.rows;
      if (!rows.length) return set(R, html`<p class="note note--bad small">읽은 값이 없습니다. 글자가 또렷하게 보이게 다시 찍어 주세요.${out.low ? ' 배터리가 80% 이상일 때 완충 주행거리를 계산합니다.' : ''}</p>`);
      set(R, html`<ul class="snap">${rows.map((x, i) => html`<li><label><input type="checkbox" data-n="${i}" checked><span><small>${LABEL[x.key] || '주요 옵션'}</small><b>${show(x.key, x.value)}</b>${x.note ? html`<em>${x.note}</em>` : ''}${cur(F, P, x.key) && String(cur(F, P, x.key)) !== String(x.value) ? html`<em>지금 값: ${show(x.key, cur(F, P, x.key))}</em>` : ''}</span></label></li>`)}</ul>
        ${out.low ? html`<p class="muted small">완충 주행거리는 배터리 80% 이상일 때 계산합니다.</p>` : ''}
        <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" id="snapOk">넣기</button></div>`);
  };
  const run = async get => {
    set(R, html`<div class="empty"><span class="spin" aria-hidden="true"></span><p>사진을 읽는 중…</p></div>`);
    try {
      const url = await shrink(await get()); if (url.length > LIMIT) throw new Error('사진이 너무 큽니다');
      const { call } = await import('../../admin/js/ai-service.js');
      showRows((await call('run', { task: 'docs', data: { kinds: [kind] }, images: [url] })).text.items);
    } catch (err) { set(R, html`<p class="note note--bad small">${err.message || '사진을 읽지 못했습니다'}</p>`); }
  };
  d.addEventListener('change', e => { const file = e.target.files?.[0]; if (!file || e.target.type !== 'file') return; e.target.value = ''; run(() => file); });
  d.addEventListener('click', e => {
    const c = e.target.closest('[data-c]');
    if (c) { $$('[data-c]', d).forEach(b => b.setAttribute('aria-pressed', b === c)); return run(() => blobOf(car.vid, cands[+c.dataset.c])); }
    if (!e.target.closest('#snapOk')) return;
    const pick = $$('input:checked', R).map(i => rows[+i.dataset.n]);
    for (const x of pick) {
      if (x.key.startsWith('opt.')) (P.optCheck ||= {})[x.value] = { s: 'yes', src: 'ai' };
      else if (x.key === 'P.plate') P.plate = x.value;
      else if (x.key === 'model') { if (F.model !== x.value) F.trim = ''; F.model = x.value; }
      else if (x.key === 'extColor') { F.extColor = x.value; F.extColorCode = EXT_COLORS.find(c => c.name === x.value)?.code || ''; }
      else setPath(F, x.key, x.value);
    }
    if (pick.length) { onApply(pick.map(x => x.key)); toast(`${pick.length}개 항목을 넣었습니다`); }
    d.close();
  });
  // 자동으로 읽어 둔 값이 있으면 바로 보여 준다(넣기만 누르면 된다)
  if (pre?.length) { set(R, html``); showRows(pre); R.insertAdjacentHTML('afterbegin', '<p class="snapc__t">올린 사진에서 읽은 값</p>'); }
  return d;
}
