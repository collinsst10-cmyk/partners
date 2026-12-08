// 서류 사진으로 차량 정보 초안 채우기(AI). 개인정보를 가린 사진만 서버(ai, 작업 docs)로 보낸다
// 결과는 화면 입력칸에만 넣는다. 저장·공개는 관리자가 기존 저장 버튼으로 한다(공개 여부는 건드리지 않음)
import { $, $$, html, set, raw, setPath, toast } from '../../js/core/util.js';
import { modal, opts, busy } from './ui.js';
import { call } from './ai-service.js';
import { toField } from './docmap.js';

const KIND = { reg: '자동차등록증', insp: '성능·상태점검기록부', dash: '계기판' };
const LABEL = { model: '모델명', trim: '세부 등급', year: '연식', firstReg: '최초 등록일', km: '주행거리', plate: '차량번호', extColor: '외장 색상', inspectionNo: '점검기록부 번호', accident: '사고 이력', flood: '침수 이력', soh: '배터리 건강도' };
const HVL = { none: '없음 확인', yes: '있음', unknown: '미확인' };
const MAX = 1600, LIMIT = 1_900_000;
const show = (k, v) => k.endsWith('.v') ? HVL[v] || v : k === 'km' ? `${Number(v).toLocaleString()}km` : String(v ?? '');
const cur = (F, P, k) => k === 'P.plate' ? P.plate : k.split('.').reduce((o, x) => o?.[x], F);

