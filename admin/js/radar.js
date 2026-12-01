// 매입 레이더: 등록한 매입 후보를 규칙으로 평가한다. 자동 수집·자동 입찰은 하지 않는다
import { $, html, raw, set, man, km, num, safeUrl, toast, uid } from '../../js/core/util.js';
import { TESLA, HW, fullName } from '../../js/core/model.js';
import { list, listLeads, save, remove, loadBiz, today, dayOf } from './data.js';
import * as S from './suite.js';
import * as api from './api.js';
import { head, empty, table, act, sec, formBox, modal, confirmBox, kpis, won, signed } from './kit.js';
import { opts } from './ui.js';
import { evaluate, stats, comparables, DEFAULT_STRATEGY, WEIGHT_LABEL, VERDICT, matchWant } from '../../js/core/calc.js';

const SRC = ['헤이딜러', '엔카', 'KB차차차', 'K Car', '자동차365', '개인 매도', '매매상사', '기타'];
const HIS = { unknown: '미확인', none: '없음 확인', yes: '있음' }, ACC = { unknown: '미확인', none: '없음 확인', minor: '단순 교환', yes: '있음' };
const STATE = { new: '검토 전', watch: '관심', excluded: '제외', bought: '매입 완료', passed: '매입 안 함' };
const n = v => v === '' || v == null ? null : Number.isFinite(+v) ? +v : null;
const NUM = ['year', 'km', 'buyPrice', 'saleLow', 'saleMid', 'saleHigh', 'soh', 'fee', 'delivery', 'refurb', 'maint', 'reg', 'hold', 'etc'];
const HEAD = { source: ['출처', 'source'], extId: ['매물번호', '외부id', 'extid', 'id'], url: ['링크', 'url', '주소'], model: ['모델', 'model'], trim: ['등급', 'trim'], year: ['연식', 'year'], km: ['주행거리', 'km'], buyPrice: ['현재가', '매입가', '입찰가', 'price'], endAt: ['마감', '마감일시', 'end'], accident: ['사고', '사고이력'], region: ['지역', 'region'], color: ['색상', 'color'], note: ['메모', 'note'] };

export async function radarData() {
  const [A, mk, leads, C, biz, st] = await Promise.all([list('auctionListings'), list('marketListings'), listLeads(), list('customers').catch(() => []), loadBiz(), S.read('appSettings', 'purchaseStrategy')]);
  const s = { ...DEFAULT_STRATEGY, ...st, weights: { ...DEFAULT_STRATEGY.weights, ...st?.weights } }, since = dayOf(Date.now() - 180 * 864e5);
  const needs = [...leads.filter(l => l.type === 'want' && !['done', 'lost'].includes(l.status)).map(l => ({ name: l.name, d: l.detail || {}, href: '#/customers/want' })), ...C.filter(c => !['delivered', 'closed'].includes(c.stage) && c.model).map(c => ({ name: c.name, d: { model: c.model, trim: c.trim, budget: c.budget, year: c.year }, href: `#/crm?id=${c.id}` }))];
  const rows = A.map(x => {
    const deal = stats(comparables(mk, x, { kind: 'deal', since }).map(c => c.price)), ask = stats(comparables(mk, x, { kind: 'ask', since }).map(c => c.price)), own = biz.rows.filter(r => r.sold && r.v.model === x.model && r.hasBuyDate && r.f.saleDate);
    const fit = needs.filter(w => { const m = matchWant(w.d, { model: x.model, trim: x.trim, year: x.year, km: x.km ?? 0, price: x.saleMid ?? x.saleLow ?? deal.med ?? ask.med ?? 0, extColor: x.color }); return m && m.why.length && !m.miss.length; });
    return { x, deal, ask, fit, r: evaluate(x, s, { comps: deal.n >= 3 ? deal : { n: 0 }, ownDays: own.length ? own.reduce((a, r) => a + r.days, 0) / own.length : null, ownN: own.length, wants: needs.filter(w => w.d.model === x.model).length, stock: biz.rows.filter(r => !r.sold && r.v.model === x.model).length }) };
  });
  return { rows, s, biz, mk };
}
const tag = v => html`<span class="vd vd--${v}">${VERDICT[v]}</span>`;
const left = t => { if (!t) return '-'; const m = +new Date(t) - Date.now(); if (m < 0) return html`<span class="muted">마감</span>`; const h = Math.floor(m / 36e5); return html`<span class="${h < 24 ? 'warn' : ''}">${h < 24 ? `${h}시간 ${Math.floor(m % 36e5 / 6e4)}분` : `${Math.floor(h / 24)}일 ${h % 24}시간`}</span>`; };

