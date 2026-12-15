// 데이터 분석(PARTNERS INSIGHT): 고객 방문부터 계약까지를 기존 기록으로 집계한다.
// 자료: 자체 이용 기록(events, 기기에 보관본) · 실제 저장된 접수(leads) · 차량 상태(vehicles) · 판매 금액(vehicleFinance, 대표만) · GA4(서버 함수로 집계값만)
// 메뉴 안 이동은 주소만 바꾸고(hashchange 없음) 같은 데이터로 본문만 다시 그린다
import { html, raw, set, $, $$, toast, num, toMs } from '../../js/core/util.js';
import { fs, demo } from '../../js/core/firebase.js';
import { siteKeys } from '../../js/config.js';
import * as api from '../../admin/js/api.js';
import { listLeads, list, save } from '../../admin/js/data.js';
import { allEvents } from '../../admin/js/evcache.js';
import { ic, sheet, ask, ago } from './ui.js';
import { businessHome } from './youtube.js';
import * as C from './analysis-calc.js';

const TABS = [['overview', '종합'], ['customers', '고객'], ['cars', '매물'], ['demand', '수요'], ['sales', '전환'], ['insight', '인사이트']];
const st = { per: sessionStorage.getItem('pi-per') || '7', custom: null, ga: new Map(), hist: new Map() };
const short = ms => { const d = new Date(ms + C.KST); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
const pctTxt = n => n == null ? '—' : `${n}%`;
const carName = v => [v.year, v.model, v.trim].filter(Boolean).join(' ') || '이름 미입력 차량';

/* ---------- 작은 화면 부품 ---------- */
const card = (title, body, { sub = '', more = '' } = {}) => html`<section class="pi-card"><header><h2>${title}</h2>${more}</header>${sub ? html`<p class="pi-sub">${sub}</p>` : ''}${body}</section>`;
// 상태 표시: off 미수집(수집 꺼짐), unlinked 미연동, few 표본 부족, none 기록 0건
const note = (kind, text) => html`<p class="pi-state pi-state--${kind}"><b>${{ off: '미수집', unlinked: '미연동', few: '데이터 부족', none: '0건', wait: '집계 대기' }[kind]}</b>${text}</p>`;
const change = (c, k) => k && k.prev === 0 ? html`<em class="pi-d">${k.n ? '이전 0' : '변화 없음'}</em>` : c == null ? html`<em class="pi-d">비교 없음</em>` : html`<em class="pi-d ${c > 0 ? 'is-up' : c < 0 ? 'is-down' : ''}">${c > 0 ? '▲' : c < 0 ? '▼' : ''}${Math.abs(c)}%</em>`;
function line(cur, prev, labels) {
  const all = [...cur, ...(prev || [])], max = Math.max(1, ...all), n = Math.max(cur.length, prev?.length || 0, 2), W = 320, H = 110;
  const pts = a => a.map((y, i) => `${(i * W / (n - 1)).toFixed(1)},${(H - 6 - y / max * (H - 16)).toFixed(1)}`).join(' ');
  const last = cur.length - 1, lx = last * W / (n - 1), ly = H - 6 - cur[last] / max * (H - 16);
  return html`<figure class="pi-line"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="최대 ${max}명">
    <path d="M0 ${H - 6}H${W}" class="pi-line__base"/>${prev ? raw(`<polyline points="${pts(prev)}" class="pi-line__prev"/>`) : ''}
    ${raw(`<polyline points="${pts(cur)}" class="pi-line__cur"/><circle cx="${lx}" cy="${ly}" r="3.5" class="pi-line__dot"/>`)}</svg>
    <figcaption><span>${labels[0]}</span><span class="pi-leg"><i class="is-cur"></i>이번 기간${prev ? html`<i class="is-prev"></i>이전 기간` : ''}</span><span>${labels[1]}</span></figcaption></figure>`;
}
// 가로 비율 막대(구성 비율): [이름, 값, 오른쪽 글자?]
function bars(rows, { fmt = n => num(n), total } = {}) {
  if (!rows.length) return '';
  const max = total || Math.max(1, ...rows.map(r => r[1])), hi = Math.max(...rows.map(r => r[1]));
  return html`<ul class="pi-bars">${rows.map(([k, n, right]) => html`<li class="${n === hi && n > 0 ? 'is-top' : ''}"><span class="pi-bars__k">${k}</span><span class="pi-bars__t"><i style="width:${Math.max(2, Math.round(100 * n / max))}%"></i></span><b>${right ?? fmt(n)}</b></li>`)}</ul>`;
}
const share = rows => { const t = rows.reduce((a, r) => a + r[1], 0); return bars(rows.map(([k, n]) => [k, n, `${Math.round(100 * n / (t || 1))}%`]), { total: t }); };

/* ---------- 데이터 ---------- */
async function load(me) {
  const f = await fs();
  const one = id => f.getDoc(f.doc(f.db, 'appSettings', id)).then(d => d.exists() ? d.data() : {}).catch(() => ({}));
  const [vs, leads, ev, home, cfg] = await Promise.all([api.listVehicles(), listLeads(), allEvents().catch(e => (console.warn('이용 기록 읽기 실패', e), null)), api.getHome().catch(() => ({})), one('analytics')]);
  const keep = (+cfg.retainMonths || 0) * 30 * C.DAY, now = Date.now();
  const E = (ev || []).filter(e => e.at && (!keep || now - e.at <= keep)).sort((a, b) => a.at - b.at);
  return { me, now, vs: vs.filter(v => !v.isTest), leads, ev: E, evFail: !ev, on: home.analytics === true, cfg, fin: null,
    first: Math.min(E[0]?.at || now, ...leads.map(l => toMs(l.createdAt)).filter(Boolean)), firstEv: E[0]?.at || null };
}
const evState = (D, p) => D.evFail ? note('off', '이용 기록을 읽지 못했습니다. 인터넷 연결을 확인해 주세요.')
  : !D.on && !D.ev.some(e => e.at >= p.start && e.at <= p.end) ? note('off', '이용 통계 수집이 꺼져 있습니다. 오른쪽 위 설정에서 켤 수 있습니다.')
  : D.firstEv && D.firstEv > p.end ? note('none', '이 기간에는 수집 전입니다.') : '';
async function ga4(p) {
  const key = C.kday(p.start) + ':' + C.kday(p.end);
  if (!st.ga.has(key)) st.ga.set(key, demo ? Promise.resolve({ status: 'unlinked' }) : businessHome('insight', { start: C.kday(p.start), end: C.kday(p.end) }).catch(e => ({ status: 'error', message: api.errText(e) })));
  return st.ga.get(key);
}
const GA_TXT = { unlinked: 'GA4 속성이 서버에 연결되지 않았습니다(태그 수집과 별개).', approval: 'GA4 조회 권한 승인이 필요합니다.', error: 'GA4 조회에 실패했습니다. 잠시 후 다시 확인해 주세요.', uncollected: 'GA4 집계 데이터가 아직 없습니다.' };
const gaNote = g => note(g.status === 'uncollected' ? 'none' : 'unlinked', GA_TXT[g.status] || GA_TXT.error);

/* ---------- 01 종합 현황 ---------- */
function overview(D, p) {
  const K = C.overview(D, p), off = evState(D, p), T = C.trend(D, p), F = C.funnel(D, p), pop = C.popular(D, p).slice(0, 3), ins = C.insights(D, p).filter(x => x.body).slice(0, 2);
  const val = k => k.src === 'ev' && off ? '—' : num(k.n);
  const lab = T.step === 3600e3 ? ['0시', '23시'] : T.labels.map(short);
  return html`<div class="pi-kpi">${K.map(k => html`<div class="pi-kpi__c ${k.k === 'visitors' ? 'is-key' : ''}"><span>${k.label}</span><b>${val(k)}</b>${k.src === 'ev' && off ? html`<em class="pi-d">미수집</em>` : change(k.change, k)}</div>`)}</div>
    ${off}
    ${card('고객 유입 추이', off ? '' : T.cur.some(Boolean) || T.prev?.some(Boolean) ? line(T.cur, T.prev, lab) : note('none', '이 기간 방문 기록이 없습니다.'), { sub: '방문자(기기 기준)' })}
    ${card('구매 전환 퍼널', funnelView(F, D, p), { more: html`<a class="pi-more" href="#/data/sales">자세히</a>` })}
    ${card('인기 매물', pop.length ? html`<ol class="pi-rank">${pop.map(r => html`<li><a href="#/car/${r.id}"><b>${carName(r.v)}</b><small>조회 ${num(r.views)} · 관심 ${r.wishes} · 신청 ${r.leads}</small></a></li>`)}</ol>` : off || note('none', '이 기간 조회된 매물이 없습니다.'), { more: html`<a class="pi-more" href="#/data/cars">전체</a>` })}
    ${card('주요 영업 인사이트', ins.length ? html`<ul class="pi-ins">${ins.map(x => html`<li><b>${x.title}</b><p>${x.body.split('\n')[0]}</p></li>`)}</ul>` : note('few', '판단할 만큼 기록이 쌓이면 표시합니다.'), { more: html`<a class="pi-more" href="#/data/insight">전체</a>` })}`;
}
function funnelView(F, D, p) {
  const off = evState(D, p), base = Math.max(1, F[0].n);
  return html`<ol class="pi-fun">${F.map((s, i) => html`<li><span class="pi-fun__k">${s.label}</span><span class="pi-fun__t"><i style="width:${Math.max(2, Math.round(100 * s.n / base))}%"></i></span><b>${i < 3 && off ? '—' : num(s.n)}</b><small>${i ? (s.rate == null ? '—' : `${s.rate}%`) : ''}</small></li>`)}</ol>
    <p class="pi-foot">방문~버튼 클릭은 세션, 신청 이후는 실제 저장된 웹 접수와 그 진행 상태입니다. 오른쪽 %는 전 단계 대비.</p>`;
}

/* ---------- 02 고객 분석 ---------- */
function customers(D, p, box) {
  const off = evState(D, p), U = C.customers(D, p), S = C.sectionStats(D, p);
  const peak = U.hours.map((n, h) => [h, n]).sort((a, b) => b[1] - a[1])[0];
  const blocks = [[0, 6, '새벽 0~6시'], [6, 12, '오전 6~12시'], [12, 18, '오후 12~18시'], [18, 24, '저녁 18~24시']].map(([a, b, k]) => [k, U.hours.slice(a, b).reduce((x, y) => x + y, 0)]);
  const secRows = S.rows.filter(r => r.enter || r.avg);
  set(box, html`${off}
    <div class="pi-kpi">
      <div class="pi-kpi__c"><span>신규 방문</span><b>${off ? '—' : num(U.fresh + U.unknown)}</b><em class="pi-d">기기 기준</em></div>
      <div class="pi-kpi__c"><span>재방문</span><b>${off ? '—' : num(U.back)}</b><em class="pi-d">${U.devices ? `${Math.round(100 * U.back / U.devices)}%` : '—'}</em></div>
      <div class="pi-kpi__c"><span>상담으로 이어진 방문</span><b>${off ? '—' : num(U.linked)}</b><em class="pi-d">세션 ${num(U.sessions)} 중</em></div>
      <div class="pi-kpi__c" data-ga="engage"><span>평균 참여 시간</span><b>…</b><em class="pi-d">GA4</em></div>
    </div>
    ${card('방문 시간대', U.sessions ? html`${share(blocks)}<p class="pi-foot">가장 많은 시각: ${peak[0]}시대(${peak[1]}회)</p>` : off || note('none', '방문 기록이 없습니다.'), { sub: '세션 시작 시각(한국 시간)' })}
    ${card('유입 경로', U.channels.length ? share(U.channels) : off || note('none', '방문 기록이 없습니다.'), { sub: 'UTM → 이전 사이트 순. 카카오톡 인앱은 주소가 안 넘어와 직접·미확인이 될 수 있습니다' })}
    ${card('접속 기기 · 브라우저', html`${U.sessions ? share(U.dev.filter(r => r[1])) : off || ''}<div data-ga="browser"></div>`)}
    ${card('대략적인 접속 지역', html`<div data-ga="region">${note('wait', '불러오는 중')}</div>`, { sub: 'GA4 추정 지역(시·도). 개인 위치는 받지 않습니다' })}
    ${card('관심 차량 반복 조회', U.repeat.cars.length ? html`<ol class="pi-rank">${U.repeat.cars.map(r => html`<li><a href="#/car/${r.id}"><b>${carName(r.v)}</b><small>다른 날 다시 본 기기 ${r.reviews}대 · 관심 ${r.wishes}</small></a></li>`)}</ol>` : off || note('none', '다른 날 다시 본 차량이 없습니다.'), { sub: `같은 기기가 여러 번 방문: ${off ? '—' : num(U.multi)}대` })}
    ${card('차량 상세 섹션', secRows.length ? html`<table class="pi-tab"><thead><tr><th>섹션</th><th>열람</th><th>평균 체류</th><th>이탈</th></tr></thead><tbody>${secRows.map(r => html`<tr><td>${C.SECTION_LABEL[r.k]}</td><td>${num(r.enter)}</td><td>${r.avg == null ? '—' : `${r.avg}초`}</td><td>${pctTxt(r.exitRate)}</td></tr>`)}</tbody></table>
      ${S.dwells < C.MIN.section ? note('few', `이탈률은 상세 체류 기록 ${C.MIN.section}건부터(현재 ${S.dwells}건). 체류 기록은 v3.51부터 수집합니다.`) : ''}` : off || note('none', '차량 상세 열람 기록이 없습니다.'), { sub: '열람 = 그 섹션까지 넘긴 세션, 이탈 = 마지막으로 본 섹션' })}
    ${card('메뉴별 방문 · 체류', html`<div data-ga="pages">${note('wait', '불러오는 중')}</div>`, { sub: 'GA4 페이지 기준' })}`);
  ga4(p).then(g => {
    if (!box.isConnected) return;
    const ok = g.status === 'ok', put = (k, h) => { const el = $(`[data-ga="${k}"]`, box); if (el) set(el, h); };
    const eng = $('[data-ga="engage"]', box); if (eng) set(eng, html`<span>평균 참여 시간</span><b>${ok && g.avgEngage != null ? `${Math.floor(g.avgEngage / 60)}분 ${g.avgEngage % 60}초` : '—'}</b><em class="pi-d">${ok ? 'GA4' : '미연동'}</em>`);
    put('region', ok ? (g.region.length ? share(g.region.map(([k, n]) => [k === '(not set)' ? '미확인' : k, n])) : note('none', 'GA4 지역 기록이 없습니다.')) : gaNote(g));
    put('browser', ok ? (g.browser.length ? html`<p class="pi-sub">브라우저(GA4)</p>${share(g.browser)}` : '') : html`<p class="pi-foot">브라우저: ${GA_TXT[g.status] || GA_TXT.error}</p>`);
    put('pages', ok ? (g.pages.length ? bars(g.pages.map(([path, pv, sec]) => [pageName(path), pv, `${num(pv)}회 · ${sec == null ? '—' : `${sec}초`}`])) : note('none', 'GA4 페이지 기록이 없습니다.')) : gaNote(g));
    if (ok && g.thresholded) box.insertAdjacentHTML('beforeend', String(note('few', 'GA4가 적은 표본을 일부 숨겼습니다(개인정보 보호 기준).')));
  });
}
const PAGES = { '': 'HOME', cars: '매물조회', car: '차량 상세', contact: '상담문의', sell: '내 차 판매', club: 'MEMBERS', care: '사후관리', find: '차량 찾기', compare: '비교', cost: '구매 비용', chat: '채팅', guide: '가이드', reviews: '후기', story: '스토리', for: '맞춤 제안', report: '점검 리포트', privacy: '개인정보' };
const pageName = path => { const seg = String(path).replace(/^\/(partners\/)?/, '').split('/')[0]; return PAGES[seg] ?? seg ?? path; };

/* ---------- 03 매물 분석 ---------- */
function cars(D, p, box) {
  const off = evState(D, p), R = C.stockRows(D, p).sort((a, b) => b.views - a.views), ages = R.map(r => r.age).filter(a => a != null), avgAge = ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null;
  const flag = r => [r.age >= 60 && '장기 미판매', r.viewers >= C.MIN.car && r.rate != null && r.rate < 2 && '전환 낮음'].filter(Boolean);
  const row = r => html`<li class="pi-car"><a href="#/car/${r.id}"><div class="pi-car__h"><b>${carName(r.v)}</b><span>${r.age == null ? '등록일 미상' : `${r.age}일`}</span></div>
    <dl><div><dt>조회</dt><dd>${off ? '—' : num(r.views)}</dd></div><div><dt>재조회</dt><dd>${off ? '—' : r.reviews}</dd></div><div><dt>관심</dt><dd>${off ? '—' : r.wishes}</dd></div><div><dt>상담</dt><dd>${r.consult}</dd></div><div><dt>예약</dt><dd>${r.visit}</dd></div><div><dt>구매</dt><dd>${r.direct}</dd></div></dl>
    <p>${r.rate == null ? html`상담 전환율 <em>조회자 ${C.MIN.car}명부터</em>` : html`상담 전환율 <b>${r.rate}%</b> <small>(조회자 ${r.viewers}명)</small>`}${flag(r).map(f => html`<i class="pi-flag">${f}</i>`)}</p>
    <p class="pi-price" data-price="${r.id}"></p></a></li>`;
  set(box, html`${off}
    <div class="pi-kpi">
      <div class="pi-kpi__c"><span>보유 매물</span><b>${R.length}</b><em class="pi-d">판매 중·계약 중</em></div>
      <div class="pi-kpi__c"><span>장기 미판매</span><b>${R.filter(r => r.age >= 60).length}</b><em class="pi-d">60일 이상</em></div>
      <div class="pi-kpi__c"><span>전환 낮음</span><b>${R.filter(r => flag(r).includes('전환 낮음')).length}</b><em class="pi-d">조회자 ${C.MIN.car}명+, 2% 미만</em></div>
      <div class="pi-kpi__c"><span>평균 경과일</span><b>${avgAge == null ? '—' : `${avgAge}일`}</b><em class="pi-d">보유 매물 등록 후</em></div>
    </div>
    ${card('차량별 반응', R.length ? html`<ul class="pi-cars">${R.map(row)}</ul>` : note('none', '보유 매물이 없습니다.'), { sub: '조회 = 같은 기기·차량 하루 1회, 재조회 = 다른 날 다시 본 기기, 상담·예약·구매 = 실제 접수' })}`);
  // 가격 변경 전후: 재고의 가격 변경 기록(차량당 1회 읽기, 이 화면을 열 때만)
  R.forEach(async r => {
    if (!st.hist.has(r.id)) st.hist.set(r.id, (async () => { const f = await fs(); return (await f.getDocs(f.collection(f.db, 'vehicles', r.id, 'priceHistory'))).docs.map(d => d.data()); })().catch(() => []));
    const x = C.priceEffect(D, r.v, await st.hist.get(r.id)), el = $(`[data-price="${r.id}"]`, box);
    if (!x || !el) return;
    const t = `${num(x.h.from)}→${num(x.h.to)}만원 (${short(toMs(x.h.at))})`;
    set(el, x.wait ? html`가격 변경 ${t} · 변경 후 ${C.MIN.price}일이 지나면 비교` : html`가격 변경 ${t} · 전후 ${x.span}일: 조회 ${x.before.views}→${x.after.views}, 관심 ${x.before.wishes}→${x.after.wishes}, 신청 ${x.before.leads}→${x.after.leads}`);
  });
}

/* ---------- 04 수요 분석 ---------- */
function demandView(D, p) {
  const off = evState(D, p), M = C.demand(D, p);
  const by = (t, k) => card(t, M.by[k].length ? share(M.by[k]) : off || note('none', '기록이 없습니다.'));
  const models = Object.keys(M.series).sort(), lastIdx = 3;
  return html`${off}${M.enough || off ? '' : note('few', `관심 점수 ${C.MIN.demand}점부터 선호도를 판단합니다(현재 ${M.total}점). 아래는 참고용입니다.`)}
    <p class="pi-foot pi-foot--top">관심 점수 = 조회 1 · 관심 등록 3 · 상담·예약·구매 신청 10을 차량 속성별로 합한 값</p>
    ${by('모델', 'model')}${by('트림', 'trim')}${by('연식', 'year')}${by('가격대', 'band')}${by('외장 색상', 'color')}${by('옵션(오토파일럿)', 'option')}
    ${card('검색 · 필터 이용', M.search ? html`<p class="pi-num"><b>${num(M.search)}</b>회 검색 · 차량 찾기 완료 ${num(M.finds)}회</p>${bars(M.filters)}` : off || note('none', '검색 기록이 없습니다.'))}
    ${card('검색 결과가 없는 조건', M.emptyTop.length ? bars(M.emptyTop, { fmt: n => `${n}회` }) : off || note('none', '결과 없는 검색이 없습니다.'))}
    ${card('보유 매물이 없는 수요', M.unmet.length ? bars(M.unmet, { fmt: n => `${n}건` }) : note('none', '찾는 모델의 재고가 모두 있습니다.'), { sub: `결과 없음 검색 · 찾기 결과 0 · 희망 매물 ${M.want}건 중 재고 0인 모델` })}
    ${card('기간별 수요 변화', models.length ? html`<ul class="pi-bars">${models.map(m => { const s = M.series[m], sum = s.reduce((a, b) => a + b, 0), d = sum >= 10 ? C.delta(s[lastIdx], s[0]) : null; return html`<li><span class="pi-bars__k">${m}</span><span class="pi-spark">${s.map(n => html`<i style="height:${Math.max(8, Math.round(100 * n / Math.max(1, ...s)))}%"></i>`)}</span><b>${d == null ? `${num(sum)}회` : `${d > 0 ? '+' : ''}${d}%`}</b></li>`; })}</ul>` : off || note('none', '조회 기록이 없습니다.'), { sub: '기간을 4칸으로 나눈 모델별 조회 수. 10회 이상이면 첫 칸 대비 마지막 칸 증감' })}
    ${card('매입 전략 지표', M.by.model.length ? bars(M.by.model.map(([m, s]) => { const n = D.vs.filter(v => v.model === m && ['available', 'contract'].includes(v.status)).length; return [m, s / Math.max(1, n), `재고 ${n}대 · 대당 ${Math.round(s / Math.max(1, n))}점`]; })) : off || note('none', '관심 기록이 없습니다.'), { sub: '재고 1대당 관심 점수. 높을수록 재고 대비 찾는 사람이 많다는 뜻(원인 단정 아님)' })}`;
}

/* ---------- 05 매출·전환 ---------- */
async function salesView(D, p, box) {
  const owner = D.me?.owner === true;
  if (owner && !D.fin) D.fin = await list('vehicleFinance').catch(() => null);
  const off = evState(D, p), S = C.sales(D, p);
  set(box, html`${off}
    ${card('구매 전환 단계', html`${funnelView(S.funnel, D, p)}${S.funnel.length ? html`<p class="pi-foot">이탈률: ${S.funnel.slice(1).map(s => `${s.label} ${s.drop == null ? '—' : s.drop + '%'}`).join(' · ')}</p>` : ''}`)}
    ${card('상담 · 방문예약 · 바로 구매', html`<table class="pi-tab"><thead><tr><th></th><th>버튼 클릭</th><th>신청 완료</th><th>계약</th></tr></thead><tbody>${S.kinds.map(k => html`<tr><td>${k.label}</td><td>${off ? '—' : num(k.clicks)}</td><td>${num(k.saved)}</td><td>${num(k.won)}</td></tr>`)}</tbody></table>`, { sub: '클릭은 관심 표시일 뿐이며, 신청·계약은 실제 저장된 접수와 진행 상태입니다' })}
    <div class="pi-kpi">
      <div class="pi-kpi__c is-key"><span>판매 대수</span><b>${num(S.sold)}</b><em class="pi-d">판매 완료 처리 기준</em></div>
      <div class="pi-kpi__c"><span>판매 금액</span><b>${owner ? (S.amount == null ? '—' : `${num(S.amount)}만`) : '대표 전용'}</b><em class="pi-d">${owner ? (S.missing ? `판매가 미입력 ${S.missing}대` : '판매가 입력 기준') : '개발자 계정 숨김'}</em></div>
      <div class="pi-kpi__c"><span>평균 판매 소요일</span><b>${S.avgDays == null ? '—' : `${S.avgDays}일`}</b><em class="pi-d">${owner ? '매입일→판매일' : '등록일→판매 완료'}</em></div>
      <div class="pi-kpi__c"><span>출고</span><b>${num(S.funnel[5].n)}</b><em class="pi-d">이 기간 웹 접수 중</em></div>
    </div>
    ${card('유입 채널별 성과', S.channels.length ? html`<table class="pi-tab"><thead><tr><th>채널</th><th>세션</th><th>신청</th><th>계약</th></tr></thead><tbody>${S.channels.map(r => html`<tr><td>${r.c}</td><td>${off ? '—' : num(r.sessions)}</td><td>${num(r.leads)}</td><td>${num(r.won)}</td></tr>`)}</tbody></table>` : off || note('none', '이 기간 방문·신청 기록이 없습니다.'), { sub: '세션의 첫 유입 경로 → 같은 세션의 접수 → 그 접수의 계약. 링크에 utm_source를 붙이면 정확해집니다' })}`);
}

/* ---------- 06 영업 인사이트 ---------- */
function insight(D, p) {
  const I = C.insights(D, p);
  return html`<p class="pi-foot pi-foot--top">실제 기록에 정한 규칙을 적용한 결과입니다. 함께 나타난 현상이며 원인으로 단정하지 않습니다.</p>
    ${I.map(x => card(x.title, x.k === 'lead' && x.data?.leads?.length ? html`<ol class="pi-rank">${x.data.leads.map(o => html`<li><a href="#/talk/l/${o.l.id}"><b>${o.l.name || '고객'} · ${o.l.vehicleName || '차량 미지정'}</b><small>${o.why.join(' · ') || '진행 중'}</small></a></li>`)}</ol>`
      : x.body ? html`<p class="pi-text">${x.body}</p>` : note('few', `${x.data?.need || '기록'}이 쌓이면 판단합니다.`), { more: x.go ? html`<a class="pi-more" href="${x.go}">근거</a>` : '' }))}`;
}

/* ---------- 데이터 수집 관리(설정) ---------- */
const ITEMS = [['visit', '방문 · 유입 경로(UTM)'], ['view', '매물 조회'], ['wish', '관심 등록'], ['search', '검색 · 필터'], ['empty', '검색 결과 없음'], ['find', '차량 찾기'], ['sec', '상세 섹션 진입 · 체류'], ['gallery', '사진 열람'], ['report', '점검 정보 열람'], ['cta', '상담 · 예약 · 구매 · 대출 · 보험 버튼'], ['tel', '전화 · 카카오톡'], ['lead', '신청 완료(접수 저장 후)'], ['share', '공유']];
function settings(D, rerender) {
  const owner = D.me?.owner === true, last = D.ev[D.ev.length - 1]?.at, has = new Map();
  for (const e of D.ev) has.set(e.t, (has.get(e.t) || 0) + 1);
  const ga = !!siteKeys.ga, months = +D.cfg.retainMonths || 0;
  const d = sheet(html`<h2>데이터 수집 관리</h2>
    <ul class="pi-src">
      <li><b>자체 이용 기록</b><span>${D.on ? '수집 중' : '꺼짐'}</span><small>마지막 ${last ? ago(last) : '없음'} · 누적 ${num(D.ev.length)}건 · 시작 ${D.firstEv ? C.kday(D.firstEv) : '—'}${D.evFail ? ' · 읽기 오류' : ''}</small>
        <label class="sw pi-sw"><input type="checkbox" data-on ${D.on ? raw('checked') : ''} aria-label="이용 통계 수집"></label></li>
      <li><b>GA4 태그</b><span>${ga ? '설치됨' : '미설치'}</span><small>${ga ? `측정 ID ${siteKeys.ga} · 이용 통계가 켜진 고객 화면에서만 실행` : '측정 ID 없음'}</small></li>
      <li><b>GA4 통계 조회(서버)</b><span data-gas>확인 중</span><small>지역·브라우저·참여 시간·메뉴별 체류. 서버 함수가 집계값만 전달</small></li>
      <li><b>상담 · 예약 접수</b><span>연결됨</span><small>실제 저장된 접수 ${num(D.leads.filter(l => !l.isTest).length)}건 · 마지막 ${ago(D.leads[0]?.createdAt) || '없음'}</small></li>
      <li><b>계약 · 판매 · 출고</b><span>연결됨</span><small>차량 상태(계약·판매 완료)와 접수 진행 상태. 판매 금액은 대표 계정만</small></li>
    </ul>
    <h3 class="pi-h3">수집 항목</h3>
    <ul class="pi-items">${ITEMS.map(([k, l]) => html`<li><span>${l}</span><b class="${has.get(k) ? 'is-on' : ''}">${has.get(k) ? `${num(has.get(k))}건` : D.on ? '0건' : '미수집'}</b></li>`)}
      <li><span>지역 · 브라우저 · 참여 시간 · 메뉴 체류</span><b>GA4</b></li><li><span>관리자 · 미리보기 · 예시 화면</span><b>제외</b></li></ul>
    <h3 class="pi-h3">개인정보 · 보유 기간</h3>
    <p class="pi-foot">이용 기록과 GA4에는 이름·연락처를 보내지 않고 임시 기기 번호만 씁니다. 상담 고객 정보는 접수(관리자 전용)에만 있고, 분석에서는 세션 번호로만 연결합니다. GA4 광고 신호·맞춤 광고는 꺼져 있습니다.</p>
    <label class="f pi-keep"><span>이용 기록 보유 기간</span><select data-keep ${owner ? '' : raw('disabled')}>${[[0, '제한 없음'], [6, '6개월'], [12, '12개월'], [24, '24개월']].map(([n, l]) => html`<option value="${n}" ${n === months ? raw('selected') : ''}>${l}</option>`)}</select></label>
    ${owner && months ? html`<button type="button" class="btn btn--block" data-purge>${months}개월 지난 기록 삭제</button>` : ''}
    ${owner ? '' : html`<p class="pi-foot">보유 기간과 삭제는 대표 계정만 바꿀 수 있습니다.</p>`}
    <div class="sheet__btns"><button class="btn btn--main" type="button" data-close>닫기</button></div>`);
  d.classList.add('pi-sheet');
  const now = Date.now(); ga4({ start: C.dayStart(now) - 6 * C.DAY, end: now }).then(g => { const el = $('[data-gas]', d); if (el) el.textContent = { ok: '연결됨', unlinked: '미연동', approval: '권한 승인 필요', uncollected: '연결됨 · 데이터 없음' }[g.status] || '오류'; });
  $('[data-on]', d).onchange = async e => {
    const on = e.target.checked;
    if (on && !await ask('이용 통계 수집 시작', '고객 화면의 조회·검색·클릭 기록과 GA4 태그가 켜집니다. 개인정보 처리방침에 안내된 상태에서 켜 주세요.', '켜기')) { e.target.checked = false; return; }
    try { await api.patchHome({ analytics: on }); D.on = on; toast(on ? '켰습니다' : '껐습니다'); rerender(); } catch (err) { e.target.checked = !on; toast(api.errText(err), 'bad'); }
  };
  const keep = $('[data-keep]', d); if (keep) keep.onchange = async () => {
    try { await save('appSettings', 'analytics', { retainMonths: +keep.value }); D.cfg.retainMonths = +keep.value; toast('저장했습니다'); d.close(); rerender(true); } catch (err) { toast(api.errText(err), 'bad'); }
  };
  const purge = $('[data-purge]', d); if (purge) purge.onclick = async () => {
    const cut = Date.now() - months * 30 * C.DAY;
    if (!await ask('지난 기록 삭제', `${C.kday(cut)} 이전 이용 기록을 서버에서 지웁니다. 되돌릴 수 없습니다.`, '삭제', true)) return;
    purge.disabled = true; purge.textContent = '삭제 중…';
    try {
      const f = await fs(); let n = 0;
      for (;;) { const s = await f.getDocs(f.query(f.collection(f.db, 'events'), f.where('at', '<', new Date(cut)), f.limit(300))); if (s.empty) break; await Promise.all(s.docs.map(x => f.deleteDoc(x.ref))); n += s.size; }
      toast(`${num(n)}건 삭제했습니다`); d.close();
    } catch (err) { toast(api.errText(err), 'bad'); purge.disabled = false; purge.textContent = '다시 시도'; }
  };
}

/* ---------- 화면 ---------- */
export default async function (box, { parts, me, alive }) {
  let tab = TABS.some(t => t[0] === parts[1]) ? parts[1] : 'overview';
  let D = await load(me);
  if (!alive()) return;
  const per = () => C.period(st.per, Date.now(), D.first, st.custom);
  const range = p => `${short(p.start)}${p.days > 1 ? ` ~ ${short(p.end)}` : ''} · ${p.prev ? `이전 ${p.days === 1 ? '어제 같은 시각' : p.days + '일'}과 비교` : '비교 없음'}`;
  set(box, html`<header class="bar bar--top pi-top"><span class="wordmark">PARTNERS<small>INSIGHT</small></span><button type="button" class="pi-gear" data-set aria-label="데이터 수집 관리">${ic('ops')}</button></header>
    <nav class="pi-tabs" aria-label="분석 메뉴">${TABS.map(([k, l]) => html`<button type="button" data-tab="${k}" aria-current="${k === tab}">${l}</button>`)}</nav>
    <div class="pi-per" role="group" aria-label="기간">${C.PERIODS.map(([k, l]) => html`<button type="button" data-per="${k}" aria-pressed="${k === st.per}">${l}</button>`)}</div>
    <p class="pi-range" id="piRange"></p><div class="pi-body" id="piBody"></div>`);
  const body = $('#piBody', box);
  async function draw() {
    const p = per();
    $('#piRange', box).textContent = range(p);
    $$('[data-tab]', box).forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab));
    $$('[data-per]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.per === st.per));
    try {
      if (tab === 'overview') set(body, overview(D, p));
      else if (tab === 'customers') customers(D, p, body);
      else if (tab === 'cars') cars(D, p, body);
      else if (tab === 'demand') set(body, demandView(D, p));
      else if (tab === 'sales') await salesView(D, p, body);
      else set(body, insight(D, p));
    } catch (e) { console.error(e); set(body, note('off', `계산하지 못했습니다: ${e.message || e}`)); }
  }
  box.addEventListener('click', async e => {
    const t = e.target.closest('[data-tab]');
    if (t && t.dataset.tab !== tab) { tab = t.dataset.tab; history.replaceState(null, '', `#/data/${tab}`); scrollTo(0, 0); return draw(); }
    // 본문의 '자세히·전체·근거'가 분석 메뉴 안이면 주소만 바꾼다
    const a = e.target.closest('a[href^="#/data/"]');
    if (a) { e.preventDefault(); tab = a.getAttribute('href').split('/')[2]; history.replaceState(null, '', `#/data/${tab}`); scrollTo(0, 0); return draw(); }
    const pb = e.target.closest('[data-per]');
    if (pb) {
      if (pb.dataset.per === 'custom') return pickRange();
      st.per = pb.dataset.per; sessionStorage.setItem('pi-per', st.per); return draw();
    }
    if (e.target.closest('[data-set]')) settings(D, async reload => { if (reload) { D = { ...await load(me), fin: D.fin }; } draw(); });
  });
  function pickRange() {
    const today = C.kday(Date.now()), from = st.custom?.from || C.kday(Date.now() - 29 * C.DAY), min = C.kday(D.first);
    const d = sheet(html`<h2>상세 기간 설정</h2><div class="pi-dates"><label class="f"><span>시작일</span><input type="date" name="from" value="${from}" min="${min}" max="${today}"></label><label class="f"><span>종료일</span><input type="date" name="to" value="${st.custom?.to || today}" min="${min}" max="${today}"></label></div>
      <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-ok>적용</button></div>`);
    $('[data-ok]', d).onclick = () => {
      const a = $('[name=from]', d).value, b = $('[name=to]', d).value;
      if (!a || !b || a > b) return toast('시작일이 종료일보다 늦습니다', 'bad');
      st.custom = { from: a, to: b }; st.per = 'custom'; d.close(); draw();
    };
  }
  await draw();
}
