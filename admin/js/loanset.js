// 할부·구매 비용 기준(homepageSettings/cost). 고객 화면의 '월 약 ○만원', 할부 예상, 구매 비용 계산의 처음 값이 된다
import { html, set, num, $, $$, toast } from '../../js/core/util.js';
import { loanTerms, monthlyGuess, rateAge, LOAN_MONTHS, LOAN_GUESS } from '../../js/core/calc.js';
import { read, write } from './suite.js';
import { head, sec, act } from './kit.js';
import { today } from './data.js';
import { currentUser } from './api.js';

const SAMPLE = 5000; // 미리보기용 차량 가격(만원)
export default async function (box, { label }) {
  const D = await read('homepageSettings', 'cost').catch(() => null) || {}, { updatedAt, ...keep } = D;
  const v = k => D[k] ?? '', rv = m => D.rates?.[m] ?? '';
  const f = (k, l, u, hint, val = v(k)) => html`<label class="f"><span>${l}</span><span class="unit"><input data-k="${k}" inputmode="decimal" value="${val}" placeholder="${hint || ''}"><i>${u}</i></span></label>`;
  set(box, html`${head(label, '고객 화면의 월 납입 예상과 구매 비용 계산에 쓰입니다. 고객에게는 항상 ‘예상’으로만 보입니다.')}
    ${sec('기간별 연이율', html`<div class="grid grid--2">${f('rate', '기본 금리', '%', String(LOAN_GUESS.rate))}${LOAN_MONTHS.map(m => f(`r${m}`, `${m}개월`, '%', '비우면 기본 금리', rv(m)))}</div><p class="muted">실제로 안내하는 금융사 조건을 넣어 주세요. 비운 기간은 기본 금리를 씁니다. 업무 앱 ‘오늘’에서 금리 하나만 바로 고칠 수 있고, 30일 넘게 확인하지 않으면 알려 줍니다.${D.rateAt ? ` 마지막 확인 ${D.rateAt}(${rateAge(D)}일 전).` : ''}</p>`)}
    ${sec('처음 보여 줄 조건', html`<div class="grid grid--2">${f('down', '선수금', '%', String(LOAN_GUESS.down))}<label class="f"><span>기간</span><select data-k="months">${LOAN_MONTHS.map(m => html`<option value="${m}" ${(+D.months || LOAN_GUESS.months) === m ? html`selected` : ''}>${m}개월</option>`)}</select></label></div><p class="muted" id="pv"></p>`)}
    ${sec('구매 비용 기본값', html`<div class="grid grid--2">${f('taxRate', '취득세율', '%', '예: 7')}${f('reg', '이전 등록 비용', '만원')}${f('fee', '수수료', '만원')}<label class="f f--w"><span>취득세 안내</span><input data-k="taxNote" maxlength="80" value="${v('taxNote')}" placeholder="지역·감면에 따라 다릅니다."></label></div><p class="muted">비우면 고객이 직접 입력합니다.</p>`)}
    <div class="ph__btns"><button class="btn btn--main" type="button" id="save">저장</button></div>`);
  const nv = x => { const t = String(x).trim(); return t === '' || !Number.isFinite(+t) ? null : +t; };
  const collect = () => {
    const g = k => $(`[data-k="${k}"]`, box).value, rates = {};
    for (const m of LOAN_MONTHS) { const x = nv(g(`r${m}`)); if (x != null) rates[m] = x; }
    const o = { ...keep, rate: nv(g('rate')), rates, down: nv(g('down')), months: +g('months'), taxRate: nv(g('taxRate')), reg: nv(g('reg')), fee: nv(g('fee')), taxNote: g('taxNote').trim().slice(0, 80), rateAt: today() };
    for (const k of Object.keys(o)) if (o[k] == null || o[k] === '') delete o[k];
    return o;
  };
  const bad = o => [o.rate, ...Object.values(o.rates)].some(x => x != null && (x < 0 || x > 30)) || (o.down != null && (o.down < 0 || o.down > 100)) || (o.taxRate != null && (o.taxRate < 0 || o.taxRate > 20));
  const preview = () => { const T = loanTerms(collect()); $('#pv', box).textContent = `예: ${num(SAMPLE)}만원 차량 → 선수금 ${T.down}%, ${T.months}개월, 연 ${T.rate}% 가정 시 월 약 ${num(monthlyGuess(SAMPLE, T))}만원`; };
  $$('[data-k]', box).forEach(i => i.addEventListener('input', preview)); preview();
  $('#save', box).onclick = async () => {
    if (!currentUser()?.owner) return toast('대표 계정만 바꿀 수 있습니다', 'bad'); // 할부 기본값은 대표만(규칙도 막는다)
    const o = collect(); if (bad(o)) return toast('금리 0~30%, 선수금 0~100%, 취득세율 0~20% 사이로 입력해 주세요.', 'bad');
    await act(() => write(['homepageSettings', 'cost'], o), '저장했습니다');
  };
}