export default async function (box, { label, p, q, alive }) {
  let D = await radarData(); const reload = async () => { D = await radarData(); if (alive()) draw(); };
  const tab = p.tab;
  const fields = x => [{ k: 'source', label: '출처', type: 'select', opts: SRC, req: 1 }, { k: 'extId', label: '외부 매물 번호' }, { k: 'url', label: '원본 링크', w: 1, check: v => !v || safeUrl(v) ? '' : 'https:// 로 시작하는 주소를 입력해 주세요.' }, { k: 'model', label: '모델', type: 'select', opts: Object.keys(TESLA), req: 1 }, { k: 'trim', label: '등급' }, { k: 'year', label: '연식', type: 'num', unit: '년', req: 1 }, { k: 'km', label: '주행거리', type: 'num', unit: 'km' }, { k: 'color', label: '색상' }, { k: 'region', label: '지역' }, { k: 'endAt', label: '마감 일시', type: 'datetime-local' }, { k: 'buyPrice', label: '현재가(예상 매입가)', type: 'num', unit: '만원' },
    { k: 'accident', label: '사고 이력', type: 'select', opts: ACC }, { k: 'flood', label: '침수', type: 'select', opts: HIS }, { k: 'total', label: '전손', type: 'select', opts: HIS }, { k: 'soh', label: '배터리 건강도', type: 'num', unit: '%' }, { k: 'hw', label: '하드웨어', type: 'select', opts: HW }, { k: 'repair', label: '정비 필요', type: 'check' },
    { k: 'saleLow', label: '예상 판매가(보수적)', type: 'num', unit: '만원', hint: '비우면 실거래 비교 자료의 최저값을 씁니다.' }, { k: 'saleMid', label: '예상 판매가(일반)', type: 'num', unit: '만원' }, { k: 'saleHigh', label: '예상 판매가(낙관)', type: 'num', unit: '만원' }, { k: 'fee', label: '매입 수수료', type: 'num', unit: '만원' }, { k: 'delivery', label: '탁송', type: 'num', unit: '만원' }, { k: 'refurb', label: '상품화', type: 'num', unit: '만원' }, { k: 'maint', label: '정비', type: 'num', unit: '만원' }, { k: 'reg', label: '등록 관련', type: 'num', unit: '만원' }, { k: 'hold', label: '재고 보유', type: 'num', unit: '만원' }, { k: 'etc', label: '기타 비용', type: 'num', unit: '만원' }, { k: 'note', label: '메모', type: 'area', rows: 2 }];
  async function edit(x) {
    const o = await formBox({ title: x ? '매입 후보 수정' : '매입 후보 등록', sub: '확인하지 않은 항목은 미확인으로 두세요.', del: !!x, data: x || { accident: 'unknown', flood: 'unknown', total: 'unknown', hw: 'unknown' }, fields: fields(x) }); if (!o) return;
    if (o === 'delete') { if (await act(() => remove('auctionListings', x.id), '삭제했습니다')) reload(); return; }
    const dup = !x && D.rows.find(r => r.x.extId && r.x.extId === o.extId && r.x.source === o.source); if (dup) return toast('같은 출처의 같은 매물 번호가 이미 있습니다', 'bad');
    const id = x?.id || uid(16);
    if (await act(() => save('auctionListings', id, { ...o, ...(x ? {} : { state: 'new', via: '직접 입력', collectedAt: today() }) }), '저장했습니다')) { await reload(); detail(D.rows.find(r => r.x.id === id)); }
  }
  function detail(it) {
    if (!it) return; const { x, r } = it, P = r.profit, pr = (l, a, sale) => [l, sale != null ? won(sale) : '-', a ? signed(a.profit) : '-', a?.roi != null ? `${a.roi.toFixed(1)}%` : '-'];
    const d = modal(html`<div class="modal__in"><div class="crm__h"><div><h2>${x.model} ${x.trim || ''} ${x.year}년</h2><p class="muted">${[x.source, x.extId, x.km != null && km(x.km), x.region, x.color].filter(Boolean).join(', ')}</p></div><div>${tag(r.verdict)}<p class="rscore"><b>${r.score}</b>점 <span class="muted">자료 신뢰도 ${r.conf}</span></p></div></div>
      ${r.excluded.length ? html`<p class="note note--bad">제외 조건: ${r.excluded.join(', ')}</p>` : ''}${r.missing.length ? html`<p class="note">판단에 필요한 자료: ${r.missing.join(', ')}</p>` : ''}
      <div class="funnel"><div><span>현재가</span><b>${won(x.buyPrice)}</b><small>마감 ${left(x.endAt)}</small></div><div><span>추천 입찰 상한가</span><b>${r.cap != null ? won(r.cap) : '-'}</b><small>${r.cap != null ? `${num(r.basis.v)} - 비용 ${num(r.cost)} - 목표 ${num(D.s.minProfit)} - 여유 ${num(D.s.reserve || 0)}` : '자료 부족'}</small></div><div><span>보수적 예상 이익</span><b>${P.low ? signed(P.low.profit) : '-'}</b><small>${P.low?.roi != null ? `수익률 ${P.low.roi.toFixed(1)}%` : ''}</small></div></div>
      <h3>예상 판매가 시나리오</h3>${table(['구분', { t: '판매가', n: 1 }, { t: '거래 이익', n: 1 }, { t: '수익률', n: 1 }], [pr('보수적', P.low, r.basis?.v), pr('일반', P.mid, r.mid), pr('낙관', P.high, r.high)])}<p class="muted">${r.basis ? `보수적 기준: ${r.basis.from}.` : ''} 실거래 비교 ${it.deal.n}건, 호가 ${it.ask.n}건${it.ask.n >= 3 ? ` (호가 중앙값 ${num(Math.round(it.ask.med))}만원, 참고용)` : ''}.</p>
      <h3>비용 ${won(r.cost)}</h3><p class="muted">${Object.entries({ fee: '수수료', delivery: '탁송', refurb: '상품화', maint: '정비', reg: '등록', hold: '보유', etc: '기타' }).map(([k, l]) => `${l} ${num(r.costs[k] || 0)}`).join(', ')} (만원)</p>
      <h3>평가 근거</h3>${table(['항목', { t: '점수', n: 1 }, '근거'], r.parts.map(z => [z.label, z.v == null ? html`<span class="muted">0 / ${z.max}</span>` : `${z.score.toFixed(1)} / ${z.max}`, z.why]))}
      ${r.risks.length ? html`<h3>확인할 위험</h3><ul class="plain">${r.risks.map(t => html`<li>${t}</li>`)}</ul>` : ''}
      ${it.fit.length ? html`<h3>조건이 맞는 고객 ${it.fit.length}명</h3>${it.fit.map(f => html`<p><a class="link" href="${f.href}">${f.name}</a></p>`)}<p class="muted">고객에게 자동으로 연락하지 않습니다.</p>` : ''}
      ${x.result ? html`<h3>실제 결과</h3>${resultLine(it)}` : ''}
      <div class="modal__btns"><select id="stt" aria-label="상태" style="width:auto;margin-right:auto">${opts(STATE, x.state)}</select>${safeUrl(x.url) ? html`<a class="btn" href="${safeUrl(x.url)}" target="_blank" rel="noopener noreferrer">원본 매물</a>` : ''}<button class="btn" type="button" id="rs">매입 결과</button><button class="btn" type="button" id="ed">수정</button><button class="btn" type="button" data-close>닫기</button></div></div>`, 'modal--wide');
    $('#stt', d).onchange = async e => { if (await act(() => save('auctionListings', x.id, { state: e.target.value, snapshot: x.snapshot || snap(it) }), '변경했습니다')) reload(); };
    $('#ed', d).onclick = () => { d.close(); edit(x); }; $('#rs', d).onclick = () => { d.close(); result(it); };
    d.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) d.close(); });
  }
  // 결정 당시의 평가를 남겨 나중에 실제 결과와 비교한다
  const snap = it => ({ at: today(), score: it.r.score, verdict: it.r.verdict, cap: it.r.cap, sale: it.r.basis?.v ?? null, cost: it.r.cost, profit: it.r.profit.low?.profit ?? null });
  async function result(it) {
    const { x } = it, o = await formBox({ title: '매입 결과', sub: `${x.model} ${x.trim || ''} ${x.year}년`, data: x.result || {}, fields: [{ k: 'bought', label: '결정', type: 'select', opts: { yes: '매입함', no: '매입 안 함' }, req: 1 }, { k: 'price', label: '실제 매입가', type: 'num', unit: '만원' }, { k: 'date', label: '매입일', type: 'date' }, { k: 'vehicleId', label: '등록한 차량', type: 'select', first: '연결 안 함', opts: Object.fromEntries(D.biz.vehicles.filter(v => !v.isTest && !v.deletedAt).map(v => [v.id, `${fullName(v)} (${v.stockNo})`])), hint: '연결하면 이후 판매 결과와 자동으로 비교합니다.' }, { k: 'why', label: '이유', type: 'area', rows: 2, req: 1 }] }); if (!o) return;
    if (o.bought === 'yes' && o.price == null) return toast('매입했다면 실제 매입가를 입력해 주세요', 'bad');
    if (!await act(async () => { await save('auctionListings', x.id, { result: o, state: o.bought === 'yes' ? 'bought' : 'passed', snapshot: x.snapshot || snap(it) }); if (o.vehicleId && o.price != null) await save('vehicleFinance', o.vehicleId, { purchasePrice: o.price, ...(o.date ? { purchaseDate: o.date } : {}), purchaseFrom: '경매', radarId: x.id }); }, '저장했습니다')) return;
    if (o.bought === 'yes' && !o.vehicleId && await confirmBox('판매 차량 등록', '매입한 차량을 판매 차량으로 등록할까요? 비공개 상태로 새 차량을 만들고 매입 정보를 연결합니다.', '차량 만들기')) {
      await act(async () => { const { newVehicle, newPrivate } = await import('../../js/core/model.js'), v = newVehicle(), id = uid(); Object.assign(v, { model: x.model, trim: x.trim || '', year: x.year, km: x.km ?? null, extColor: x.color || '' }); await api.saveVehicle({ id, isNew: true, data: v, priv: newPrivate(), media: [], removed: [] }); await save('vehicleFinance', id, { purchasePrice: o.price, purchaseDate: o.date || today(), purchaseFrom: '경매', radarId: x.id, name: fullName(v) }); await save('auctionListings', x.id, { result: { ...o, vehicleId: id } }); location.hash = `#/vehicles/${id}`; }, '판매 차량으로 등록했습니다. 사진과 정보를 채워 주세요');
      return;
    }
    reload();
  }
  function resultLine(it) { const { x } = it, r = D.biz.rows.find(b => b.v.id === x.result?.vehicleId), s = x.snapshot || {}; return html`<p>${x.result.bought === 'yes' ? `매입 ${won(x.result.price)}${s.cap != null ? ` (당시 상한가 ${won(s.cap)})` : ''}` : '매입하지 않음'}: ${x.result.why}</p>${r ? html`<p class="muted">${r.sold ? `판매 ${won(r.sale)} / 당시 예상 ${won(s.sale)}, 거래 이익 ${r.profit != null ? won(r.profit) : '-'} / 당시 예상 ${won(s.profit)}, 판매 ${r.days}일` : '아직 판매 전'}</p>` : ''}`; }
  async function importCsv(file) {
    const lines = (await file.text()).replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()); if (lines.length < 2) return toast('내용이 없는 파일입니다', 'bad');
    const cells = l => { const o = []; let c = '', qd = false; for (let i = 0; i < l.length; i++) { const h = l[i]; if (qd) { if (h === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (h === '"') qd = false; else c += h; } else if (h === '"') qd = true; else if (h === ',' || h === '\t') { o.push(c); c = ''; } else c += h; } o.push(c); return o.map(s => s.trim()); };
    const hd = cells(lines[0]).map(h => h.replace(/\s/g, '').toLowerCase()), col = {}; for (const [k, al] of Object.entries(HEAD)) { const i = hd.findIndex(h => al.includes(h)); if (i >= 0) col[k] = i; }
    if (col.model == null || col.year == null) return toast('모델과 연식 열이 필요합니다. 첫 줄에 열 이름을 넣어 주세요', 'bad');
    const seen = new Set(D.rows.map(r => `${r.x.source}|${r.x.extId}`)), good = [], bad = [];
    for (const l of lines.slice(1, 501)) { const c = cells(l), x = {}; for (const k in col) x[k] = (c[col[k]] || '').slice(0, 300); for (const k of NUM) if (k in x) x[k] = n(x[k].replace(/[^\d.]/g, '')); const m = Object.keys(TESLA).find(t => x.model.toLowerCase().replace(/[\s-]/g, '').includes(t.toLowerCase().replace(' ', ''))) || Object.keys(TESLA).find(t => x.model.replace(/\s/g, '').includes('모델' + t.slice(-1))); x.source = SRC.includes(x.source) ? x.source : '기타'; if (!m || !x.year || (x.extId && seen.has(`${x.source}|${x.extId}`))) { bad.push(l); continue; } if (x.extId) seen.add(`${x.source}|${x.extId}`); if (x.url && !safeUrl(x.url)) x.url = ''; if (x.endAt) { const t = new Date(x.endAt.replace(' ', 'T')); x.endAt = isNaN(t) ? '' : x.endAt.replace(' ', 'T').slice(0, 16); } const a = { 없음: 'none', 무사고: 'none', 단순교환: 'minor', 있음: 'yes', 사고: 'yes' }[String(x.accident || '').replace(/\s/g, '')]; good.push({ ...x, model: m, accident: a || 'unknown', flood: 'unknown', total: 'unknown', hw: 'unknown', state: 'new', via: 'CSV', collectedAt: today() }); }
    if (!await confirmBox('파일 가져오기', `${good.length}건을 등록합니다. 제외 ${bad.length}건(모델·연식 없음 또는 중복). 이용이 허용된 자료인지 확인해 주세요.`, '등록')) return;
    let ok = 0; await act(async () => { for (const x of good) { await save('auctionListings', null, x); ok++; } const { fs } = await import('../../js/core/firebase.js'), f = await fs(); await f.addDoc(f.collection(f.db, 'collectionLogs'), { source: 'CSV', ok, fail: bad.length, at: f.serverTimestamp(), by: api.currentUser().email }); }, `${good.length}건을 등록했습니다`); reload();
  }
  const F = { all: r => !['excluded'].includes(r.x.state), picks: r => ['strong', 'buy', 'cond'].includes(r.r.verdict) && ['new', 'watch'].includes(r.x.state), closing: r => r.x.endAt && +new Date(r.x.endAt) > Date.now() && ['new', 'watch'].includes(r.x.state), watch: r => r.x.state === 'watch', excluded: r => r.x.state === 'excluded' || r.r.verdict === 'no' };
  function listV() {
    const A = D.rows, R = A.filter(F[tab]).sort(tab === 'closing' ? (a, b) => a.x.endAt.localeCompare(b.x.endAt) : (a, b) => b.r.score - a.r.score), open = A.filter(r => ['new', 'watch'].includes(r.x.state));
    return html`${head(label, '직접 등록하거나 가져온 매입 후보만 분석합니다. 고객용 판매 목록에는 올라가지 않습니다.', html`<label class="btn">CSV 가져오기<input type="file" accept=".csv,text/csv" id="csv" class="sr"></label><button class="btn btn--main" type="button" id="add">매입 후보 등록</button>`)}
      ${D.s.minProfit == null ? html`<p class="note">매입 전략의 목표 이익을 정해야 입찰 상한가를 계산합니다. <a class="link" href="#/radar/strategy">매입 전략 설정</a></p>` : ''}
      ${kpis([['전체 분석 매물', open.length, '#/radar'], ['추천 매물', open.filter(F.picks).length, '#/radar/picks'], ['마감 임박', open.filter(r => r.x.endAt && +new Date(r.x.endAt) > Date.now() && +new Date(r.x.endAt) - Date.now() < 864e5).length, '#/radar/closing'], ['검토 전', open.filter(r => r.x.state === 'new').length], ['자료 부족', open.filter(r => r.r.verdict === 'lack').length]])}
      <div class="sec">${table(['차량', '평가', { t: '점수', n: 1 }, { t: '현재가', n: 1 }, { t: '입찰 상한가', n: 1 }, { t: '예상 이익(보수)', n: 1 }, '신뢰도', '마감', '고객', '상태', ''], R.map(it => ({ id: it.x.id, cells: [html`<b>${it.x.model} ${it.x.trim || ''}</b><small>${[`${it.x.year}년`, it.x.km != null && km(it.x.km), it.x.source].filter(Boolean).join(', ')}</small>`, tag(it.r.verdict), it.r.score, won(it.x.buyPrice), it.r.cap != null ? won(it.r.cap) : html`<span class="muted">자료 부족</span>`, it.r.profit.low ? signed(it.r.profit.low.profit) : '-', it.r.conf, left(it.x.endAt), it.fit.length ? html`<span class="tag tag--own">${it.fit.length}명</span>` : '-', STATE[it.x.state], html`<button class="btn" type="button" data-open>열기</button>`] })), { empty: empty(A.length ? '해당하는 매물이 없습니다' : '등록한 매입 후보가 없습니다', A.length ? '' : '이용이 허용된 자료를 직접 입력하거나 CSV로 가져오세요.') })}</div>`;
  }
  function stratV() {
    const s = D.s, N = (k, l, u, h) => html`<label class="f"><span>${l}</span><span class="unit"><input data-k="${k}" inputmode="numeric" value="${s[k] ?? ''}"><i>${u}</i></span>${h ? html`<small class="hint">${h}</small>` : ''}</label>`, B = (k, l) => html`<label class="sw"><input type="checkbox" data-c="${k}" ${s[k] ? raw('checked') : ''}><i></i><span>${l}</span></label>`;
    const tied = D.biz.rows.filter(r => !r.sold && r.buy != null).reduce((a, r) => a + r.buy + r.cost, 0);
    return html`${head(label, '저장하면 등록한 모든 후보를 다시 평가합니다.', html`<button class="btn btn--main" type="button" id="ss">저장</button>`)}
      ${sec('자금과 목표', html`<div class="grid">${N('maxBuy', '차량당 최대 매입 예산', '만원')}${N('fund', '전체 매입 가능 자금', '만원', `현재 재고에 투입된 자금 ${num(tied)}만원${s.fund ? `, 남은 자금 ${num(s.fund - tied)}만원` : ''}`)}${N('minProfit', '최소 목표 거래 이익', '만원')}${N('minRoi', '최소 목표 수익률', '%')}${N('reserve', '위험 대비 여유금', '만원')}${N('targetDays', '목표 판매 기간', '일')}</div>`)}
      ${sec('차량 조건', html`<fieldset class="dayset"><legend class="muted">선호 모델 (선택하지 않으면 전체)</legend>${Object.keys(TESLA).map(m => html`<label class="chk"><input type="checkbox" data-m="${m}" ${s.models.includes(m) ? raw('checked') : ''}> ${m}</label>`)}</fieldset><fieldset class="dayset"><legend class="muted">희망 하드웨어 (선택하지 않으면 전체)</legend>${['HW2.5', 'HW3', 'HW4'].map(m => html`<label class="chk"><input type="checkbox" data-h="${m}" ${s.hw.includes(m) ? raw('checked') : ''}> ${m}</label>`)}</fieldset><div class="grid">${N('minYear', '가장 오래된 연식', '년')}${N('maxKm', '최대 주행거리', 'km')}${N('minSoh', '최소 배터리 건강도', '%')}</div><div class="sws">${B('excludeFlood', '침수 이력 제외')}${B('excludeTotal', '전손 이력 제외')}${B('excludeAccident', '사고 이력 제외')}${B('needSoh', '배터리 진단 자료 필수')}</div>`)}
      ${sec('예상 비용 기본값', html`<div class="grid">${N('fee', '매입 수수료', '만원')}${N('delivery', '탁송', '만원')}${N('refurb', '상품화', '만원')}</div>`)}
      ${sec('평가 배점', html`<div class="grid">${Object.entries(WEIGHT_LABEL).map(([k, l]) => html`<label class="f"><span>${l}</span><span class="unit"><input data-w="${k}" inputmode="numeric" value="${s.weights[k]}"><i>점</i></span></label>`)}</div><p class="muted" id="wt"></p>`)}`;
  }
  function resV() {
    const R = D.rows.filter(r => r.x.result), J = R.map(it => ({ it, b: D.biz.rows.find(b => b.v.id === it.x.result.vehicleId) })).filter(z => z.b?.sold && z.it.x.snapshot?.sale != null && z.b.sale != null), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    return html`${head(label, '결정 당시의 예상과 실제 결과를 비교합니다.')}${J.length >= 5 ? kpis([['비교한 차량', `${J.length}대`], ['판매가 예상 오차 평균', won(avg(J.map(z => z.b.sale - z.it.x.snapshot.sale)))], ['거래 이익 예상 오차 평균', won(avg(J.filter(z => z.b.profit != null && z.it.x.snapshot.profit != null).map(z => z.b.profit - z.it.x.snapshot.profit)))]]) : html`<p class="note">판매까지 끝난 매입 ${J.length}대. 5대 이상 쌓이면 예상 오차를 집계합니다.</p>`}
      <div class="sec">${table(['차량', '당시 평가', { t: '당시 상한가', n: 1 }, '결정', '결과', ''], R.map(it => ({ id: it.x.id, cells: [html`<b>${it.x.model} ${it.x.trim || ''}</b><small>${it.x.year}년, ${it.x.source}</small>`, it.x.snapshot ? `${VERDICT[it.x.snapshot.verdict]} ${it.x.snapshot.score}점` : '-', won(it.x.snapshot?.cap), STATE[it.x.state], resultLine(it), html`<button class="btn" type="button" data-open>열기</button>`] })), { empty: empty('기록한 매입 결과가 없습니다') })}</div>`;
  }
  async function srcV() {
    const logs = (await list('collectionLogs').catch(() => [])).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)), m = t => t ? new Date(t.seconds * 1000).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-', c = s => D.rows.filter(r => r.x.source === s).length;
    return html`${head(label, '자동으로 수집하지 않습니다. 이용이 허용된 자료를 직접 입력하거나 CSV로 가져옵니다.')}
      ${sec('데이터 출처', table(['출처', '연동 상태', { t: '등록 매물', n: 1 }, '필요한 것'], [['헤이딜러', '공식 제휴 또는 API 허가, 딜러 계정 이용 범위 확인'], ['엔카', '데이터 제공 계약 또는 공식 API'], ['KB차차차', '데이터 제공 계약 또는 공식 API'], ['K Car', '데이터 제공 계약 또는 공식 API'], ['자동차365', '공공 데이터 이용 신청']].map(([s, w]) => [s, html`<span class="muted">미연동</span>`, c(s), w]).concat([['PARTNERS 거래 기록', html`<span class="good">사용 중</span>`, D.biz.rows.filter(r => r.sold).length, '-'], ['직접 입력·CSV', html`<span class="good">사용 가능</span>`, D.rows.length, '-']])))}
      ${sec('가져오기 기록', table(['일시', '방법', { t: '성공', n: 1 }, { t: '제외', n: 1 }, '담당'], logs.slice(0, 30).map(l => [m(l.at), l.source, l.ok, l.fail, l.by]), { empty: empty('가져온 기록이 없습니다') }))}`;
  }
  async function draw() {
    if (tab === 'sources') return set(box, await srcV());
    set(box, tab === 'strategy' ? stratV() : tab === 'results' ? resV() : listV());
    const a = $('#add', box); if (a) a.onclick = () => edit(null); const c = $('#csv', box); if (c) c.onchange = () => { const f = c.files[0]; c.value = ''; if (f) importCsv(f); };
    const s = $('#ss', box); if (s) { const wt = () => { const t = Object.values(D.s.weights).reduce((x, y) => x + (+y || 0), 0); $('#wt', box).textContent = `합계 ${t}점${t === 100 ? '' : ' (100점 기준으로 환산합니다)'}`; }; wt(); box.oninput = e => { const d = e.target.dataset, v = n(String(e.target.value).replace(/[^\d.]/g, '')); if (d.k) D.s[d.k] = v; if (d.w) { D.s.weights[d.w] = v ?? 0; wt(); } if (d.c) D.s[d.c] = e.target.checked; for (const [k, key] of [['m', 'models'], ['h', 'hw']]) if (d[k]) D.s[key] = e.target.checked ? [...D.s[key], d[k]] : D.s[key].filter(z => z !== d[k]); };
      s.onclick = async () => { const x = { ...D.s }; delete x.updatedAt; if (await act(() => S.write(['appSettings', 'purchaseStrategy'], x), '저장하고 다시 평가했습니다')) reload(); }; }
  }
  box.addEventListener('click', e => { if (e.target.closest('[data-open]')) detail(D.rows.find(r => r.x.id === e.target.closest('[data-id]').dataset.id)); });
  await draw(); if (q.get('id')) detail(D.rows.find(r => r.x.id === q.get('id')));
}
