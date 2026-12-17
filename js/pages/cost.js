// 구매 비용: 총비용, 할부, 에너지 비용, 장기 소유 비용, 대차. 입력값은 이 화면에만 있고 저장하지 않는다
import { $, $$, set, html, num, man, copyText, toast } from '../core/util.js';
import { configured } from '../core/firebase.js';
import * as S from '../core/suite-api.js';
import { fullName } from '../core/model.js';
import { contactLinks, shareLink } from '../core/detail.js';
import { to } from '../core/site.js';
import { track, trackOnce } from '../core/track.js';
import { loanPlan, totalCost, energy, ownership, loanTerms } from '../core/calc.js';

const r = n => num(Math.round(n));
export default async function (root, { home, dealer }) {
  const q = new URLSearchParams(location.search), id = q.get('id') || '';
  const v = configured && /^[a-z0-9]{6,40}$/.test(id) ? await S.getVehicleLite(id).catch(() => null) : null;
  const D = (configured && await S.getCostDefaults().catch(() => null)) || {};
  const LT = loanTerms(D);
  const car = v && v.status !== 'sold' ? v : null, c = contactLinks(dealer, home);
  // 관리자가 기본값을 등록하지 않은 항목은 비워 두고 이용자가 입력한다
  const s = { price: car?.price ?? 4000, taxRate: D.taxRate ?? '', reg: car?.fees?.length ? 0 : D.reg ?? '', fee: car?.fees?.length ? 0 : D.fee ?? '', // 차량별 안내 비용이 있으면 기본값을 더하지 않는다 deliver: '', etc: '', trade: '',
    down: LT.down, rate: LT.rate, months: LT.months, inc: false,
    kmYear: 15000, kmpl: 12, fuel: D.fuel ?? 1700, eff: 5.5, homeP: D.homePrice ?? 250, pubP: D.publicPrice ?? 350, homeR: 60, loss: 10,
    ins: '', tax: '', maint: '', resid: '', years: 3 };
  // 공유받은 계산 조건(숫자만)
  const KEYS = Object.keys(s); for (const k of KEYS) { const x = q.get(k); if (x != null && x !== '' && Number.isFinite(+x) && k !== 'inc') s[k] = +x; }
  if (car) s.price = car.price;
  // 금리를 직접 바꾸지 않았으면 기간을 고를 때 관리자가 정한 기간별 금리를 쓴다
  let ownRate = q.has('rate') && !q.has('months');
  if (!ownRate && !q.has('rate')) s.rate = LT.rates[s.months] ?? s.rate;
  const rateOf = m => ownRate ? s.rate : LT.rates[m] ?? s.rate;
  const fixed = (car?.fees || []).map(f => ({ name: f.name, amount: f.amount }));
  const I = (k, l, u, hint) => html`<label class="cf"><span>${l}</span><span class="cf__i"><input data-k="${k}" inputmode="decimal" value="${s[k]}" placeholder="직접 입력"><i>${u}</i></span>${hint ? html`<small>${hint}</small>` : ''}</label>`;
  const R = (k, l, min, max, step, u) => html`<label class="cf cf--r"><span>${l} <output data-o="${k}"></output></span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}" data-u="${u}"></label>`;
  set(root, html`<section class="pg pg--cost">
    <div class="cgrid"><div class="cforms">
      <section class="cs fp"><div class="pg__head"><h1>구매 비용 계산</h1>${car ? html`<p><a class="link" href="${to('car/?id=' + car.id)}">${fullName(car)}</a> <span class="muted">${man(car.price)}</span></p>` : html`<p class="muted">차량을 고르면 실제 판매 가격으로 계산합니다. <a class="link" href="${to('cars/')}">차량 보기</a></p>`}</div><h2>총 구매 비용</h2>${car ? html`<p class="cf__fix"><span>차량 가격 <small>확정</small></span><b>${man(car.price)}</b></p>` : I('price', '차량 가격', '만원')}${fixed.map(f => html`<p class="cf__fix"><span>${f.name} <small>판매자 안내</small></span><b>${man(f.amount)}</b></p>`)}
        <div class="cf2">${I('taxRate', '취득세율', '%', D.taxNote || '지역·감면에 따라 다릅니다. 확인한 세율을 입력해 주세요.')}${I('reg', '이전 등록 비용', '만원')}${I('fee', '수수료', '만원')}${I('deliver', '탁송 비용', '만원')}${I('etc', '기타', '만원')}${I('trade', '기존 차량 대차', '만원', '예상 금액입니다. 실제 매입가는 실차 확인 후 정해집니다.')}</div></section>
      <section class="cs fp"><h2>할부</h2><div class="cf2 cf2--r">${R('down', '선수금', 0, 100, 5, '%')}${R('rate', '예상 연이율', 0, 15, .1, '%')}</div><fieldset class="cseg"><legend>기간</legend>${[24, 36, 48, 60].map(m => html`<label><input type="radio" name="mon" value="${m}" ${s.months === m ? html`checked` : ''}><span>${m}개월</span></label>`)}</fieldset><label class="cchk"><input type="checkbox" id="inc"> 부대비용을 할부 원금에 포함</label><div id="plans"></div><p class="muted">원리금 균등 상환 기준의 예상값입니다. 특정 금융사의 상품이나 확정 금리가 아니며 심사에 따라 달라집니다.</p></section>
      <section class="cs fp"><h2>지금 차와 에너지 비용 비교</h2><div class="cf2">${I('kmYear', '연간 주행거리', 'km')}${I('kmpl', '지금 차 연비', 'km/L')}${I('fuel', '연료 가격', '원/L')}${I('eff', '테슬라 전비', 'km/kWh')}${I('homeP', '집 충전 단가', '원/kWh')}${I('pubP', '공용 충전 단가', '원/kWh')}</div><div class="cf2 cf2--r">${R('homeR', '집 충전 비중', 0, 100, 5, '%')}${R('loss', '충전 손실률', 0, 25, 1, '%')}</div><div id="eng"></div></section>
      <section class="cs fp"><h2>장기 소유 비용</h2><fieldset class="cseg"><legend>기간</legend>${[1, 3, 5].map(y => html`<label><input type="radio" name="yr" value="${y}" ${s.years === y ? html`checked` : ''}><span>${y}년</span></label>`)}</fieldset><div class="cf2">${I('ins', '보험료', '만원/년')}${I('tax', '자동차세', '만원/년')}${I('maint', '정비비', '만원/년')}${I('resid', '그때 예상 잔존 가치', '만원', '확정된 미래 가격이 아니라 직접 정한 가정입니다.')}</div><div id="own"></div></section>
    </div><aside class="csum fp" id="sum" aria-live="polite"></aside></div></section>`);
  const n = k => s[k] === '' ? 0 : +s[k];
  const model = () => {
    const items = [...fixed, { name: '취득세(예상)', amount: s.price * n('taxRate') / 100 }, { name: '이전 등록', amount: n('reg') }, { name: '수수료', amount: n('fee') }, { name: '탁송', amount: n('deliver') }, { name: '기타', amount: n('etc') }].filter(i => i.amount);
    const T = totalCost({ price: s.price, items, tradeIn: n('trade') }), down = s.price * s.down / 100;
    const plan = m => loanPlan({ price: s.price, down, rate: m === s.months ? s.rate : rateOf(m), months: m, extra: T.extra, includeExtra: s.inc });
    const E = energy({ kmYear: n('kmYear'), kmpl: n('kmpl'), fuelPrice: n('fuel'), eff: n('eff'), homePrice: n('homeP'), publicPrice: n('pubP'), homeRatio: s.homeR, loss: s.loss });
    return { items, T, down, P: plan(s.months), plans: [...new Set([36, 48, 60, s.months])].sort((a, b) => a - b).map(m => [m, plan(m)]), E };
  };
  function draw() {
    const { items, T, down, P, plans, E } = model(), known = [s.taxRate, s.reg].every(x => x !== '');
    $$('[data-o]', root).forEach(o => { const k = o.dataset.o; o.textContent = k === 'down' ? `${s.down}% (${r(down)}만원)` : `${s[k]}%`; });
    set($('#plans'), html`<table class="ctab"><thead><tr><th>기간</th><th>월 납입</th><th>총 이자</th><th>총 납입</th></tr></thead><tbody>${plans.map(([m, p]) => html`<tr ${m === s.months ? html`class="on"` : ''}><td>${m}개월<small>연 ${m === s.months ? s.rate : rateOf(m)}%</small></td><td><b>${r(p.pay)}만원</b></td><td>${r(p.interest)}만원</td><td>${r(p.total)}만원</td></tr>`)}</tbody></table>${P.over ? html`<p class="cwarn">선수금이 차량 가격보다 ${r(P.over)}만원 많습니다.</p>` : ''}`);
    set($('#eng'), E ? html`<dl class="crow"><div><dt>지금 차 연료비</dt><dd>연 ${r(E.fuel / 10000)}만원</dd></div><div><dt>테슬라 충전비</dt><dd>연 ${r(E.ev / 10000)}만원</dd></div><div><dt>월평균 차이</dt><dd>${r(Math.abs(E.month) / 10000)}만원 ${E.diff >= 0 ? '적게' : '더'} 듦</dd></div></dl><table class="ctab"><thead><tr><th>1년</th><th>3년</th><th>5년</th></tr></thead><tbody><tr>${[1, 3, 5].map(y => html`<td>${r(Math.abs(E.diff) * y / 10000)}만원 ${E.diff >= 0 ? '절약' : '추가'}</td>`)}</tr></tbody></table><p class="muted">입력한 조건만으로 계산한 에너지 비용입니다. 보험료, 정비비, 감가는 포함하지 않았습니다.</p>` : html`<p class="cwarn">연비와 전비를 입력해 주세요.</p>`);
    const O = y => ownership({ years: y, buy: T.total, interest: P.interest, energyYear: E ? E.ev / 10000 : 0, insuranceYear: n('ins'), taxYear: n('tax'), maintYear: n('maint'), residual: n('resid') }), o = O(s.years);
    const miss = [['ins', '보험료'], ['tax', '자동차세'], ['maint', '정비비'], ['resid', '잔존 가치']].filter(([k]) => s[k] === '').map(x => x[1]);
    set($('#own'), html`<dl class="crow"><div><dt>구매와 금융 비용</dt><dd>${r(T.total + P.interest)}만원</dd></div><div><dt>${s.years}년 유지 비용</dt><dd>${r(o.run)}만원</dd></div><div><dt>${s.years}년 총 소유 비용</dt><dd><b>${r(o.total)}만원</b> <small>월 ${r(o.month)}만원</small></dd></div></dl>${miss.length ? html`<p class="cwarn">입력하지 않은 항목은 0원으로 계산했습니다: ${miss.join(', ')}</p>` : ''}`);
    set($('#sum'), html`<h2>비용 요약</h2><p class="csum__b"><span>월 납입 (예상)</span><b>${r(P.pay)}만원</b></p><dl class="crow"><div><dt>차량 가격</dt><dd>${man(s.price)} <small>${car ? '확정' : '입력'}</small></dd></div>${items.map(i => html`<div><dt>${i.name}</dt><dd>${r(i.amount)}만원</dd></div>`)}${T.tradeIn ? html`<div><dt>대차(예상)</dt><dd>-${r(T.tradeIn)}만원</dd></div>` : ''}<div><dt>총 구매 비용</dt><dd><b>${r(T.total)}만원</b>${T.tradeIn ? html`<small>대차 후 ${r(T.need)}만원</small>` : ''}</dd></div><div><dt>초기 필요 금액</dt><dd>${r(Math.max(0, P.initial - T.tradeIn))}만원</dd></div></dl>${known ? '' : html`<p class="cwarn">취득세율이나 등록 비용이 비어 있어 실제 총비용은 더 커질 수 있습니다.</p>`}
      <div class="csum__a"><button class="btn btn--light" type="button" data-copy>문의 문구로 복사</button><button class="btn btn--line" type="button" data-share>계산 조건 공유</button>${home.formsOpen === true ? html`<a class="btn btn--line" href="${to('sell/')}">기존 차량 견적 받기</a>` : ''}</div>`);
  }
  const text = () => { const { T, P, E, down } = model(); return [`[구매 비용 문의] ${car ? `${fullName(car)} (관리번호 ${car.stockNo})` : '차량 미정'}`, `차량 가격 ${man(s.price)}, 총비용 약 ${r(T.total)}만원`, `선수금 ${r(down)}만원, ${s.months}개월, 연 ${s.rate}% 가정 시 월 약 ${r(P.pay)}만원`, E ? `연간 에너지 비용 차이 약 ${r(Math.abs(E.diff) / 10000)}만원 ${E.diff >= 0 ? '절약' : '추가'}` : '', T.tradeIn ? `기존 차량 대차 희망 (예상 ${r(T.tradeIn)}만원)` : ''].filter(Boolean).join('\n'); };
  root.addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k) return;
    if (e.target.type === 'range') { s[k] = +e.target.value; if (k === 'rate') ownRate = true; }
    else { const x = e.target.value.replace(/[^\d.]/g, ''); if (x !== e.target.value) e.target.value = x; s[k] = x === '' || isNaN(+x) ? '' : +x; if (k === 'price') s.price = s.price || 0; }
    draw(); trackOnce('calc', id || 'none', { page: 'cost', v: id || undefined });
  });
  root.addEventListener('change', e => { if (e.target.name === 'mon') { s.months = +e.target.value; if (!ownRate) { s.rate = rateOf(s.months); const r0 = $('[data-k=rate]', root); if (r0) r0.value = s.rate; } } else if (e.target.name === 'yr') s.years = +e.target.value; else if (e.target.id === 'inc') s.inc = e.target.checked; else return; draw(); });
  root.addEventListener('click', async e => {
    if (e.target.closest('[data-copy]')) { const ok = await copyText(text()); toast(ok ? '문의 문구를 복사했습니다' : '복사하지 못했습니다', ok ? 'good' : 'bad'); if (ok && c.kakao) window.open(c.kakao, '_blank', 'noopener'); }
    if (e.target.closest('[data-share]')) { const u = new URL(to('cost/')); if (car) u.searchParams.set('id', car.id); for (const k of KEYS) if (typeof s[k] === 'number' && !(car && k === 'price')) u.searchParams.set(k, s[k]); track('share', { page: 'cost', v: id || undefined }); shareLink('구매 비용 계산', u.href); }
  });
  draw();
}
