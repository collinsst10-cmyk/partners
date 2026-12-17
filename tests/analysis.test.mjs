// 업무앱 데이터 분석(PARTNERS INSIGHT) 집계 규칙(에뮬레이터 불필요): node tests/analysis.test.mjs
const C = await import('../biz/js/analysis-calc.js');
let fail = 0; const t = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n}`); if (!c) fail++; };
const now = Date.parse('2026-12-15T12:00:00+09:00'), H = 3600e3, D = 864e5;
const e = (t, sid, ago, x = {}) => ({ t, sid, vid: 'v' + sid, at: now - ago, dev: 'm', ...x });
const car = (id, x = {}) => ({ id, model: 'Model Y', trim: 'Long Range', year: 2023, price: 4500, status: 'available', createdAt: now - 70 * D, ...x });
const ev = [e('visit', 1, H, { src: { source: 'kakao' } }), e('view', 1, H, { v: 'a' }), e('cta', 1, H, { page: 'car:consult', v: 'a' }),
  e('visit', 2, 2 * H, { src: { ref: 'm.youtube.com' } }), e('view', 2, 2 * H, { v: 'a' }), e('view', 2, 3 * D, { v: 'a' }),
  e('visit', 3, 40 * D), e('wish', 2, H, { v: 'a' }), e('wish', 2, H / 2, { v: 'a' }),
  e('sec', 1, H, { page: 'car:price', v: 'a' }), e('sec', 1, H, { page: 'dw.10.0.0.30.0.0.0.0.0', v: 'a', n: 4 })];
const leads = [{ id: 'l1', type: 'buy', origin: 'web', sid: 1, status: 'contract', vehicleId: 'a', createdAt: now - H, src: { source: 'kakao' } },
  { id: 'l2', type: 'visit', origin: 'web', status: 'new', vehicleId: 'a', createdAt: now - 2 * H },
  { id: 'l3', type: 'buy', detail: { kind: '구매 의사' }, origin: 'web', status: 'done', createdAt: now - 3 * H },
  { id: 'x', type: 'sell', origin: 'web', createdAt: now - H }, { id: 'y', type: 'buy', isTest: true, createdAt: now - H }];
leads[0].sid = 's1'; ev.forEach(x => { x.sid = 's' + x.sid; });
const Dd = { now, ev, leads, vs: [car('a'), car('b', { model: 'Model 3', status: 'sold', statusAt: now - D })], fin: null };

let p = C.period('7', now, now - 60 * D);
t('7일: 한국 시간 6일 전 0시부터', C.kday(p.start) === '2026-12-09' && p.days === 7 && p.prev.end === p.end - 7 * D);
p = C.period('1', now, now - 60 * D); t('오늘: 비교는 어제 같은 시각까지', p.days === 1 && p.prev.end === now - D);
t('전체: 비교 없음', C.period('all', now, now - 60 * D).prev === null);
t('수집 시작 전 비교 기간은 비교 없음', C.period('30', now, now - 5 * D).prev === null);
t('사용자 기간', C.period('custom', now, 0, { from: '2026-12-01', to: '2026-12-03' }).days === 3);

p = C.period('7', now, now - 60 * D);
const K = Object.fromEntries(C.overview(Dd, p).map(k => [k.k, k.n]));
t('KPI: 방문자 기기 2, 조회 3', K.visitors === 2 && K.views === 3);
t('KPI: 관심 같은 기기·차량 중복 1회', K.wishes === 1);
t('KPI: 상담은 실제 저장 구매 접수(매입·테스트 제외)', K.consults === 2 && K.visits === 1);
t('KPI: 계약·판매는 차량 상태 기준', K.deals === 1);
const F = C.funnel(Dd, p);
t('퍼널: 방문 2·상세 2·버튼 1·신청 3', F.map(x => x.n).join() === '2,2,1,3,2,1');
t('퍼널: 앞 단계보다 많으면 비율 없음', F[3].rate === null && F[2].rate === 50);
t('채널: 카카오·유튜브·직접 분류', C.channel({ source: 'kakao' }) === '카카오톡' && C.channel({ ref: 'youtu.be' }) === '유튜브' && C.channel({}) === '직접·미확인' && C.channel({ source: 'naver', medium: 'cpc' }) === '광고');
const cs = C.carStats(Dd, p).find(r => r.id === 'a');
t('차량: 재조회는 다른 날 다시 본 기기', cs.reviews === 1 && cs.viewers === 2);
t('차량: 상담·예약 접수 수', cs.consult === 1 && cs.visit === 1);
t('차량: 조회자 20명 미만이면 전환율 없음', cs.rate === null);
const S = C.sectionStats(Dd, p);
t('섹션: 체류 초·이탈', S.rows.find(r => r.k === 'price').avg === 30 && S.rows.find(r => r.k === 'price').exit === 1 && S.rows.find(r => r.k === 'price').enter === 1);
t('섹션: 표본 부족이면 이탈률 없음', S.rows[0].exitRate === null);
const U = C.customers(Dd, p);
t('고객: 신규·재방문 구분', U.back === 0 && U.fresh === 2);
t('고객: 상담으로 이어진 세션', U.linked === 1);
const Sa = C.sales(Dd, p);
t('매출: 판매 금액은 대표 데이터가 없으면 null', Sa.amount === null && Sa.sold === 1);
t('매출: 바로 구매 신청 구분', Sa.kinds.find(k => k.k === 'direct').saved === 1);
t('매출: 채널별 신청·계약', Sa.channels.find(r => r.c === '카카오톡').won === 1);
const fin = C.sales({ ...Dd, fin: [{ id: 'b', salePrice: 4200, purchaseDate: '2026-11-01', saleDate: '2026-12-14' }] }, p);
t('매출: 판매 금액·소요일(대표)', fin.amount === 4200 && fin.avgDays === 43);
const I = C.insights(Dd, p);
t('인사이트: 표본 부족 항목은 판단 보류', I.find(x => x.k === 'drop').body === null && I.find(x => x.k === 'drop').data.need);
t('인사이트: 원인 단정 문구 없음', !I.some(x => /때문|덕분/.test(x.body || '')));
t('인사이트: 상담 우선순위는 진행 중 접수만', I.find(x => x.k === 'lead').data.leads.every(o => !['done', 'contract', 'lost'].includes(o.l.status)));
const pe = C.priceEffect({ ...Dd, now }, car('a'), [{ from: 4600, to: 4500, at: now - 5 * D }]);
t('가격 변경 전후 같은 일수 비교', pe.span === 5 && pe.after.views === 3);
t('가격 변경 직후는 대기', C.priceEffect(Dd, car('a'), [{ from: 1, to: 2, at: now - D }]).wait === true);

// 고객 순환(v4.36)
{
  const mem = [{ id: 'm1', status: 'member', phone: '01011112222', createdAt: now - D, src: { source: 'kakao', medium: 'share' } },
    { id: 'o1', status: 'verified', phone: '01033334444', verifiedAt: now - 30 * D, createdAt: now - 40 * D, refCode: 'ABC123', notify: true, cars: [{ id: 'b', price: 5000 }, { id: 'c', price: 4000 }] },
    { id: 'o2', status: 'verified', phone: '01055556666', verifiedAt: now - 2 * D, createdAt: now - 2 * D, refCode: 'XYZ789', cars: [{ id: 'd' }] },
    { id: 'dev', status: 'verified', loginId: 'dev1', memberNo: 'DEV-1', createdAt: now - D, verifiedAt: now - D }];
  const L2 = [...leads,
    { id: 'r1', type: 'buy', origin: 'web', status: 'contract', phone: '010-3333-4444', createdAt: now - 3 * D },
    { id: 's1', type: 'sell', origin: 'web', status: 'done', phone: '01055556666', createdAt: now - D },
    { id: 'f1', type: 'buy', origin: 'web', status: 'done', phone: '01077778888', vehicleId: 'b', referPaid: now, createdAt: now - 2 * D, src: { source: 'referral', medium: 'member', content: 'ABC123' } },
    { id: 'f2', type: 'visit', origin: 'web', status: 'new', phone: '01077778888', createdAt: now - D, src: { source: 'referral', medium: 'member', content: 'ABC123' } },
    { id: 'f3', type: 'buy', origin: 'web', status: 'new', phone: '01033334444', createdAt: now - D, src: { source: 'referral', medium: 'member', content: 'ABC123' } }];
  const DL = { ...Dd, leads: L2, mem, fin: [{ id: 'd', salePrice: 3000 }, { id: 'b', salePrice: 5000 }] };
  const O = C.loop(DL, p), n = k => O.steps.find(s => s.label === k).n;
  t('순환: 직원 ID 계정 제외, 기간 안 가입·인증', n('회원 가입') === 2 && n('오너 회원') === 1);
  t('순환: 오너 번호의 인증 뒤 새 문의 = 재구매, 매입 = 재매입', O.rebuy.asks === 2 && O.rebuy.won === 1 && O.resell.asks === 1 && O.resell.won === 1);
  t('순환: 소개는 같은 번호 1명, 소개한 본인 제외, 보상 지급', O.refer.asks === 1 && O.refer.paid === 1 && O.refer.members === 1);
  t('순환: 오너·알림·2대 이상', O.owners === 2 && O.notify === 1 && O.multi === 1);
  const ch = C.loopChannels(DL, p);
  t('경로별: 회원 가입 경로가 카카오톡에 잡힘', ch.find(r => r.c === '카카오톡').joins === 1 && ch.find(r => r.c === '지인 추천').leads >= 2);
  const V = C.memberValue(DL);
  t('생애가치: 회원 차량 가격, 없으면 판매 금액 기록', V.total === 12000 && V.avg === 6000 && V.repeatSum === 9000 && V.referSum === 5000);
}
console.log(fail ? `${fail}건 실패` : '모두 통과'); process.exit(fail ? 1 : 0);
