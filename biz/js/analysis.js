// 데이터 분석(PARTNERS INSIGHT): 고객 방문부터 계약까지를 기존 기록으로 집계한다.
// 자료: 자체 이용 기록(events, 기기에 보관본) · 실제 저장된 접수(leads) · 차량 상태(vehicles) · 판매 금액(vehicleFinance, 대표만) · GA4(서버 함수로 집계값만)
// 메뉴 안 이동은 주소만 바꾸고(hashchange 없음) 같은 데이터로 본문만 다시 그린다. 본문은 한 화면 = 한 주제(풀 페이지 스크롤)
import { html, raw, set, $, $$, toast, num, toMs } from '../../js/core/util.js';
import { fs, demo } from '../../js/core/firebase.js';
import { siteKeys } from '../../js/config.js';
import * as api from '../../admin/js/api.js';
import { listLeads, list, save } from '../../admin/js/data.js';
import { allEvents } from '../../admin/js/evcache.js';
import { ic, sheet, ask, ago } from './ui.js';
import { businessHome } from './youtube.js';
import * as C from './analysis-calc.js';
import { fps } from './fps.js';

// 4칸(v4.36 사용자 '너무 많다, 통합'): 요약(핵심 지표·고객 순환·영업 인사이트) · 고객(유입·전환·오너·생애가치) · 매물(반응·판매·수요) · 시장.
// 예전 주소(순환·전환·수요·전략)는 합쳐진 탭으로 연다. 시장 = 예전 하단 메뉴 '시장분석'(v3.53에서 합침), 전략 = 영업 인사이트
const TABS = [['overview', '요약'], ['customers', '고객'], ['cars', '매물'], ['market', '시장']];
const ALIAS = { loop: 'customers', sales: 'customers', demand: 'cars', insight: 'overview' };
const st = { per: sessionStorage.getItem('pi-per') || '7', custom: null, ga: new Map(), hist: new Map() };
const short = ms => { const d = new Date(ms + C.KST); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
const pctTxt = n => n == null ? '—' : `${n}%`;
const carName = v => [v.year, v.model, v.trim].filter(Boolean).join(' ') || '이름 미입력 차량';

/* ---------- 작은 화면 부품 ---------- */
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
// 예시 미리보기: GA4 대신 지어낸 값(기기·지역·페이지)
const DEMO_GA = { status: 'ok', avgEngage: 154, region: [['서울', 41], ['경기', 33], ['인천', 9], ['부산', 7], ['대전', 5], ['그 밖', 5]], browser: [['Safari', 46], ['Chrome', 31], ['삼성 인터넷', 14], ['카카오톡', 9]],
  pages: [['/partners/car/', 1840, 96], ['/partners/', 1320, 38], ['/partners/cars/', 1110, 64], ['/partners/contact/', 420, 41], ['/partners/sell/', 260, 72], ['/partners/club/', 190, 55]] };
async function ga4(p) {
  const key = C.kday(p.start) + ':' + C.kday(p.end);
  if (!st.ga.has(key)) st.ga.set(key, demo ? Promise.resolve(DEMO_GA) : businessHome('insight', { start: C.kday(p.start), end: C.kday(p.end) }).catch(e => ({ status: 'error', message: api.errText(e) })));
  return st.ga.get(key);
}
const GA_TXT = { unlinked: 'GA4 속성이 서버에 연결되지 않았습니다(태그 수집과 별개).', approval: 'GA4 조회 권한 승인이 필요합니다.', error: 'GA4 조회에 실패했습니다. 잠시 후 다시 확인해 주세요.', uncollected: 'GA4 집계 데이터가 아직 없습니다.' };
const gaNote = g => note(g.status === 'uncollected' ? 'none' : 'unlinked', GA_TXT[g.status] || GA_TXT.error);

/* ---------- 화면 조각: 한 화면(섹션) = 한 주제 ---------- */
// S(제목, 내용, { sub, more, bare }): bare가 아니면 내용을 흰 카드에 담는다
const S = (t, body, o = {}) => ({ t, body, ...o });
const box2 = (t, body) => html`<div class="pi-card"><h3 class="pi-h3">${t}</h3>${body}</div>`;
const kpis = (rows, cls = '') => html`<div class="pi-kpi ${cls}">${rows.map(([label, val, d, key]) => html`<div class="pi-kpi__c ${key ? 'is-key' : ''}"><span>${label}</span><b>${val}</b>${d || ''}</div>`)}</div>`;

/* ---------- 01 종합 현황 ---------- */
function overview(D, p) {
  const K = C.overview(D, p), off = evState(D, p), T = C.trend(D, p), F = C.funnel(D, p), pop = C.popular(D, p).slice(0, 3), ins = C.insights(D, p).filter(x => x.body).slice(0, 3);
  const val = k => k.src === 'ev' && off ? '—' : num(k.n);
  const lab = T.step === 3600e3 ? ['0시', '23시'] : T.labels.map(short);
  // 첫 화면: KPI 6개(3×2) + 유입 추이. 비교 기간이 없으면 증감 줄을 숨긴다(위 기간 줄에 '비교 없음')
  return [
    S('핵심 지표', html`${kpis(K.map(k => [k.label, val(k), k.src === 'ev' && off ? html`<em class="pi-d">미수집</em>` : p.prev ? change(k.change, k) : '', k.k === 'visitors']), 'pi-kpi--6')}${off}
      <div class="pi-card pi-card--grow"><h3 class="pi-h3">고객 유입 추이 <small>방문자(기기 기준)</small></h3>${off ? '' : T.cur.some(Boolean) || T.prev?.some(Boolean) ? line(T.cur, T.prev, lab) : note('none', '이 기간 방문 기록이 없습니다.')}</div>`, { bare: true }),
    S('구매 전환 퍼널', funnelView(F, D, p), { more: html`<a class="pi-more" href="#/data/sales">자세히</a>` }),
    S('인기 매물', pop.length ? html`<ol class="pi-rank">${pop.map(r => html`<li><a href="#/car/${r.id}"><b>${carName(r.v)}</b><small>조회 ${num(r.views)} · 관심 ${r.wishes} · 신청 ${r.leads}</small></a></li>`)}</ol>` : off || note('none', '이 기간 조회된 매물이 없습니다.'), { more: html`<a class="pi-more" href="#/data/cars">전체</a>` }),
    S('주요 영업 인사이트', ins.length ? html`<ul class="pi-ins">${ins.map(x => html`<li><b>${x.title}</b><p>${x.body.split('\n')[0]}</p></li>`)}</ul>` : note('few', '판단할 만큼 기록이 쌓이면 표시합니다.'), { more: html`<a class="pi-more" href="#/data/insight">전체</a>` }),
  ];
}
function funnelView(F, D, p) {
  const off = evState(D, p), base = Math.max(1, F[0].n);
  return html`<ol class="pi-fun">${F.map((s, i) => html`<li><span class="pi-fun__k">${s.label}</span><span class="pi-fun__t"><i style="width:${Math.max(2, Math.round(100 * s.n / base))}%"></i></span><b>${i < 3 && off ? '—' : num(s.n)}</b><small>${i ? (s.rate == null ? '—' : `${s.rate}%`) : ''}</small></li>`)}</ol>
    <p class="pi-foot">방문~버튼 클릭은 세션, 신청 이후는 실제 저장된 웹 접수와 그 진행 상태입니다. 오른쪽 %는 전 단계 대비.</p>`;
}

/* ---------- 순환: 고객 순환 성과판(v4.36) ---------- */
// 방문 → 일반 회원 → 관심 → 상담·방문 → 구매 → 오너 → 재매입·재구매 → 소개. 회원 매출·생애가치는 대표 계정만
async function loopView(D, p) {
  const owner = D.me?.owner === true;
  if (!D.mem) D.mem = await list('members').catch(() => []);
  if (owner && !D.fin) D.fin = await list('vehicleFinance').catch(() => null);
  const off = evState(D, p), O = C.loop(D, p), ch = C.loopChannels(D, p), d = t => html`<em class="pi-d">${t}</em>`;
  const base = Math.max(1, ...O.steps.map(s => s.n)), ev = i => (i === 0 || i === 2) && off;
  const V = owner ? C.memberValue(D) : null, man = n => n == null ? '—' : `${num(n)}만`;
  return [
    S('고객 순환', html`${off}<ol class="pi-fun pi-fun--loop">${O.steps.map((s, i) => html`<li><span class="pi-fun__k">${s.label}</span><span class="pi-fun__t"><i style="width:${Math.max(2, Math.round(100 * s.n / base))}%"></i></span><b>${ev(i) ? '—' : num(s.n)}</b><small>${i ? (s.rate == null ? '—' : `${s.rate}%`) : ''}</small></li>`)}</ol>
      <p class="pi-foot">방문·관심은 기기, 나머지는 실제 가입·접수·인증 기록입니다. %는 가입·관심·상담은 방문 대비, 구매는 상담 대비, 오너는 구매 대비입니다.</p>`, { sub: '이 기간에 각 단계에 들어온 수' }),
    S('경로별 순환', ch.length ? html`<table class="pi-tab"><thead><tr><th>경로</th><th>방문</th><th>가입</th><th>신청</th><th>구매</th></tr></thead><tbody>${ch.map(r => html`<tr><td>${r.c}</td><td>${off ? '—' : html`${num(r.sessions)}<small class="pi-pct">${Math.round(100 * r.sessions / Math.max(1, ch.reduce((a, x) => a + x.sessions, 0)))}%</small>`}</td><td>${num(r.joins)}</td><td>${num(r.leads)}</td><td>${num(r.won)}</td></tr>`)}</tbody></table>
      <p class="pi-foot">방문 아래 %는 비중. 직접 재방문은 30일 안의 마지막 경로로 셉니다.</p>` : off || note('none', '이 기간 방문·가입·신청 기록이 없습니다.'),
      { more: html`<button type="button" class="pi-more" data-shl>링크 만들기</button>` }),
    S('오너 관계', kpis([['오너 회원', num(O.owners), d(`일반 회원 ${num(O.members)}명`), true], ['알림 받는 오너', num(O.notify), d(O.owners ? `${Math.round(100 * O.notify / O.owners)}%` : '—')],
      ['재구매 문의', num(O.rebuy.asks), d(`계약 ${num(O.rebuy.won)}`)], ['재매입 신청', num(O.resell.asks), d(`매입 완료 ${num(O.resell.won)}`)],
      ['소개 문의', num(O.refer.asks), d(`소개한 회원 ${num(O.refer.members)}명`)], ['소개 구매', num(O.refer.won), d(`보상 지급 ${num(O.refer.paid)}`)]]), { bare: true, sub: '오너·알림은 지금 기준, 문의·구매는 이 기간' }),
    S('회원 매출 · 생애가치', owner ? kpis([['오너 매출 합계', man(V.total), d(V.missing ? `판매가 미입력 ${V.missing}대` : `오너 ${num(V.owners)}명`), true], ['오너 1인당 매출', man(V.avg), d('판매가 입력 기준')],
      ['재구매 오너 매출', man(V.repeatSum), d(`${num(V.repeatOwners)}명 · 2대 이상`)], ['소개로 생긴 매출', man(V.referSum), d(`계약 ${num(V.referN)}건`)]]) : note('off', '대표 계정에서만 보입니다.'), { bare: owner, sub: '누적 · 구매 인증 회원의 구매 차량 판매가 기준' }),
  ];
}

/* ---------- 02 고객 분석 ---------- */
function customers(D, p) {
  const off = evState(D, p), U = C.customers(D, p), Sx = C.sectionStats(D, p);
  const peak = U.hours.map((n, h) => [h, n]).sort((a, b) => b[1] - a[1])[0];
  const blocks = [[0, 6, '새벽 0~6시'], [6, 12, '오전 6~12시'], [12, 18, '오후 12~18시'], [18, 24, '저녁 18~24시']].map(([a, b, k]) => [k, U.hours.slice(a, b).reduce((x, y) => x + y, 0)]);
  const secRows = Sx.rows.filter(r => r.enter || r.avg);
  const d = t => html`<em class="pi-d">${t}</em>`;
  return [
    S('신규 · 재방문', html`${off}${kpis([['신규 방문', off ? '—' : num(U.fresh + U.unknown), d('기기 기준')], ['재방문', off ? '—' : num(U.back), d(U.devices ? `${Math.round(100 * U.back / U.devices)}%` : '—')], ['상담으로 이어진 방문', off ? '—' : num(U.linked), d(`세션 ${num(U.sessions)} 중`)], ['평균 참여 시간', '…', d('GA4')]])}
      ${box2('방문 시간대', U.sessions ? html`${share(blocks)}<p class="pi-foot">가장 많은 시각: ${peak[0]}시대(${peak[1]}회)</p>` : off || note('none', '방문 기록이 없습니다.'))}`, { bare: true }),
    S('유입 경로', html`${U.channels.length ? share(U.channels) : off || note('none', '방문 기록이 없습니다.')}<p class="pi-foot">UTM → 이전 사이트 순. 카카오톡 인앱은 주소가 안 넘어와 직접·미확인이 될 수 있습니다.</p>`),
    S('기기 · 브라우저 · 지역', html`${box2('접속 기기', U.sessions ? share(U.dev.filter(r => r[1])) : off || note('none', '기록이 없습니다.'))}${box2('브라우저', html`<div data-ga="browser">${note('wait', '불러오는 중')}</div>`)}${box2('대략적인 접속 지역', html`<div data-ga="region">${note('wait', '불러오는 중')}</div>`)}`, { bare: true, sub: '브라우저·지역은 GA4 추정값(시·도)입니다. 개인 위치는 받지 않습니다' }),
    S('관심 차량 반복 조회', U.repeat.cars.length ? html`<ol class="pi-rank">${U.repeat.cars.map(r => html`<li><a href="#/car/${r.id}"><b>${carName(r.v)}</b><small>다른 날 다시 본 기기 ${r.reviews}대 · 관심 ${r.wishes}</small></a></li>`)}</ol>` : off || note('none', '다른 날 다시 본 차량이 없습니다.'), { sub: `같은 기기가 여러 번 방문: ${off ? '—' : num(U.multi)}대` }),
    S('차량 상세 섹션', secRows.length ? html`<table class="pi-tab"><thead><tr><th>섹션</th><th>열람</th><th>평균 체류</th><th>이탈</th></tr></thead><tbody>${secRows.map(r => html`<tr><td>${C.SECTION_LABEL[r.k]}</td><td>${num(r.enter)}</td><td>${r.avg == null ? '—' : `${r.avg}초`}</td><td>${pctTxt(r.exitRate)}</td></tr>`)}</tbody></table>
      ${Sx.dwells < C.MIN.section ? note('few', `이탈률은 상세 체류 기록 ${C.MIN.section}건부터(현재 ${Sx.dwells}건). 체류 기록은 v3.51부터 수집합니다.`) : ''}` : off || note('none', '차량 상세 열람 기록이 없습니다.'), { sub: '열람 = 그 섹션까지 넘긴 세션, 이탈 = 마지막으로 본 섹션' }),
    S('메뉴별 방문 · 체류', html`<div data-ga="pages">${note('wait', '불러오는 중')}</div>`, { sub: 'GA4 페이지 기준' }),
  ];
}
function customersAfter(root, p) {
  ga4(p).then(g => {
    if (!root.isConnected) return;
    const ok = g.status === 'ok', put = (k, h) => { const el = $(`[data-ga="${k}"]`, root); if (el) set(el, h); };
    const eng = $$('.pi-kpi__c', root)[3]; if (eng) set(eng, html`<span>평균 참여 시간</span><b>${ok && g.avgEngage != null ? `${Math.floor(g.avgEngage / 60)}분 ${g.avgEngage % 60}초` : '—'}</b><em class="pi-d">${ok ? 'GA4' : '미연동'}</em>`);
    put('region', ok ? (g.region.length ? share(g.region.map(([k, n]) => [k === '(not set)' ? '미확인' : k, n])) : note('none', 'GA4 지역 기록이 없습니다.')) : gaNote(g));
    put('browser', ok ? (g.browser.length ? share(g.browser) : note('none', 'GA4 기록이 없습니다.')) : gaNote(g));
    put('pages', ok ? (g.pages.length ? bars(g.pages.map(([path, pv, sec]) => [pageName(path), pv, `${num(pv)}회 · ${sec == null ? '—' : `${sec}초`}`])) + (g.thresholded ? String(note('few', 'GA4가 적은 표본을 일부 숨겼습니다.')) : '') : note('none', 'GA4 페이지 기록이 없습니다.')) : gaNote(g));
  });
}
const PAGES = { '': 'HOME', cars: '매물조회', car: '차량 상세', contact: '상담문의', sell: '내 차 판매', club: 'MEMBERS', care: '사후관리', find: '차량 찾기', compare: '비교', cost: '구매 비용', chat: '채팅', guide: '가이드', reviews: '후기', story: '스토리', for: '맞춤 제안', report: '점검 리포트', privacy: '개인정보' };
const pageName = path => { const seg = String(path).replace(/^\/(partners\/)?/, '').split('/')[0]; return PAGES[seg] ?? seg ?? path; };

/* ---------- 03 매물 분석 ---------- */
function cars(D, p) {
  const off = evState(D, p), R = C.stockRows(D, p).sort((a, b) => b.views - a.views), ages = R.map(r => r.age).filter(a => a != null), avgAge = ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null;
  const flag = r => [r.age >= 60 && '장기 미판매', r.viewers >= C.MIN.car && r.rate != null && r.rate < 2 && '전환 낮음'].filter(Boolean);
  const d = t => html`<em class="pi-d">${t}</em>`;
  const row = r => html`<li class="pi-car"><a href="#/car/${r.id}"><div class="pi-car__h"><b>${carName(r.v)}</b><span>${r.age == null ? '등록일 미상' : `${r.age}일`}</span></div>
    <dl><div><dt>조회</dt><dd>${off ? '—' : num(r.views)}</dd></div><div><dt>재조회</dt><dd>${off ? '—' : r.reviews}</dd></div><div><dt>관심</dt><dd>${off ? '—' : r.wishes}</dd></div><div><dt>상담</dt><dd>${r.consult}</dd></div><div><dt>예약</dt><dd>${r.visit}</dd></div><div><dt>구매</dt><dd>${r.direct}</dd></div></dl>
    <p>${r.rate == null ? html`상담 전환율 <em>조회자 ${C.MIN.car}명부터</em>` : html`상담 전환율 <b>${r.rate}%</b> <small>(조회자 ${r.viewers}명)</small>`}${flag(r).map(f => html`<i class="pi-flag">${f}</i>`)}</p>
    <p class="pi-price" data-price="${r.id}"></p></a></li>`;
  const flagged = R.filter(r => flag(r).length);
  return [
    S('보유 매물 현황', html`${off}${kpis([['보유 매물', R.length, d('판매 중·계약 중')], ['평균 경과일', avgAge == null ? '—' : `${avgAge}일`, d('등록 후')], ['장기 미판매', R.filter(r => r.age >= 60).length, d('60일 이상')], ['전환 낮음', R.filter(r => flag(r).includes('전환 낮음')).length, d(`조회자 ${C.MIN.car}명+, 2% 미만`)]])}
      ${box2('점검이 필요한 매물', flagged.length ? html`<ol class="pi-rank">${flagged.slice(0, 3).map(r => html`<li><a href="#/car/${r.id}"><b>${carName(r.v)}</b><small>${flag(r).join(' · ')} · ${r.age}일 · 조회 ${off ? '—' : r.views}</small></a></li>`)}</ol>` : note('none', '장기 미판매·전환 낮음 매물이 없습니다.'))}`, { bare: true }),
    S('차량별 반응', R.length ? html`<ul class="pi-cars">${R.map(row)}</ul>` : note('none', '보유 매물이 없습니다.'), { bare: true, sub: '조회 = 같은 기기·차량 하루 1회, 재조회 = 다른 날 다시 본 기기, 상담·예약·구매 = 실제 접수' }),
  ];
}
function carsAfter(root, D) {
  // 가격 변경 전후: 재고의 가격 변경 기록(차량당 1회 읽기, 이 화면을 열 때만)
  $$('[data-price]', root).forEach(async el => {
    const id = el.dataset.price, v = D.vs.find(x => x.id === id); if (!v) return;
    if (!st.hist.has(id)) st.hist.set(id, (async () => { const f = await fs(); return (await f.getDocs(f.collection(f.db, 'vehicles', id, 'priceHistory'))).docs.map(d => d.data()); })().catch(() => []));
    const x = C.priceEffect(D, v, await st.hist.get(id));
    if (!x || !el.isConnected) return;
    const t = `${num(x.h.from)}→${num(x.h.to)}만원 (${short(toMs(x.h.at))})`;
    set(el, x.wait ? html`가격 변경 ${t} · 변경 후 ${C.MIN.price}일이 지나면 비교` : html`가격 변경 ${t} · 전후 ${x.span}일: 조회 ${x.before.views}→${x.after.views}, 관심 ${x.before.wishes}→${x.after.wishes}, 신청 ${x.before.leads}→${x.after.leads}`);
  });
}

/* ---------- 04 수요 분석 ---------- */
function demandView(D, p) {
  const off = evState(D, p), M = C.demand(D, p);
  const by = k => M.by[k].length ? share(M.by[k]) : off || note('none', '기록이 없습니다.');
  const models = Object.keys(M.series).sort();
  const few = M.enough || off ? '' : note('few', `관심 점수 ${C.MIN.demand}점부터 선호도를 판단합니다(현재 ${M.total}점). 참고용입니다.`);
  const sub = '관심 점수 = 조회 1 · 관심 등록 3 · 상담·예약·구매 신청 10';
  return [
    S('모델 · 트림 선호', html`${few}${box2('모델', by('model'))}${box2('트림', by('trim'))}`, { bare: true, sub }),
    S('연식 · 가격대 선호', html`${box2('연식', by('year'))}${box2('가격대', by('band'))}`, { bare: true, sub }),
    S('색상 · 옵션 선호', html`${box2('외장 색상', by('color'))}${box2('오토파일럿 옵션', by('option'))}`, { bare: true, sub }),
    S('검색 · 필터', html`${box2('검색 · 필터 이용', M.search ? html`<p class="pi-num"><b>${num(M.search)}</b>회 검색 · 차량 찾기 완료 ${num(M.finds)}회</p>${bars(M.filters)}` : off || note('none', '검색 기록이 없습니다.'))}
      ${box2('검색 결과가 없는 조건', M.emptyTop.length ? bars(M.emptyTop, { fmt: n => `${n}회` }) : off || note('none', '결과 없는 검색이 없습니다.'))}`, { bare: true }),
    S('재고 없는 수요 · 수요 변화', html`${box2('보유 매물이 없는 수요', M.unmet.length ? bars(M.unmet, { fmt: n => `${n}건` }) : note('none', `찾는 모델의 재고가 모두 있습니다(희망 매물 ${M.want}건 포함).`))}
      ${box2('기간별 모델 조회 변화', models.length ? html`<ul class="pi-bars">${models.map(m => { const s = M.series[m], sum = s.reduce((a, b) => a + b, 0), dd = sum >= 10 ? C.delta(s[3], s[0]) : null; return html`<li><span class="pi-bars__k">${m}</span><span class="pi-spark">${s.map(n => html`<i style="height:${Math.max(8, Math.round(100 * n / Math.max(1, ...s)))}%"></i>`)}</span><b>${dd == null ? `${num(sum)}회` : `${dd > 0 ? '+' : ''}${dd}%`}</b></li>`; })}</ul><p class="pi-foot">기간을 4칸으로 나눈 조회 수. 10회 이상이면 첫 칸 대비 마지막 칸 증감</p>` : off || note('none', '조회 기록이 없습니다.'))}`, { bare: true }),
    S('매입 전략 지표', M.by.model.length ? html`${bars(M.by.model.map(([m, s]) => { const n = D.vs.filter(v => v.model === m && ['available', 'contract'].includes(v.status)).length; return [m, s / Math.max(1, n), `재고 ${n}대 · 대당 ${Math.round(s / Math.max(1, n))}점`]; }))}<p class="pi-foot">재고 1대당 관심 점수. 높을수록 재고 대비 찾는 사람이 많다는 뜻입니다(원인 단정 아님).</p>` : off || note('none', '관심 기록이 없습니다.')),
  ];
}

/* ---------- 05 매출·전환 ---------- */
async function salesView(D, p) {
  const owner = D.me?.owner === true;
  if (owner && !D.fin) D.fin = await list('vehicleFinance').catch(() => null);
  const off = evState(D, p), Sa = C.sales(D, p), d = t => html`<em class="pi-d">${t}</em>`;
  return [
    S('구매 전환 단계', html`${off}${funnelView(Sa.funnel, D, p)}<p class="pi-foot">이탈률: ${Sa.funnel.slice(1).map(s => `${s.label} ${s.drop == null ? '—' : s.drop + '%'}`).join(' · ')}</p>`),
    S('상담 · 방문예약 · 바로 구매', html`<table class="pi-tab"><thead><tr><th></th><th>버튼 클릭</th><th>신청 완료</th><th>계약</th></tr></thead><tbody>${Sa.kinds.map(k => html`<tr><td>${k.label}</td><td>${off ? '—' : num(k.clicks)}</td><td>${num(k.saved)}</td><td>${num(k.won)}</td></tr>`)}</tbody></table><p class="pi-foot">클릭은 관심 표시일 뿐이며, 신청·계약은 실제 저장된 접수와 진행 상태입니다.</p>`),
    S('판매 성과', kpis([['판매 대수', num(Sa.sold), d('판매 완료 처리 기준'), true], ['판매 금액', owner ? (Sa.amount == null ? '—' : `${num(Sa.amount)}만`) : '대표 전용', d(owner ? (Sa.missing ? `판매가 미입력 ${Sa.missing}대` : '판매가 입력 기준') : '개발자 계정 숨김')], ['평균 판매 소요일', Sa.avgDays == null ? '—' : `${Sa.avgDays}일`, d(owner ? '매입일→판매일' : '등록일→판매 완료')], ['출고', num(Sa.funnel[5].n), d('이 기간 웹 접수 중')]]), { bare: true }),
    S('유입 채널별 성과', Sa.channels.length ? html`<table class="pi-tab"><thead><tr><th>채널</th><th>세션</th><th>신청</th><th>계약</th></tr></thead><tbody>${Sa.channels.map(r => html`<tr><td>${r.c}</td><td>${off ? '—' : num(r.sessions)}</td><td>${num(r.leads)}</td><td>${num(r.won)}</td></tr>`)}</tbody></table>` : off || note('none', '이 기간 방문·신청 기록이 없습니다.'), { sub: '세션의 첫 유입 → 같은 세션의 접수 → 그 접수의 계약. 링크에 utm_source를 붙이면 정확해집니다' }),
  ];
}

/* ---------- 06 영업 인사이트(규칙 7개를 두 개씩 한 화면에) ---------- */
function insight(D, p) {
  const I = C.insights(D, p), one = x => html`<div class="pi-card"><div class="pi-card__h"><h3 class="pi-h3">${x.title}</h3>${x.go ? html`<a class="pi-more" href="${x.go}">근거</a>` : ''}</div>${x.k === 'lead' && x.data?.leads?.length ? html`<ol class="pi-rank">${x.data.leads.map(o => html`<li><a href="#/talk/l/${o.l.id}"><b>${o.l.name || '고객'} · ${o.l.vehicleName || '차량 미지정'}</b><small>${o.why.join(' · ') || '진행 중'}</small></a></li>`)}</ol>`
    : x.body ? html`<p class="pi-text">${x.body}</p>` : note('few', `${x.data?.need || '기록'}이 쌓이면 판단합니다.`)}</div>`;
  const out = [];
  for (let i = 0; i < I.length; i += 2) out.push(S(i ? '영업 인사이트' : '영업 인사이트', html`${I.slice(i, i + 2).map(one)}`, { bare: true, sub: i ? '' : '실제 기록에 정한 규칙을 적용한 결과입니다. 함께 나타난 현상이며 원인으로 단정하지 않습니다' }));
  return out;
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
// 위: 머리·분석 메뉴·기간(고정). 아래: 주제별 한 화면씩 넘기는 풀 페이지 스크롤(biz/js/fps.js)
export default async function (box, { parts, me, alive }) {
  let tab = ALIAS[parts[1]] || (TABS.some(t => t[0] === parts[1]) ? parts[1] : 'overview'), pager = null;
  let D = await load(me);
  if (!alive()) return;
  const per = () => C.period(st.per, Date.now(), D.first, st.custom);
  const perLabel = () => st.per === 'custom' ? '기간 설정' : C.PERIODS.find(x => x[0] === st.per)?.[1];
  const range = p => `${short(p.start)}${p.days > 1 ? ` ~ ${short(p.end)}` : ''} · ${p.prev ? `이전 ${p.days === 1 ? '어제 같은 시각' : p.days + '일'}과 비교` : '비교 없음'}`;
  set(box, html`<header class="bar bar--top"><span class="wordmark">PARTNERS<small>INSIGHT</small></span></header>
    <div class="view-title"><h1 class="title">데이터 분석</h1><button type="button" class="pi-gear" data-set aria-label="데이터 수집 관리">${ic('ops')}</button></div>
    <nav class="pi-tabs" aria-label="분석 메뉴">${TABS.map(([k, l]) => html`<button type="button" data-tab="${k}" aria-current="${k === tab}">${l}</button>`)}</nav>
    <div class="pi-range"><span id="piRange"></span><button type="button" class="pi-perb" data-per-open aria-haspopup="dialog"><span id="piPer"></span>${ic('cal')}</button></div>
    <div class="fps pi-fps" id="piVp"><div class="fps__tr"></div><nav class="fps__dots" aria-label="화면 이동"></nav></div>`);
  const vp = $('#piVp', box);
  async function draw() {
    const p = per(), my = tab;
    $('#piRange', box).textContent = tab === 'market' ? '시세는 조회한 날의 기록 · 반응은 최근 30일' : range(p);
    $('#piPer', box).textContent = perLabel(); $('.pi-perb', box).hidden = tab === 'market';
    $$('[data-tab]', box).forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab));
    let secs, after;
    try {
      if (tab === 'overview') { const L = await loopView(D, p); secs = [overview(D, p)[0], L[0], ...insight(D, p)]; }
      else if (tab === 'customers') {
        const [L, Sa, U] = [await loopView(D, p), await salesView(D, p), customers(D, p)];
        // 겹치던 화면은 합쳤다: 유입 경로(비중)·채널별 성과 → '경로별 순환' 한 표. 나머지 기능은 모두 남긴다(사용자: 다 필요한 기능)
        secs = [U[0], L[1], Sa[0], Sa[1], L[2], L[3], U[2], U[4], U[5]]; after = r => customersAfter(r, p);
      }
      else if (tab === 'cars') {
        // 인기 매물(예전 종합)과 반복 조회(예전 고객)는 한 화면에
        const Sa = await salesView(D, p), ov = overview(D, p), U = customers(D, p), [cur, ...rest] = cars(D, p);
        const pop = S('인기 · 다시 본 매물', html`${box2('인기 매물', ov[2].body)}${box2('다른 날 다시 본 차량', U[3].body)}`, { bare: true });
        secs = [cur, pop, ...rest, Sa[2], ...demandView(D, p)]; after = r => carsAfter(r, D);
      }
      else if (tab === 'market') { const m = await (await import('./stats.js')).market(alive); if (!m) return; secs = m.secs.map(([t, body]) => S(t, body)); after = m.after; }
    } catch (e) { console.error(e); secs = [S('오류', note('off', `계산하지 못했습니다: ${e.message || e}`))]; }
    if (my !== tab || !alive()) return;
    pager?.destroy();
    set($('.fps__tr', vp), html`${secs.map(x => html`<section class="pi-s ${tab === 'market' ? 'pi-market' : ''}" data-t="${x.t}"><div class="fps__sc">
      <header class="pi-s__h"><h2>${x.t}</h2>${x.more || ''}</header>${x.sub ? html`<p class="pi-sub">${x.sub}</p>` : ''}
      ${x.bare ? x.body : html`<div class="pi-card pi-card--grow">${x.body}</div>`}</div></section>`)}`);
    pager = fps(vp);
    after?.(vp);
  }
  const goTab = k => { tab = ALIAS[k] || k; history.replaceState(null, '', `#/data/${tab}`); return draw(); };
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) return t.dataset.tab !== tab && goTab(t.dataset.tab);
    // 본문의 '자세히·전체·근거'가 분석 메뉴 안이면 주소만 바꾼다(공통 화면을 다시 불러오지 않음)
    const a = e.target.closest('a[href^="#/data/"]');
    if (a) { e.preventDefault(); return goTab(a.getAttribute('href').split('/')[2]); }
    if (e.target.closest('[data-per-open]')) return pickPeriod();
    if (e.target.closest('[data-shl]')) return import('./sharelink.js').then(m => m.shareLink());
    if (e.target.closest('[data-set]')) settings(D, async reload => { if (reload) D = { ...await load(me), fin: D.fin, mem: D.mem }; draw(); });
  });
  // 기간: 오늘·7일·30일·전체는 누르면 바로, 상세 기간은 날짜 두 개
  function pickPeriod() {
    const today = C.kday(Date.now()), min = C.kday(D.first);
    const d = sheet(html`<h2>기간</h2><div class="pi-pers">${C.PERIODS.filter(x => x[0] !== 'custom').map(([k, l]) => html`<button type="button" data-p="${k}" aria-pressed="${k === st.per}">${l}</button>`)}</div>
      <h3 class="pi-h3">상세 기간 설정</h3><div class="pi-dates"><label class="f"><span>시작일</span><input type="date" name="from" value="${st.custom?.from || C.kday(Date.now() - 29 * C.DAY)}" min="${min}" max="${today}"></label><label class="f"><span>종료일</span><input type="date" name="to" value="${st.custom?.to || today}" min="${min}" max="${today}"></label></div>
      <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" data-ok>상세 기간 적용</button></div>`);
    d.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; st.per = b.dataset.p; sessionStorage.setItem('pi-per', st.per); d.close(); draw(); });
    $('[data-ok]', d).onclick = () => {
      const a = $('[name=from]', d).value, b = $('[name=to]', d).value;
      if (!a || !b || a > b) return toast('시작일이 종료일보다 늦습니다', 'bad');
      st.custom = { from: a, to: b }; st.per = 'custom'; d.close(); draw();
    };
  }
  await draw();
  return () => pager?.destroy();
}