function slot(i) {
  return html`<div class="dai__s" data-i="${i}"><div class="dai__h"><select data-kind aria-label="서류 종류">${opts(KIND, ['reg', 'insp', 'dash'][i])}</select><label class="btn btn--text">사진 고르기<input type="file" accept="image/*" hidden></label><button class="btn btn--text" type="button" data-undo hidden>가림 지우기</button></div><canvas hidden></canvas><p class="muted dai__e">사진 없음</p></div>`;
}
export function open(F, P, onApply) {
  const S = [{}, {}, {}];
  const d = modal(html`<div class="modal__in dai"><h2>서류 사진으로 채우기</h2>
    <p class="note">사진을 고른 뒤 <b>소유자 이름·주민등록번호·주소</b>를 마우스로 끌어 검게 가려 주세요. 가린 사진만 AI 서비스로 보내며, 원본 사진은 저장하거나 보내지 않습니다. 결과는 초안이며 확인 후 적용·저장해야 반영됩니다(자동 공개 없음).</p>
    <div class="dai__g">${[0, 1, 2].map(slot)}</div>
    <label class="chk"><input type="checkbox" id="daiOk"> 개인정보를 가렸고, 차량 정보 외에는 보이지 않습니다</label>
    <div class="modal__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" id="daiGo">분석</button></div><div id="daiR" aria-live="polite"></div></div>`, 'modal--lg');
  const draw = i => { const s = S[i], c = $(`[data-i="${i}"] canvas`, d), x = c.getContext('2d'); x.drawImage(s.img, 0, 0, c.width, c.height); x.fillStyle = '#000'; for (const r of s.masks) x.fillRect(...r); $(`[data-i="${i}"] [data-undo]`, d).hidden = !s.masks.length; };
  d.addEventListener('change', async e => {
    const f = e.target.files?.[0], el = e.target.closest('[data-i]'); if (!f || !el) return; const i = +el.dataset.i;
    const img = await createImageBitmap(f).catch(() => null); if (!img) return toast('사진을 열 수 없습니다', 'bad');
    const k = Math.min(1, MAX / Math.max(img.width, img.height)), c = $('canvas', el);
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.hidden = false; $('.dai__e', el).hidden = true;
    S[i] = { img, masks: [] }; draw(i);
  });
  // 끌어서 가리기
  let drag = null;
  const pt = (c, e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  d.addEventListener('pointerdown', e => { const c = e.target.closest('canvas'); if (!c) return; c.setPointerCapture(e.pointerId); drag = { c, i: +c.closest('[data-i]').dataset.i, p: pt(c, e) }; });
  d.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = pt(drag.c, e), [a, b] = drag.p; draw(drag.i); const g = drag.c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)); });
  d.addEventListener('pointerup', e => { if (!drag) return; const [x, y] = pt(drag.c, e), [a, b] = drag.p, r = [Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)]; if (r[2] > 4 && r[3] > 4) S[drag.i].masks.push(r); draw(drag.i); drag = null; });
  d.addEventListener('click', async e => {
    if (e.target.closest('[data-undo]')) { const i = +e.target.closest('[data-i]').dataset.i; S[i].masks = []; return draw(i); }
    const go = e.target.closest('#daiGo'); if (go) return run(go);
    const ap = e.target.closest('#daiApply'); if (ap) return apply();
  });
  let R = null;
  async function run(btn) {
    const used = [0, 1, 2].filter(i => S[i].img); if (!used.length) return toast('서류 사진을 1장 이상 골라 주세요', 'bad');
    if (!$('#daiOk', d).checked) return toast('개인정보를 가렸는지 확인해 주세요', 'bad');
    const kinds = used.map(i => $(`[data-i="${i}"] [data-kind]`, d).value), images = used.map(i => { const c = $(`[data-i="${i}"] canvas`, d); let q = .85, u; do { u = c.toDataURL('image/jpeg', q); q -= .15; } while (u.length > LIMIT && q > .3); return u; });
    if (images.some(u => u.length > LIMIT)) return toast('사진이 너무 큽니다', 'bad');
    const t0 = performance.now();
    await busy(btn, '분석 중…', async () => {
      try { const r = await call('run', { task: 'docs', data: { kinds }, images }); R = { ...r.text, kinds, sec: ((performance.now() - t0) / 1000).toFixed(1), cost: r.cost }; result(); }
      catch (err) { set($('#daiR', d), html`<p class="note note--bad">${err.message}</p>`); }
    });
  }
  function result() {
    const rows = R.items.map((x, n) => ({ ...x, n, to: toField(x.field, x.value) }));
    const conflict = new Set(R.conflicts);
    set($('#daiR', d), html`<h3>분석 결과 <small class="muted">${R.sec}초${R.cost != null ? ` · 약 ${Math.round(R.cost * 10) / 10}원` : ''}</small></h3>
      ${R.conflicts.length ? html`<p class="note note--bad">서류마다 값이 다른 항목: ${R.conflicts.map(k => LABEL[k]).join(', ')}. 원문을 확인하고 하나만 고르세요.</p>` : ''}
      <table class="tbl dai__t"><thead><tr><th>적용</th><th>항목</th><th>AI가 읽은 값</th><th>원문 근거</th><th>지금 값</th></tr></thead><tbody>${rows.map(r => html`<tr class="${r.to ? '' : 'is-off'}"><td>${r.to ? raw(`<input type="${conflict.has(r.field) ? 'radio' : 'checkbox'}" name="dai-${r.field}" data-n="${r.n}" ${conflict.has(r.field) ? '' : 'checked'} aria-label="${LABEL[r.field]} 적용">`) : '형식 불일치'}</td><td>${LABEL[r.field]}</td><td>${r.to ? show(r.to[0], r.to[1]) : r.value}</td><td><q>${r.evidence}</q> <small class="muted">${KIND[R.kinds[r.doc]] || ''}</small></td><td>${r.to ? show(r.to[0], cur(F, P, r.to[0])) || '비어 있음' : ''}</td></tr>`)}</tbody></table>
      ${R.missing.length ? html`<p class="muted">미확인(서류에서 찾지 못함): ${R.missing.map(k => LABEL[k]).join(', ')}</p>` : ''}
      <div class="modal__btns"><button class="btn btn--main" type="button" id="daiApply" ${rows.some(r => r.to) ? '' : raw('disabled')}>고른 값 입력칸에 넣기</button></div>`);
  }
  function apply() {
    const pick = $$('#daiR input:checked', d).map(i => R.items[+i.dataset.n]); let n = 0;
    for (const x of pick) { const t = toField(x.field, x.value); if (!t) continue; if (t[0] === 'P.plate') P.plate = t[1]; else setPath(F, t[0], t[1]); n++; }
    // 모델이 바뀌어 등급 목록에 없는 등급이면 그대로 직접 입력값으로 둔다
    if (n) { onApply(n); d.close(); toast(`${n}개 항목을 넣었습니다. 확인 후 저장해 주세요`); }
  }
  return d;
}
