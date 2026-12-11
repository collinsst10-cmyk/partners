// 시장분석: 외부 업체에서 조회해 서버에 누적한 판매 희망가. 실거래가가 아니며, 연결되지 않았으면 빈 상태를 보인다
import { $, html, raw, set, km, num, toast, safeUrl } from '../../js/core/util.js';
import { TESLA, fullName } from '../../js/core/model.js';
import { loadBiz, save, count } from './data.js';
import { head, empty, table, sec, kpis, hbars, won, signed, act, formBox, confirmBox, busy } from './kit.js';
import { opts } from './ui.js';
import * as D from './mkdata.js';
import { stats, usable, peers, confidence, gapOf, compete, GRADE, keyOf, NEAR } from './mkcalc.js';
import manual from './market.js';
import { priceLine, RANGES } from './mkchart.js';
import { getValue } from './suite.js';

const at = t => t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간 ${m % 60}분 전`; };
// 가격 변화: 기호, 수치, 색을 함께 쓴다
export const move = (v, text) => v == null ? html`<span class="muted">-</span>` : html`<span class="${v > 0 ? 'up' : v < 0 ? 'down' : 'flat'}">${v > 0 ? '▲' : v < 0 ? '▼' : '='} ${text ?? `${num(Math.abs(Math.round(v)))}만원`}</span>`;
const conf = n => { const c = confidence(n, D.conf.min); return html`<span class="mk-conf mk-conf--${c.k}">${c.t}</span>`; };
const un = v => v == null || v === '' ? html`<span class="muted">미확인</span>` : v;
const CAR = { 'Model 3': 'M4 34q0-6 6-7l18-3q16-11 36-11 22 0 36 12 12 1 18 5 3 2 1 6z', 'Model Y': 'M4 34q0-7 6-8l18-4q15-13 37-13 25 0 42 14 9 1 12 5 2 3 1 6z', 'Model S': 'M2 34q0-6 7-7l20-3q18-10 38-10 20 0 35 11 12 1 18 4 3 2 1 5z', 'Model X': 'M4 34q0-7 6-8l18-5q14-13 38-13 27 0 43 15 8 1 10 5 2 3 1 6z' };
const shape = m => html`<svg viewBox="0 0 124 46" aria-hidden="true"><path fill="currentColor" d="${CAR[m] || CAR['Model 3']}"/><circle cx="31" cy="35" r="8" fill="currentColor" stroke="#fff" stroke-width="2"/><circle cx="97" cy="35" r="8" fill="currentColor" stroke="#fff" stroke-width="2"/></svg>`;
const BANDS = [[0, 2000], [2000, 3000], [3000, 4000], [4000, 5000], [5000, 6000], [6000, 8000], [8000, 10000], [10000, 1e9]];
const bandName = ([a, b]) => a === 0 ? `${num(b)}만원 미만` : b > 1e8 ? `${num(a)}만원 이상` : `${num(a)}~${num(b)}만원`;
const bands = ok => BANDS.map(b => [bandName(b), ok.filter(x => x.price >= b[0] && x.price < b[1]).length]);
const KMS = [[0, 20000, '2만 km 미만'], [20000, 50000, '2~5만 km'], [50000, 80000, '5~8만 km'], [80000, 120000, '8~12만 km'], [120000, 1e9, '12만 km 이상']];
const NOTE = '판매자가 올린 판매 희망가이며 실거래가가 아닙니다.';
const MISS = [['listedAt', '매물 등록일'], ['origin', '생산국'], ['extColor', '외장 색상'], ['intColor', '내장 색상'], ['hw', '하드웨어 세대'], ['battery', '배터리 유형'], ['fsd', 'FSD·EAP'], ['accident', '사고 이력'], ['warranty', '보증 잔여기간'], ['photo', '사진'], ['saleType', '리스·렌트 구분']];
const cars = v => `${num(v)}대`;
const dayOf = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10);
const gotOf = s => s.items.filter(x => x.last === s.at).length; // 마지막 조회에서 받은 매물
// 가격 이력: 바뀐 적이 있을 때만 펼쳐 볼 수 있게
const hist = x => (x.hist?.length || 0) > 1 ? html`<details class="mk-hist"><summary>${x.hist.length - 1}회 변경</summary><ol>${x.hist.map((h, i) => html`<li>${at(h.at)} <b>${h.p != null ? won(h.p) : '-'}</b>${i ? html` ${move(h.p - x.hist[i - 1].p)}` : ''}</li>`)}</ol></details>` : html`<span class="muted">변경 없음</span>`;
// 날짜별 기록에서 n일 전(그날 이전의 가장 가까운 기록)과 비교
const since = (daily, n, pick) => { if (!daily.length) return null; const L = daily.at(-1), want = dayOf(Date.parse(L?.day + 'T00:00:00Z') - (n - 1) * 864e5 - 9 * 36e5), B = [...daily].reverse().find(r => r.day < L.day && r.day <= want); const a = L && pick(L), b = B && pick(B); return a && b ? { v: a.med - b.med, from: B.day } : null; };

const bar = (btn = true) => { // btn=false: 아래 '저장 자료'에 같은 버튼이 있을 때
  const p = D.active(), s = D.S, test = s.status?.test || s.snap?.test ? html`<p class="mk-test">테스트 데이터입니다. 실제 시장 자료가 아닙니다.</p>` : '';
  const line = (kind, title, sub, btn = '') => html`${test}<div class="mk-bar mk-bar--${kind}" role="status"><p><b>${title}</b>${sub ? html`<small>${sub}</small>` : ''}</p>${btn}</div>`;
  const go = html`<a class="btn" href="#/market/api">API 연동 관리</a>`, re = html`<button class="btn btn--main" type="button" data-refresh>최신 데이터 불러오기${p ? ` (약 ${p.perRefresh}회)` : ''}</button>`;
  const src = s.snap ? `출처 ${s.snap.source}(${s.snap.providerName}) / 마지막 갱신 ${at(s.snap.at)}, ${ago(s.snap.at)} / 서버에 저장된 자료` : '';
  if (s.serverErr?.code === 'demo') return line('warn', 'API 연결 필요', s.serverErr.message);
  if (s.serverErr) return line('bad', '시장분석 서버에 연결되지 않았습니다', [s.serverErr.message, src].filter(Boolean).join(' '), html`<button class="btn" type="button" data-retry>다시 확인</button>${go}`);
  if (!p?.hasKey) return line('warn', 'API 연결 필요', p?.secretError || 'API 키를 등록하면 실제 매물을 조회합니다.', go);
  if (s.err) return line('bad', s.snap ? '갱신 실패. 이전에 확인한 자료를 표시하고 있습니다' : '연결 실패', [s.err.msg, src].filter(Boolean).join(' '), html`${re}${go}`);
  if (!s.snap) return line('warn', '조회한 매물이 없습니다', `조회 1번에 API 호출 약 ${p.perRefresh}회를 씁니다. 오늘 남은 호출 ${p.quota.day.left}회`, re);
  if (s.snap.complete === false) return line('warn', `전체 ${cars(s.snap.total)} 중 ${cars(gotOf(s.snap))}만 조회했습니다. 시세가 실제와 다를 수 있습니다`, src, btn ? re : '');
  return line('ok', `매물 ${cars(gotOf(s.snap))} 조회`, `${src} / 오늘 남은 호출 ${p.quota.day.left}회`, btn ? re : '');
};
const none = () => D.S.serverErr || !D.active()?.hasKey ? empty('API 연결 필요', '연결하기 전에는 시세를 표시하지 않습니다.') : empty('분석에 필요한 데이터 부족', '매물을 조회하면 표시합니다.');

export default async function (box, { p, label, alive }) {
  await D.ensure();
  const biz = p.tab === 'stock' ? await loadBiz() : null;
  // 재고 경쟁력: 고객 차량 상세 '가격 경쟁력'에 실제로 보이는 시세(report/value)
  const vals = new Map(); if (biz) await Promise.all(biz.rows.filter(r => !r.sold && !r.v.deletedAt).map(r => getValue(r.v.id).then(x => vals.set(r.v.id, x)).catch(() => {})));
  const st = { avg: false, f: { model: '', trim: '' }, sort: 'price', only: '', page: 1, adj: -100, days: 30, range: 90 }, items = () => D.live(), daily = () => D.S.snap?.daily || [];
  // 시세 분석 상단: 저장 자료 요약과 최신 데이터 불러오기
  const kept = () => { const s = D.S.snap, t = s?.stored, p = D.active(); if (!t) return ''; const d = Math.floor((Date.parse(dayOf(s.at)) - Date.parse(dayOf(t.firstAt))) / 864e5) + 1;
    return sec('저장 자료', kpis([['누적 수집 매물', cars(t.count), '', `판매 종료 포함, 마지막 확인 뒤 ${t.retainDays}일 보관`], ['현재 판매 확인 매물', cars(t.active), '', '판매 종료로 표시한 매물 제외'], ['데이터 축적 기간', `${num(d)}일`, '', `${dayOf(t.firstAt)}부터, 날짜별 통계 ${daily().length}일`], ['마지막 갱신', at(s.at), '', ago(s.at)]]), html`<button class="btn btn--main" type="button" data-refresh ${p?.hasKey ? '' : raw('disabled')}>최신 데이터 불러오기${p ? ` (약 ${p.perRefresh}회)` : ''}</button>`); };
  try { const c = JSON.parse(sessionStorage.getItem('mk-chart') || 'null'); if (c && p.tab === 'prices') { st.f.model = c.model || ''; st.f.trim = c.trim || ''; if (st.f.trim && !D.live().some(x => x.model === st.f.model && x.trim === st.f.trim)) st.f.trim = ''; } sessionStorage.removeItem('mk-chart'); } catch {}
  const models = () => { const c = count(items(), x => x.model).map(x => x[0]); return [...Object.keys(TESLA), ...c.filter(m => !TESLA[m])]; };
  const uniq = (k, a = items()) => [...new Set(a.map(x => x[k]).filter(Boolean))].sort();
  const pass = f => x => (!f.model || x.model === f.model) && (!f.trim || (f.trim === '-' ? !x.trim : x.trim === f.trim)) && (!f.gen || (f.gen === '-' ? !x.gen : x.gen === f.gen)) && (!f.region || x.region === f.region)
    && (f.y1 == null || x.year >= f.y1) && (f.y2 == null || (x.year != null && x.year <= f.y2)) && (f.k1 == null || (x.km != null && x.km >= f.k1)) && (f.k2 == null || (x.km != null && x.km <= f.k2)) && (f.p1 == null || x.price >= f.p1) && (f.p2 == null || (x.price != null && x.price <= f.p2));
  const sel = (k, l, list, extra = {}) => html`<label class="f"><span>${l}</span><select data-f="${k}">${opts({ '': '전체', ...Object.fromEntries(list.map(v => [v, v])), ...extra }, st.f[k] || '')}</select></label>`;
  const rng = (a, b, l, u) => html`<div class="f"><span>${l}${u ? `(${u})` : ''}</span><span class="mk-range"><input inputmode="numeric" data-f="${a}" value="${st.f[a] ?? ''}" aria-label="${l} 최소"><i>~</i><input inputmode="numeric" data-f="${b}" value="${st.f[b] ?? ''}" aria-label="${l} 최대"></span></div>`;
  const filter = () => { const a = items().filter(x => !st.f.model || x.model === st.f.model); return html`<div class="mk-filter">${sel('model', '모델', models())}${sel('trim', '트림', uniq('trim', a), { '-': '미확인' })}${sel('gen', '세대', uniq('gen', a), { '-': '미확인(표기 없음)' })}${sel('region', '지역', uniq('region'))}${rng('y1', 'y2', '연식')}${rng('k1', 'k2', '주행거리', 'km')}${rng('p1', 'p2', '가격', '만원')}</div>`; };
  const missing = () => html`<p class="mk-note">업체가 제공하지 않아 미확인인 항목: ${MISS.filter(([k]) => !D.active()?.provides?.[k]).map(x => x[1]).join(', ')}. 원문에서 별도로 확인해야 합니다.</p>`;
  const carCell = x => html`<b>${x.model === '기타' ? x.rawModel : x.model} ${x.trim || ''}</b><small>${[x.gen, x.rawTrim && x.rawTrim !== x.trim ? x.rawTrim : '', x.trim ? '' : '트림 미확인'].filter(Boolean).join(' / ')}${x.deal ? html` <span class="warn">${x.deal === 'lease' ? '리스' : '렌트'} 표기</span>` : ''}</small>`;
  const link = x => safeUrl(x.url) ? html`<a class="link" href="${safeUrl(x.url)}" target="_blank" rel="noopener noreferrer">${x.source}</a>` : x.source;
  const ym = x => x.year ? `${x.year}${x.month ? `.${String(x.month).padStart(2, '0')}` : ''}` : un(null);

  const V = {
    overview() {
      const A = items(), ok = A.filter(usable), d = D.S.diff, has = A.length > 0, later = '기록이 쌓인 뒤 표시';
      const card = m => { const L = A.filter(x => x.model === m), s = stats(L), w = since(daily(), 7, r => r.models?.[m]); return html`<div class="mk-card">${shape(m)}<h3>${m}</h3>${s.n ? html`<b>${won(st.avg ? s.avg : s.med)}</b>` : html`<span class="muted">매물 없음</span>`}<dl><dt>매물</dt><dd>${cars(L.length)}</dd>${s.n ? html`<dt>가격 범위</dt><dd>${num(s.min)}~${num(s.max)}</dd>` : ''}<dt>7일 변화</dt><dd>${w ? move(w.v) : html`<span class="muted">기록 필요</span>`}</dd></dl></div>`; };
      const ch = n => { const w = since(daily(), n, r => r.all); return [w ? move(w.v) : '-', '', w ? `${w.from} 대비, 전체 중앙값` : later]; };
      const DY = daily().filter(r => r.day >= dayOf(Date.now() - (st.days - 1) * 864e5)).reverse(), M = r => k => r.models?.[k] ? won(r.models[k].med) : '-';
      return html`${head(label, NOTE)}${bar()}
        ${kpis([['판매 중인 매물', has ? cars(D.S.snap.total) : '-', '#/market/rivals', has ? `조회 시점 기준, 확보 ${cars(A.length)}` : ''], ['신규 매물', d ? cars(d.added.size) : '-', '', d ? `${at(D.S.prev.at)} 조회 대비` : '두 번 이상 조회하면 비교'], ['가격 인하 매물', has ? cars(A.filter(x => x.prevPrice > x.price).length) : '-', '', has ? '업체가 인하로 표시한 매물' : ''], ['전일 대비 시세', ...ch(2)], ['최근 7일 시세', ...ch(7)], ['최근 30일 시세', ...ch(30)]])}
        ${sec('모델별 시장 현황', has ? html`<div class="mk-cards">${models().map(card)}</div><p class="mk-note">세대와 트림이 섞인 값입니다. 동급 시세는 시세 분석에서 확인하세요. 상담가 표시와 리스·렌트 표기 매물 ${cars(A.length - ok.length)}는 시세에서 제외했습니다.</p>` : none(), html`<div class="seg" role="group" aria-label="대표 시세"><button type="button" data-avg="" aria-pressed="${!st.avg}">중앙값</button><button type="button" data-avg="1" aria-pressed="${st.avg}">평균값</button></div>`)}
        ${has ? html`<div class="cols">${sec('가격대별 매물 분포', hbars(bands(ok), { fmt: cars }))}${sec('모델별 매물 수', hbars(count(A, x => x.model), { fmt: cars }))}</div>` : ''}
        ${sec('시장 변화', DY.length ? html`${table(['날짜', { t: '조회 매물', n: 1 }, { t: '신규', n: 1 }, { t: '가격 인하', n: 1 }, { t: '판매 종료', n: 1 }, { t: '전체 중앙값', n: 1 }, { t: 'Model Y', n: 1 }, { t: 'Model 3', n: 1 }], DY.map(r => [html`${r.day}${r.complete === false ? html`<small class="warn">일부만 조회</small>` : ''}`, cars(r.got), cars(r.added), cars(r.cut), cars(r.gone), r.all ? won(r.all.med) : '-', M(r)('Model Y'), M(r)('Model 3')]), { cls: 'mk-tbl' })}<p class="mk-note">하루에 여러 번 불러오면 그날 마지막 조회의 시세와 그날 합계 변화 수를 남깁니다. 첫 수집일의 매물은 신규로 세지 않습니다.</p>` : empty('기록 없음', '최신 데이터를 불러오면 날짜별 시세, 매물 수, 신규, 가격 인하, 판매 종료를 기록합니다.'), html`<div class="seg" role="group" aria-label="조회 기간">${[[7, '7일'], [30, '30일'], [90, '90일'], [180, '180일'], [365, '1년']].map(([n, l]) => html`<button type="button" data-days="${n}" aria-pressed="${st.days === n}">${l}</button>`)}</div>`)}`;
    },
    prices() {
      const A = items().filter(pass(st.f)), s = stats(A), ok = A.filter(usable);
      const g = (key, order) => { const ks = order || [...new Set(ok.map(key))].filter(x => x != null).sort((a, b) => b - a); return table(['구분', { t: '매물', n: 1 }, { t: '중앙값', n: 1 }, { t: '최저', n: 1 }, { t: '최고', n: 1 }], ks.map(k => { const r = stats(ok.filter(x => key(x) === k)); return r.n ? [k, r.n, r.n >= D.conf.min ? html`<b>${won(r.med)}</b>` : html`${won(r.med)}<small class="warn">표본 부족</small>`, won(r.min), won(r.max)] : null; }).filter(Boolean)); };
      const pk = st.f.model ? (st.f.trim && st.f.trim !== '-' ? r => r.trims?.[`${st.f.model}|${st.f.trim}`] : r => r.models?.[st.f.model]) : r => r.all, DR = daily().filter(r => pk(r)).slice(-30).reverse();
      const name = st.f.model ? `${st.f.model}${st.f.trim && st.f.trim !== '-' ? ` ${st.f.trim}` : ''}` : '전체', cut = dayOf(Date.now() - (st.range - 1) * 864e5);
      const CR = daily().filter(r => pk(r) && r.day >= cut).map(r => ({ day: r.day, ...pk(r) }));
      const chart = sec(`시세 차트: ${name}`, CR.length ? priceLine(CR, { label: name, min: D.conf.min }) : empty('기록 없음', '최신 데이터를 불러온 날마다 하루 한 칸씩 쌓입니다.'), html`<div class="seg" role="group" aria-label="기간">${RANGES.map(([d, l]) => html`<button type="button" data-range="${d}" aria-pressed="${st.range === d}">${l}</button>`)}</div>`);
      const byDay = sec(`날짜별 시세: ${st.f.model ? `${st.f.model}${st.f.trim && st.f.trim !== '-' ? ` ${st.f.trim}` : ''}` : '전체'}`, DR.length ? html`${table(['날짜', { t: '매물', n: 1 }, { t: '중앙값', n: 1 }, { t: '가운데 50%', n: 1 }, { t: '최저', n: 1 }, { t: '최고', n: 1 }, { t: '이전 기록 대비', n: 1 }], DR.map((r, i) => { const x = pk(r), y = DR[i + 1] && pk(DR[i + 1]); return [r.day, cars(x.n), x.n >= D.conf.min ? html`<b>${won(x.med)}</b>` : html`${won(x.med)}<small class="warn">표본 부족</small>`, `${num(Math.round(x.q1))}~${num(Math.round(x.q3))}`, won(x.min), won(x.max), y ? move(x.med - y.med) : '-']; }), { cls: 'mk-tbl' })}<p class="mk-note">모델과 트림 조건만 적용됩니다. 연식·주행거리·지역 조건은 날짜별 통계에 반영되지 않습니다.</p>` : empty('기록 없음', '최신 데이터를 불러온 날마다 기록합니다.'));
      if (!items().length) return html`${head(label, NOTE)}${bar(!kept())}${kept()}${sec('시세', none())}${DR.length ? html`${chart}${byDay}` : ''}`;
      return html`${head(label, NOTE)}${bar(!kept())}${kept()}${sec('분석 조건', html`${filter()}${missing()}`, html`<button class="btn" type="button" data-clear>조건 지우기</button>`)}
        ${s.n ? html`${kpis([['비교 매물', cars(s.n)], ['최저 희망가', won(s.min)], ['최고 희망가', won(s.max)], ['평균 희망가', won(s.avg)], ['중앙 희망가', won(s.med)], ['주요 가격 구간', `${num(Math.round(s.q1))}~${num(Math.round(s.q3))}`, '', '가운데 50%, 만원']])}
        <p class="mk-opts">${conf(s.n)}${st.f.model && st.f.trim ? '' : html`<span class="warn">모델과 트림을 모두 선택해야 동급 비교가 됩니다.</span>`}<span class="muted">${A.length - ok.length ? `제외한 매물 ${cars(A.length - ok.length)}(상담가 표시, 리스·렌트 표기)` : ''}</span></p>
        ${chart}${byDay}
        <div class="cols">${sec('주행거리별 가격', g(x => KMS.find(k => x.km != null && x.km >= k[0] && x.km < k[1])?.[2], KMS.map(k => k[2])))}${sec('연식별 가격', g(x => x.year))}${sec('가격 분포', hbars(bands(ok).filter(x => x[1]), { fmt: cars }))}${sec('트림별 가격', g(x => x.trim, uniq('trim', ok)))}</div>` : sec('분석 결과', empty('분석에 필요한 데이터 부족', '조건에 맞는 매물이 없습니다.'))}`;
    },
    rivals() {
      const A = items(), d = D.S.diff, gap = new Map(), G = x => { const k = keyOf(x); if (!gap.has(k)) gap.set(k, gapOf(A, x, D.conf.min)); return gap.get(k); };
      if (!A.length) return html`${head(label, NOTE)}${bar()}${sec('경쟁 매물', none())}`;
      const last = v => v == null ? Infinity : v, n = st.page * 50, GN = D.S.snap.items.filter(x => x.active === false).sort((a, b) => b.goneAt - a.goneAt);
      const R = A.filter(pass(st.f)).filter(x => st.only === 'new' ? d?.added.has(keyOf(x)) : st.only === 'cut' ? x.prevPrice > x.price || d?.cut.has(keyOf(x)) : st.only === 'low' ? G(x)?.diff < 0 : true);
      R.sort({ price: (a, b) => last(a.price) - last(b.price) || 0, priceD: (a, b) => (b.price || 0) - (a.price || 0), recent: (a, b) => Number(b.id) - Number(a.id), km: (a, b) => last(a.km) - last(b.km) || 0, gap: (a, b) => last(G(a)?.rate) - last(G(b)?.rate) || 0 }[st.sort]);
      const row = x => {
        const k = keyOf(x), f = D.S.first.get(k), g = G(x), was = x.prevPrice > x.price ? x.prevPrice : d?.cut.get(k);
        return [carCell(x), ym(x), x.km != null ? km(x.km) : un(null), x.priceOdd ? html`<b>${x.price ? won(x.price) : '-'}</b><small class="warn">상담가 표시</small>` : html`<b>${won(x.price)}</b>`, f?.price ? won(f.price) : '-', html`${was ? html`${move(x.price - was)}${x.dropAt ? html`<small>${x.dropAt}</small>` : ''}` : (x.hist?.length || 0) > 1 ? '' : '-'}${(x.hist?.length || 0) > 1 ? hist(x) : ''}`,
          g ? html`${move(g.diff)}<small>${g.n}대 중앙값 ${num(Math.round(g.med))}</small>` : html`<span class="muted">비교 부족</span>`, at(f?.at), d?.added.has(k) ? html`판매 중 <span class="tag tag--new">신규</span>` : '판매 중', un(x.region), link(x)];
      };
      return html`${head(label, `${NOTE} 차량 상태가 확인되지 않은 매물이며 매입을 추천하는 것이 아닙니다.`)}${bar()}
        ${sec('조건', html`${filter()}<div class="mk-opts"><div class="seg" role="group" aria-label="보기">${[['', '전체'], ['new', '신규'], ['cut', '가격 인하'], ['low', '동급보다 저렴']].map(([k, l]) => html`<button type="button" data-only="${k}" aria-pressed="${st.only === k}" ${k === 'new' && !d ? raw('disabled title="두 번 이상 조회하면 비교합니다"') : ''}>${l}</button>`)}</div><select data-sort aria-label="정렬" style="width:auto">${opts({ price: '낮은 가격순', priceD: '높은 가격순', recent: '최신순(매물번호)', km: '짧은 주행거리순', gap: '동급보다 저렴한 순' }, st.sort)}</select><button class="btn" type="button" data-clear>조건 지우기</button></div>${missing()}`)}
        ${sec(`매물 ${cars(R.length)}`, html`${table(['차량', '연식', { t: '주행거리', n: 1 }, { t: '현재 희망가', n: 1 }, { t: '첫 확인 가격', n: 1 }, { t: '가격 변화', n: 1 }, { t: '동급 대비', n: 1 }, '첫 확인', '상태', '지역', '출처'], R.slice(0, n).map(row), { cls: 'mk-tbl', empty: empty('조건에 맞는 매물이 없습니다') })}${R.length > n ? html`<button class="btn mk-more" type="button" data-more>50대 더 보기</button>` : ''}`)}
        ${GN.length ? sec(`판매 종료 추정 ${cars(GN.length)}`, html`<p class="muted">전체를 받은 조회에서 더 이상 나오지 않은 매물입니다. 판매 완료로 확정할 수 없습니다.</p>${table(['차량', '연식', { t: '첫 확인 가격', n: 1 }, { t: '마지막 희망가', n: 1 }, '가격 이력', '첫 확인', '조회되지 않은 때', '출처'], GN.slice(0, 100).map(x => [carCell(x), ym(x), x.firstPrice ? won(x.firstPrice) : '-', won(x.price), hist(x), at(x.first), at(x.goneAt), link(x)]), { cls: 'mk-tbl' })}`) : ''}
        <p class="mk-note">첫 확인 가격과 시각은 서버에 저장된 첫 수집 값입니다(보관 기한 ${D.S.snap.stored?.retainDays ?? '-'}일 안). 동급은 모델·트림·세대 표기가 같고 연식 ±${NEAR.year}년, 주행거리 ±${num(NEAR.km)}km인 매물 ${D.conf.min}대 이상의 중앙값입니다. 출처 링크는 매물번호로 만든 주소입니다.</p>`;
    },
    stock() {
      // 고객 화면(차량 상세 02)에 보이는 값: 공개된 report/value의 중앙값 대비, 표본, 기준일. 60일 지나거나 3대 미만이면 고객에게 안 보인다
      const shown = v => { const x = vals.get(v.id); if (!x?.published) return html`<span class="muted">${x ? '비공개' : '없음'}</span>`; const old = (Date.now() - Date.parse(x.asOf + 'T00:00:00+09:00')) / 864e5 > 60; return html`${v.price ? move(v.price - x.med) : '-'}<small>${x.n}대 · ${x.asOf?.slice(5).replace('-', '/')}${x.auto ? ' · 자동' : ''}${old ? ' · 60일 지남(숨김)' : ''}</small>`; };
      const A = items(), rows = biz.rows.filter(r => !r.sold && !r.v.deletedAt).map(r => { const s = stats(peers(A, { provider: 'own', id: r.v.id, model: r.v.model, trim: r.v.trim, gen: null, year: r.v.year, km: r.v.km })); return { r, s, c: compete(r.v.price, s, D.conf) }; });
      const row = ({ r, s, c }) => [html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.year || '연식 미입력'}${r.v.km != null ? `, ${km(r.v.km)}` : ''}</small></a><button type="button" class="link" data-chart="${r.v.model}|${r.v.trim || ''}">차트</button>`, r.v.price ? won(r.v.price) : '-', shown(r.v), s.n >= D.conf.min ? html`${won(s.med)}<small>${s.n}대</small>` : html`<span class="muted">${s.n}대</span>`, c.k === 'none' ? '-' : html`${move(c.diff)}<small>${c.rate > 0 ? '+' : ''}${c.rate.toFixed(1)}%</small>`, html`<span class="mk-conf mk-conf--${c.k === 'high' ? 'low' : c.k}">${GRADE[c.k]}</span>`,
        html`${r.days}일${r.hasBuyDate ? '' : html`<small>등록일 기준</small>`}`, r.v.priceWas ? won(r.v.priceWas) : '-', r.buy != null ? won(r.buy) : html`<span class="warn">미입력</span>`, signed(r.expected), r.expected != null ? signed(r.expected + st.adj) : '-'];
      return html`${head(label, '등록한 보유 차량과 경쟁 매물의 판매 희망가를 비교합니다.', html`<button class="btn" type="button" data-conf>평가 기준</button>`)}${bar()}
        ${kpis([['보유 차량', cars(rows.length)], ...Object.entries(GRADE).map(([k, l]) => [l, cars(rows.filter(x => x.c.k === k).length)])])}
        ${sec('차량별 경쟁력', table(['차량', { t: '판매 가격', n: 1 }, { t: '고객 화면 시세', n: 1 }, { t: '동급 중앙 희망가', n: 1 }, { t: '시장 대비', n: 1 }, '평가', { t: '보유', n: 1 }, { t: '조정 전 가격', n: 1 }, { t: '매입가', n: 1 }, { t: '예상 수익', n: 1 }, { t: '가격 조정 시', n: 1 }], rows.map(row), { cls: 'mk-tbl', empty: empty('보유 차량이 없습니다') }), html`<label class="muted">가격 조정 <span class="unit" style="display:inline-flex;width:130px"><input data-adj inputmode="numeric" value="${st.adj}"><i>만원</i></span></label>`)}
        <p class="mk-note">비교 매물 ${D.conf.min}대 이상일 때만 평가합니다. 기준: ${D.conf.low}% 이하는 우수, ${D.conf.high}% 초과는 높음. 차량 상태, 사고 이력, 보증, 하드웨어, 배터리, FSD, 세대 차이는 반영되지 않았습니다.</p>`;
    },
    api() {
      const s = D.S.status, p = D.active();
      if (!s) return html`${head(label, '')}${bar()}${sec('연결 순서', html`<p>서버 함수와 비밀 저장소를 먼저 설정해야 합니다. 순서는 프로젝트의 SETUP.md '시장분석 API'에 있습니다.</p>`)}`;
      const [c, t] = { none: ['', '미연결'], untested: ['warn', '키 등록됨, 연결 확인 전'], ok: ['ok', '연결됨'], fail: ['bad', '연결 실패'] }[p.state];
      const q = (l, x) => html`<div class="mk-q mk-q--${x.level}"><div><b>${l} ${num(x.used)} / ${num(x.limit)}회</b><span>잔여 ${num(x.left)}회</span></div><i role="progressbar" aria-label="${l} 사용량" aria-valuemin="0" aria-valuemax="${x.limit}" aria-valuenow="${x.used}"><em style="width:${Math.min(100, x.used / x.limit * 100)}%"></em></i><small>${{ 0: '정상', 70: '70% 도달', 90: '90% 도달', 100: '한도 도달' }[x.level]} / 초기화 ${at(x.reset)}</small></div>`;
      const per = p.perRefresh, pol = p.policy, yn = v => v ? html`<span class="ok">확인됨</span>` : html`<span class="warn">확인되지 않음</span>`, off = p.hasKey ? '' : raw('disabled');
      return html`${head(label, 'API 키는 서버의 비밀 저장소에만 보관하며 다시 표시하지 않습니다.')}${s.test ? html`<p class="mk-test">테스트 서버입니다. 모의 응답만 사용합니다.</p>` : ''}
        <div class="cols">${sec('연결', html`<label class="f"><span>제공업체</span><select data-prov>${s.providers.map(x => html`<option value="${x.id}" ${x.id === s.active ? raw('selected') : ''} ${x.status !== 'ready' ? raw('disabled') : ''}>${x.name}${x.status !== 'ready' ? ' (준비 중)' : ''}</option>`)}</select></label>
          <dl class="mk-dl" style="margin-top:14px"><dt>상태</dt><dd><b class="${c}">${t}</b></dd><dt>API 키</dt><dd>${p.hasKey ? `등록됨${p.key ? ` (${at(p.key.at)})` : ''}` : '등록되지 않음'}</dd><dt>마지막 연결 성공</dt><dd>${at(p.lastOk)}</dd><dt>마지막 데이터 갱신</dt><dd>${at(p.lastData)}</dd></dl>${p.secretError ? html`<p class="note note--bad">${p.secretError}</p>` : ''}
          <form class="mk-key" data-keyform autocomplete="off"><input name="key" type="password" autocomplete="new-password" placeholder="${p.hasKey ? '새 API 키' : 'API 키'}" aria-label="API 키" spellcheck="false" maxlength="200"><button class="btn btn--main">${p.hasKey ? '키 변경' : '키 등록'}</button></form>
          <div class="mk-opts"><button class="btn" type="button" data-test ${off}>연결 테스트 (1회)</button><button class="btn" type="button" data-refresh ${off}>최신 데이터 불러오기 (약 ${per}회)</button>${p.hasKey ? html`<button class="btn btn--bad" type="button" data-rmkey>키 삭제</button>` : ''}<a class="link" href="${p.docs}" target="_blank" rel="noopener noreferrer">개발 문서</a></div>`)}
        ${sec('호출량', html`${q('오늘', p.quota.day)}${q('이번 달', p.quota.month)}<dl class="mk-dl"><dt>예상 사용량</dt><dd>불러오기 1번에 약 ${per}회, 하루 2번이면 ${per * 2}회(월 약 ${num(per * 60)}회). 하루 최대 ${Math.floor(p.quota.day.limit / per)}번</dd><dt>업체 문서 한도</dt><dd>일 ${num(p.quota.documented.day)}회, 월 ${num(p.quota.documented.month)}회 (${p.quota.documented.checkedAt} 확인)</dd><dt>응답의 한도</dt><dd>${p.quota.header ? `일 ${p.quota.header.limit ?? '-'}회, 잔여 ${p.quota.header.remaining}회` : '아직 응답을 받지 않음'}</dd></dl><p class="mk-note">실패한 요청도 사용량에 넣습니다. 월 초기화 시점은 업체 문서에 없어 매월 1일 09:00(한국 시간)으로 계산합니다.</p>`, html`<button class="btn" type="button" data-cap>한도 낮추기</button>`)}</div>
        <div class="cols">${sec('자동 갱신', html`<dl class="mk-dl"><dt>사용 여부</dt><dd><b>사용 안 함</b></dd><dt>이유</dt><dd>업체가 예약 수집을 허용한다는 문서가 확인되지 않았습니다. 업체 안내는 사용자가 볼 때 요청하는 방식입니다.</dd></dl>${table(['주기', { t: '하루 예상', n: 1 }, { t: '월 예상', n: 1 }, '무료 한도'], s.autoSteps.map(m => { const d = per * 1440 / m; return [`${m < 60 ? `${m}분` : `${m / 60}시간`}${m === 120 && d <= p.quota.day.limit ? ' (권장)' : ''}`, `${num(Math.round(d))}회`, `${num(Math.round(d * 30))}회`, d <= p.quota.day.limit && d * 31 <= p.quota.month.limit ? html`<span class="ok">이내</span>` : html`<span class="bad">초과</span>`]; }))}`)}
        ${sec('이용 조건 확인', html`<dl class="mk-dl"><dt>원천 플랫폼 공식 API</dt><dd>${pol.official ? '공식' : '아님. 엔카와 무관한 독립 서비스'}</dd><dt>이용약관 문서</dt><dd>${yn(pol.terms)}</dd><dt>상업적 이용</dt><dd>${pol.commercial}</dd><dt>영구 저장</dt><dd>${yn(pol.store)}</dd><dt>서버 DB 보관</dt><dd>${pol.store ? '기한 없음' : `매물과 가격 이력은 마지막 확인 뒤 ${pol.retainDays}일까지만 보관 후 삭제`}. 날짜별 통계(매물 번호 없는 집계)는 ${pol.keepStats ? '계속 보관' : '보관 안 함'}</dd><dt>자동 수집</dt><dd>${yn(pol.auto)}</dd><dt>사진 사용</dt><dd>${yn(pol.photos)}</dd><dt>재조회 방지</dt><dd>불러온 뒤 ${pol.cacheMinutes}분 안에는 API를 다시 부르지 않고 저장 자료를 씀</dd><dt>확인일</dt><dd>${pol.checkedAt} <a class="link" href="${pol.from}" target="_blank" rel="noopener noreferrer">근거</a></dd></dl>`)}</div>
        ${sec('응답 구조', p.shape ? html`<p>${at(p.shape.at)} 연결 테스트 기준. ${p.shape.missing.length ? html`<span class="warn">문서에 있지만 오지 않은 항목: ${p.shape.missing.join(', ')}</span>` : html`<span class="ok">필요한 항목이 모두 왔습니다.</span>`}</p><p class="mk-note">${p.shape.fields.map(x => `${x.k}(${x.t})`).join(', ')}</p>` : empty('확인 전', '연결 테스트를 하면 실제 응답 항목을 표시합니다.'))}
        ${sec('오류 기록', table(['시각', '동작', '내용'], p.errors.map(e => [at(e.at), e.what === 'test' ? '연결 테스트' : '매물 조회', e.msg]), { empty: empty('오류 기록이 없습니다') }))}
        ${sec('제공업체', table(['업체', '상태', '비고'], s.providers.map(x => [x.name, x.status === 'ready' ? html`<b>연동 구현</b>` : html`<span class="muted">준비 중</span>`, x.note || `${x.source} 매물`])))}`;
    },
  };
  // 조회 화면 아래에 직접 입력한 자료(호가·실거래)를 이어서 보여 준다
  const SUB = { overview: ['listings', '직접 입력한 시장 자료'], prices: ['prices', '직접 입력한 자료의 시세'] }[p.tab];
  const main = document.createElement('div'); box.append(main);
  if (SUB) { const sub = document.createElement('div'); sub.className = 'mk-sub'; box.append(sub); await manual(sub, { p: { tab: SUB[0] }, label: SUB[1], alive }); }
  const draw = () => { if (alive()) set(main, V[p.tab]()); };
  const run = (b, text, f) => busy(b, text, async () => { try { await f(); } catch (e) { toast(e.message, 'bad'); } draw(); });
  main.addEventListener('submit', e => {
    e.preventDefault(); const i = e.target.elements.key, key = i.value.trim(); i.value = ''; if (!key) return i.focus();
    run($('button', e.target), '저장 중', async () => { await D.call('setKey', { provider: D.S.status.active, key }); D.drop(); await D.loadStatus(); toast('등록했습니다. 연결 테스트로 확인해 주세요.', 'good'); });
  });
  main.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, pid = D.S.status?.active;
    if ('chart' in d) { const [model, trim] = d.chart.split('|'); sessionStorage.setItem('mk-chart', JSON.stringify({ model, trim })); location.hash = '#/market/prices'; return; }
    if ('refresh' in d) return run(b, '조회 중', async () => { const r = await D.refresh(); toast(r.cached ? `${ago(r.at)} 불러온 자료가 있어 API를 다시 부르지 않았습니다.` : `매물 ${cars(gotOf(r))}를 불러와 저장했습니다.`, 'good'); });
    if ('retry' in d) return run(b, '확인 중', () => D.ensure());
    if ('test' in d) return run(b, '확인 중', async () => { try { const r = await D.call('test', { provider: pid }); toast(`연결했습니다. 테슬라 매물 ${cars(r.total)}`, 'good'); } finally { await D.loadStatus(); } });
    if ('rmkey' in d) { if (await confirmBox('API 키 삭제', '키를 비밀 저장소에서 폐기합니다. 다시 쓰려면 새로 등록해야 합니다.', '삭제', true)) run(b, '삭제 중', async () => { await D.call('removeKey', { provider: pid }); D.drop(); await D.loadStatus(); }); return; }
    if ('cap' in d) { const o = await formBox({ title: '호출 한도 낮추기', sub: '비우면 업체 문서의 무료 한도를 씁니다.', data: D.active().quota.cap || {}, fields: [{ k: 'day', label: '하루', type: 'num', unit: '회' }, { k: 'month', label: '한 달', type: 'num', unit: '회' }] }); if (o) run(b, '저장 중', async () => { await D.call('setCap', { provider: pid, ...o }); await D.loadStatus(); }); return; }
    if ('conf' in d) {
      const o = await formBox({ title: '가격 경쟁력 평가 기준', data: D.conf, fields: [{ k: 'min', label: '최소 비교 매물', type: 'num', unit: '대', req: 1, check: v => v >= 3 ? '' : '3대 이상으로 입력해 주세요.' }, { k: 'low', label: '우수(이하)', type: 'num', unit: '%', req: 1 }, { k: 'high', label: '높음(초과)', type: 'num', unit: '%', req: 1 }] }); if (!o) return;
      if (o.low >= o.high) return toast('우수 기준은 높음 기준보다 작아야 합니다.', 'bad');
      if (await act(() => save('appSettings', 'market', o), '저장했습니다')) { D.setConf(o); draw(); } return;
    }
    if ('avg' in d) st.avg = !!d.avg; else if ('days' in d) st.days = +d.days; else if ('range' in d) st.range = +d.range; else if ('only' in d) { st.only = d.only; st.page = 1; } else if ('more' in d) st.page++; else if ('clear' in d) { st.f = { model: '', trim: '' }; st.only = ''; st.page = 1; } else return;
    draw();
  });
  main.addEventListener('change', async e => {
    const t = e.target, k = t.dataset.f;
    if (k) { if (t.tagName === 'SELECT') { st.f[k] = t.value; if (k === 'model') st.f.trim = st.f.gen = ''; } else { const s = t.value.replace(/[^\d]/g, ''); st.f[k] = s === '' ? null : +s; } st.page = 1; draw(); $(`[data-f="${k}"]`, main)?.focus(); }
    else if ('sort' in t.dataset) { st.sort = t.value; draw(); }
    else if ('adj' in t.dataset) { const v = Number(t.value.replace(/[^\d-]/g, '')); st.adj = Number.isFinite(v) ? v : 0; draw(); }
    else if ('prov' in t.dataset) { try { await D.call('setProvider', { provider: t.value }); D.drop(); await D.loadStatus(); } catch (x) { toast(x.message, 'bad'); } draw(); }
  });
  draw();
}
