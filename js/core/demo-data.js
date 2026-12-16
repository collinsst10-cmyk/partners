// 예시 미리보기의 자료. 모두 지어낸 값이며 실제 차량, 고객, 시세와 관계가 없다. 날짜는 여는 날을 기준으로 만든다.
import { newVehicle } from './model.js';
import { SHOTS } from './shots.js';

const DAY = 864e5, ago = d => ({ $ms: Math.round(Date.now() - d * DAY) });
const p2 = n => String(n).padStart(2, '0'), iso = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const day = d => iso(Date.now() - d * DAY), by = '예시 관리자';
export const SHOT_OF = m => m ? [SHOTS[m.shot]?.label || m.category, m.note].filter(Boolean).join(', ') : '전면 45도';

const YEAR = String(new Date().getFullYear()).slice(2);
// [모델, 등급, 연식, 월, km, 가격, 배터리, HW, 주행 보조, 외장, 내장, 구동, 상태, 등록 며칠 전, 목적, 추천 문구]
const CARS = [
  ['Model 3', 'Long Range AWD', 2024, 5, 18400, 4390, 97, 'HW4', 'basic', 'silver', 'black', 'AWD', 'available', 6, ['first', 'long'], '주행거리가 짧고 배터리 상태가 좋아, 처음 테슬라를 타는 분께 먼저 보여드리는 차입니다.\n장거리 출퇴근에도 여유가 있습니다.'],
  ['Model Y', 'Long Range AWD', 2023, 3, 41200, 4680, 94, 'HW3', 'eap', 'white', 'white', 'AWD', 'available', 12, ['family', 'long'], '아이와 짐이 많은 가족에게 권하는 차입니다.'],
  ['Model S', 'Plaid', 2023, 8, 27900, 8950, 95, 'HW4', 'fsd', 'red', 'cream', 'AWD', 'available', 20, ['drive', 'premium'], '가속 성능과 실내 여유를 함께 원하는 분께 알맞습니다.'],
  ['Model X', 'AWD', 2023, 11, 33600, 9480, 94, 'HW4', 'basic', 'black', 'white', 'AWD', 'contract', 34, ['family', 'premium'], ''],
  ['Model Y', 'RWD', 2024, 1, 22800, 3890, 96, 'HW3', 'basic', 'blue', 'black', 'RWD', 'available', 3, ['first', 'commute', 'family'], '부담 없는 가격의 패밀리 SUV를 찾는 분께 권합니다.'],
  ['Model 3', 'Performance', 2022, 9, 48700, 3980, 92, 'HW3', 'eap', 'red', 'white', 'AWD', 'available', 45, ['drive'], ''],
  ['Model 3', 'Standard Range Plus', 2021, 6, 72300, 2690, 89, 'HW3', 'basic', 'white', 'black', 'RWD', 'available', 71, ['commute', 'first'], '예산을 아끼면서 매일 출퇴근에 쓰기 좋은 차입니다.'],
  ['Model S', 'Long Range', 2021, 12, 64500, 6390, null, 'unknown', 'unknown', 'black', 'black', 'AWD', 'preparing', 2, [], ''],
  ['Model Y', 'Performance', 2022, 4, 58100, 4250, 91, 'HW3', 'fsd', 'black', 'black', 'AWD', 'sold', 28, ['drive'], ''],
  ['Model 3', 'Long Range AWD', 2022, 7, 39000, 3850, 93, 'HW3', 'basic', 'blue', 'black', 'AWD', 'sold', 60, ['long'], ''],
  ['Model Y', 'Long Range AWD', 2022, 10, 46800, 4320, 93, 'HW3', 'basic', 'white', 'black', 'AWD', 'sold', 95, ['family'], ''],
  ['Model 3', 'RWD', 2023, 2, 30100, 3390, 95, 'HW3', 'basic', 'silver', 'black', 'RWD', 'sold', 130, ['commute'], ''],
];
const COLOR = { silver: '실버', white: '화이트', red: '레드', black: '블랙', blue: '블루' }, INT = { black: '블랙', white: '화이트', cream: '크림' };
const PICS = ['f45', 'front', 'left', 'rear', 'dash', 'seatf', 'seatr', 'display', 'roof', 'trunk', 'frunk', 'wheel', 'charge', 'scratch'];
export const id = n => `demo0car${p2(n)}`;
const mid = (n, i) => `m${p2(n)}x${i}`, ok = note => ({ v: 'none', note }), name = n => `${CARS[n][0]} ${CARS[n][1]}`, stock = n => `P${YEAR}-${String(CARS.length - n).padStart(4, '0')}`;

function cars(D) {
  CARS.forEach(([model, trim, year, month, km, price, soh, hw, ap, color, inner, drive, status, days, purposes, note], n) => {
    const v = newVehicle(), vid = id(n), done = status !== 'preparing', plate = `00가000${n % 10}`;
    Object.assign(v, { stockNo: stock(n), stage: done ? 'complete' : 'draft', model, trim, year, firstReg: `${year}-${p2(month)}-15`, km, drive: drive === 'AWD' ? '사륜(AWD)' : '후륜(RWD)', price,
      extColor: COLOR[color], extColorCode: color, intColor: INT[inner], intColorCode: inner, status, published: done, arrival: days < 14, purposes, dealerNote: note,
      intro: `${year}년 ${month}월에 등록한 ${model} ${trim}입니다.\n이 문구는 예시이며 실제 차량을 설명하지 않습니다.`, publicNotes: done ? '방문하시면 배터리 화면과 하부 상태를 함께 확인해 드립니다.' : '',
      fees: done ? [{ name: '이전 등록 대행료', amount: 30 }, { name: '매도비', amount: 44 }] : [], cover: { mid: mid(n, 0), actual: true }, photoCount: PICS.length, photosChecked: true, rev: 1,
      createdAt: ago(days), updatedAt: ago(Math.min(days, 2)), statusAt: ago(status === 'sold' ? days - 28 : days) });
    if (done) Object.assign(v.condition, { accident: n === 6 ? { v: 'yes', note: '앞 범퍼 단순 교환 1회' } : ok('보험 이력 확인'), frame: ok('진단 업체 확인'), flood: ok(''), total: ok(''), insurance: n === 1 ? { v: 'yes', note: '내 차 피해 1회, 82만원' } : ok(''),
      maintenance: '와이퍼, 에어컨 필터 교환\n타이어 4본 중 2본 교환', exterior: '전체 광택과 생활 흠집 정리를 마쳤습니다.', interior: '운전석 시트에 가벼운 주름이 있고 냄새는 없습니다.', options: '글래스 루프\n열선 시트\n통풍 시트\n프리미엄 오디오', flaws: '앞 범퍼 하단에 손가락 길이의 흠집이 있습니다.' });
    Object.assign(v.ev, { soh, range: soh && n % 3 !== 2 ? [438, 412, 365, 451, 398, 520, 489][n % 7] : null, sohDate: soh ? day(days) : '', sohMethod: soh ? '진단기 측정(예시)' : '', warranty: done ? `${year + 8}년 ${month}월까지(예시)` : '', charging: done ? '완속 충전 위주로 사용' : '' });
    Object.assign(v.tesla, { hw, ap, applied: ['eap', 'fsd'].includes(ap) ? 'yes' : 'unknown', transfer: ['eap', 'fsd'].includes(ap) ? 'yes' : 'unknown' });
    if (done) Object.assign(v.legal, { plate: status === 'sold' ? '' : plate, lien: 'none', presentationNo: `예시-${1000 + n}`, inspectionNo: `예시-${2000 + n}`, saleType: 'direct', owners: 1 + (n % 2), region: '예시시' });
    // 옵션 수 예시: 많은 차(전체 옵션 보기), 적은 차(더보기 없음)
    if (n === 0) v.condition.options += '\nAMD 라이젠\n히트펌프\n전동 트렁크\n열선 스티어링\n2열 열선 시트\n앰비언트 라이트\n이중접합 유리\n2열 디스플레이';
    if (n === 3) v.condition.options = '글래스 루프\n팔콘윙 도어';
    if (n === 5) Object.assign(v, { priceWas: 4120, priceDropAt: ago(8), showDrop: true, priceWhy: '타이어 4개를 새로 교체했고, 정비 기록이 모두 있어요(예시)' });
    if (n === 0) Object.assign(v, { videoUrl: 'https://youtu.be/demo0000001', videoTitle: '예시 영상: 이 차를 함께 살펴봅니다', videoKind: 'car', videoMore: '실내 영상 | https://youtu.be/demo0000002\n주행 영상 | https://youtu.be/demo0000003\n충전 영상 | https://youtu.be/demo0000004' });
    D[`vehicles/${vid}`] = v; D[`vehicles/${vid}/private/data`] = { plate, memo: '예시 메모입니다. 고객에게 보이지 않습니다.' };
    PICS.forEach((shot, i) => { D[`vehicles/${vid}/vehicleMedia/${mid(n, i)}`] = { order: i, category: SHOTS[shot].cat, shot, note: shot === 'scratch' ? '앞 범퍼 하단 생활 흠집' : '', hash: '', orig: '', actual: true, checked: true, w: 1080, h: 810 }; });
    if (done) D[`vehicleStatusHistory/demo0hist${p2(n)}`] = { vehicleId: vid, stockNo: stock(n), from: 'preparing', to: status === 'sold' ? 'available' : status, at: ago(days), by: 'demo' };
    if (status === 'sold') D[`vehicleStatusHistory/demo0sold${p2(n)}`] = { vehicleId: vid, stockNo: stock(n), from: 'available', to: 'sold', at: ago(days - 28), by: 'demo' };
    if (n === 7) return;
    D[`vehicleFinance/${vid}`] = { name: name(n), purchasePrice: Math.round(price * .089) * 10, purchaseDate: day(days + 6), purchaseFrom: ['개인 고객', '경매', '매매상사'][n % 3], createdAt: ago(days), updatedAt: ago(1),
      ...(status === 'sold' ? { salePrice: price - 20, contractDate: day(days - 26), saleDate: day(days - 28) } : {}), ...(n === 8 ? { customerId: 'demo0cust07', buyerLeadId: 'demo0lead0000000009' } : {}) };
    [['상품화(외관)', 35], ['정비·소모품', 22], ['탁송', 15]].forEach(([category, amount], i) => { D[`expenses/demo0exp${p2(n)}${i}`] = { vehicleId: vid, category, amount: amount + n, date: day(days + 2 - i), note: '', createdAt: ago(days) }; });
  });
  D['appSettings/counter'] = { ['y' + YEAR]: CARS.length };
  [0, 1, 4].forEach((n, i) => { D[`featuredVehicles/${id(n)}`] = { order: i, title: ['짧은 주행거리의 첫 테슬라', '가족을 위한 한 대', '이번 주 신규 입고'][i], copy: '', visible: true, active: true }; });
  D[`vehicles/${id(5)}/priceHistory/r2`] = { from: 4120, to: 3980, at: ago(8) };
  const it = (s, note = '') => ({ s, note });
  [0, 1, 4].forEach(n => {
    D[`vehicles/${id(n)}/report/main`] = { published: true, checkedAt: day(CARS[n][13]), checker: '예시 딜러', items: { battery: it('ok', `건강도 ${CARS[n][6]}%`), history: it(n === 1 ? 'note' : 'ok', n === 1 ? '보험 이력 1회' : '보험 이력 없음'), frame: it('ok'), flood: it('ok'), exterior: it('note', '앞 범퍼 하단 흠집'), interior: it('ok', '생활감 적음'), tire: it('check', '앞 타이어는 곧 교환 시기입니다'), maintenance: it('ok'), warranty: it('ok', '배터리 보증 남음'), software: it('unknown') },
      marks: [{ view: 'front', x: 34, y: 78, kind: 'scratch', note: '앞 범퍼 하단', mid: mid(n, 13) }, { view: 'left', x: 24, y: 76, kind: 'wheel', note: '앞바퀴 휠 테두리', mid: '' }], flaws: [{ title: '앞 범퍼 하단 생활 흠집', note: '가까이에서 보면 보이는 정도이며 교환할 부위는 아닙니다.', mids: [mid(n, 13)] }],
      pros: '주행거리가 짧고 실내가 깨끗합니다.\n배터리 상태를 수치로 확인했습니다.', cons: '앞 타이어는 머지않아 교환이 필요합니다.', battery: { method: '진단기 측정', cond: '완속 충전 후, 외기 15도', doc: '배터리 진단 결과(예시)', note: '' }, updatedAt: ago(2) };
    D[`vehicles/${id(n)}/documents/demo0doc0${n}`] = { title: '배터리 진단 결과(예시)', kind: '배터리 진단 자료', date: day(5), pub: true, pdf: false, path: `vehicles/${id(n)}/doc_demo${n}.jpg`, createdAt: ago(4) };
  });
  // 증빙자료 여러 건 예시(과거이력 아래 목록·더보기 확인용)
  D[`vehicles/${id(0)}/documents/demo0doc10`] = { title: '성능·상태점검기록부(예시)', kind: '성능·상태점검기록부', date: day(6), pub: true, pdf: false, path: `vehicles/${id(0)}/doc_demo10.jpg`, createdAt: ago(6) };
  D[`vehicles/${id(0)}/documents/demo0doc11`] = { title: '보험이력 조회서(예시)', kind: '보험이력', date: day(6), pub: true, pdf: false, path: `vehicles/${id(0)}/doc_demo11.jpg`, createdAt: ago(6) };
  D[`vehicles/${id(0)}/documents/demo0doc12`] = { title: '정비 내역서(예시)', kind: '정비·수리 내역', date: day(7), pub: true, pdf: false, path: `vehicles/${id(0)}/doc_demo12.jpg`, createdAt: ago(7) };
  // 시세 비교 예시(시장분석 자동 저장과 같은 모양). 값은 예시
  D[`vehicles/${id(0)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 6, lo: 4180, hi: 4720, med: 4450, avg: 4440, asOf: day(1), sources: '예시 자료 6대', cond: 'Model 3 Long Range AWD, 2023~2025년, 0~3.8만km', scope: 'trim', model: 'Model 3', trim: 'Long Range AWD', years: [2023, 2025], kms: [0, 38400], kmMed: 29500, yearMed: 2024,
    comps: [{ price: 4450, year: 2024, month: 3, km: 21000, trim: 'Long Range AWD' }, { price: 4180, year: 2023, month: 11, km: 26500, trim: 'Long Range AWD' }, { price: 4620, year: 2024, month: 8, km: 12800, trim: 'Long Range AWD' }], updatedAt: ago(1) };
  // SMART(최저가보다 낮음)·PREMIUM(최고가보다 높음) 예시
  D[`vehicles/${id(1)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 5, lo: 4720, hi: 5290, med: 4970, avg: 4990, asOf: day(1), sources: '예시 자료 5대', cond: 'Model Y Long Range AWD, 2022~2024년, 2.5~6만km', scope: 'trim', model: 'Model Y', trim: 'Long Range AWD', years: [2022, 2024], kms: [25000, 60000], kmMed: 43000, yearMed: 2023, comps: [], updatedAt: ago(1) };
  D[`vehicles/${id(4)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 3, lo: 3450, hi: 3780, med: 3600, avg: 3610, asOf: day(1), sources: '예시 자료 3대', cond: 'Model Y RWD, 2023~2025년, 1~5만km', scope: 'trim', model: 'Model Y', trim: 'RWD', years: [2023, 2025], kms: [10000, 50000], kmMed: 36000, yearMed: 2023, comps: [], updatedAt: ago(1) };
  D[`vehicles/${id(5)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 4, lo: 3690, hi: 4090, med: 3850, avg: 3870, asOf: day(2), sources: '예시 자료 4대', cond: 'Model 3 Performance, 2021~2023년, 2.9~6.9만km', scope: 'trim', model: 'Model 3', trim: 'Performance', years: [2021, 2023], kms: [28700, 68700], kmMed: 52000, yearMed: 2022,
    comps: [{ price: 3850, year: 2022, month: 6, km: 51000, trim: 'Performance' }, { price: 3690, year: 2021, month: 12, km: 60200, trim: 'Performance' }], updatedAt: ago(2) };
}

function site(D) {
  D['dealerProfiles/main'] = { name: '예시 딜러', title: '대표', specialty: '테슬라 중고차', intro: '이곳에 대표 소개가 나옵니다.\n직접 확인한 차만 소개한다는 내용을 적을 수 있습니다.', phone: '010-0000-0000', kakao: 'https://pf.kakao.com/_demo', address: '예시시 예시구 예시로 1', hours: '평일 10:00~19:00, 토요일 예약', youtube: 'https://www.youtube.com/@demo', instagram: '', otherSns: '', company: '예시매매상사', companyAddress: '예시시 예시구 예시로 1', companyPhone: '000-000-0000', employeeNo: '예시-0000', bizInfo: '사업자등록번호 000-00-00000', adInfo: '', photoPath: 'site/dealer_demo.jpg' };
  D['homepageSettings/main'] = { formsOpen: true, analytics: true, menus: { reviews: true }, trust: Object.fromEntries(['warranty', 'refund', 'delivery'].map(k => [k, { on: true, text: '예시 문구입니다. 관리자 상담 설정에서 실제 조건으로 바꿔 주세요.' }]).concat([['steps', { on: true, text: '상담\n실차 확인\n계약\n이전 등록\n인도' }]])) };
  D['homepageSettings/booking'] = { on: true, days: [1, 2, 3, 4, 5, 6], from: '10:00', to: '19:00', step: 60, lead: 1, horizon: 21, closed: [], testDrive: true };
  D['homepageSettings/cost'] = { reg: 10, fee: 44, taxRate: 7 };
  const C = (n, type, x) => { D[`contents/demo0con${p2(n)}`] = { type, published: true, order: n, createdAt: ago(20), updatedAt: ago(5), ...x }; };
  C(1, 'youtube', { title: '예시 영상: Model 3 롱레인지 둘러보기', url: 'https://youtu.be/demo0000001', body: '이 차의 장점과 아쉬운 점', vehicleId: id(0), vehicleModel: 'Model 3' });
  C(2, 'youtube', { title: '예시 영상: Model Y, 가족용으로 어떨까', url: 'https://youtu.be/demo0000002', body: '', vehicleId: id(1), vehicleModel: 'Model Y' });
  C(3, 'youtube', { title: '예시 영상: 판매된 차의 이야기', url: 'https://youtu.be/demo0000003', body: '', vehicleId: id(8), vehicleModel: 'Model Y' });
  C(4, 'review', { title: '예시 후기: 설명 들은 그대로였습니다', author: '예시**', vehicleName: 'Model Y Performance', date: day(40).slice(0, 7), body: '고객 후기가 등록되면 이렇게 보입니다. 이 글은 실제 후기가 아닙니다.', permit: true });
  C(5, 'review', { title: '예시 후기: 단점까지 먼저 알려주셨어요', author: '예시**', vehicleName: 'Model 3 RWD', date: day(90).slice(0, 7), body: '이 글은 실제 후기가 아닌 예시입니다.', permit: true });
  C(6, 'case', { title: '예시 사례: 첫 전기차로 Model 3를 고른 과정', vehicleName: 'Model 3 Long Range AWD', date: day(60).slice(0, 7), body: '예산과 주행거리를 먼저 정리하고 두 대를 비교했습니다. 이 글은 예시입니다.', permit: true });
  C(7, 'guide', { category: '배터리', title: '예시 글: 배터리 건강도는 어떻게 보나요', body: '가이드 글이 이곳에 나옵니다.', basis: '예시' });
  C(8, 'guide', { category: '중고차 구매 가이드', title: '예시 글: 방문 전에 확인할 것', body: '가이드 글이 이곳에 나옵니다.', basis: '예시' });
  C(9, 'story', { category: '판매 철학', title: '예시: 확인한 것만 말합니다', body: '확인하지 못한 것은 미확인으로 표시합니다.\n이 글은 예시입니다.' });
  C(10, 'story', { category: '업체 소개', title: '예시: 우리 매장은', body: '업체 소개 글이 이곳에 나옵니다.' });
  C(11, 'faq', { category: '구매 절차', title: '예시 질문: 방문하지 않고 살 수 있나요?', body: '답변이 이곳에 나옵니다.', basis: '예시' });
  C(12, 'faq', { category: '배터리', title: '예시 질문: 배터리 보증은 이어지나요?', body: '답변이 이곳에 나옵니다.', basis: '예시' });
}

const SRC = [{ source: 'youtube', medium: 'video', campaign: 'demo', content: 'demo0000001' }, { ref: 'search.example' }, {}, { source: 'kakao' }];
function people(D) {
  const tel = n => `0100000${String(n).padStart(4, '0')}`, vd = day(-1);
  const L = (n, type, status, who, d, x = {}) => { D[`leads/demo0lead${String(n).padStart(10, '0')}`] = { type, origin: 'web', status, name: who, phone: tel(n), message: '', detail: {}, consent: true, consentVer: '2026-12-01', src: SRC[n % 4], sid: `demosid${n}`, createdAt: ago(d), ...x }; };
  const car = n => ({ vehicleId: id(n), vehicleName: `${name(n)} (${stock(n)})` });
  L(1, 'buy', 'new', '예시고객가', .1, { ...car(0), message: '[질문] 아이 둘 태우고 장거리 괜찮을까요', detail: { summary: 'ASK 질문: 배터리 상태는 괜찮나요? → 배터리 건강도 93%예요. / 예상 구매비용은 얼마인가요? → 총 예상 구매비용은 약 4,771만원이에요. / 아이 둘 태우고 장거리 괜찮을까요' }, aiNote: { need: '가족 장거리 주행 가능 여부', first: ['완충 주행가능거리 안내', '총비용 4,771만원 기준 할부 조건 확인'], at: Date.now() } });
  L(2, 'buy', 'talk', '예시고객나', 2, { ...car(1), detail: { topic: '할부 조건을 알아보고 싶어요.' }, nextAt: day(0), log: [{ at: Date.now() - DAY, by, text: '통화함. 할부 조건 안내 예정' }] });
  L(3, 'visit', 'confirm', '예시고객다', 3, { ...car(0), detail: { kind: '실차 확인', visitDate: day(0), visitTime: '14:00', slotDate: day(0), slotTime: '14:00' } });
  L(4, 'visit', 'new', '예시고객라', .4, { ...car(4), detail: { kind: '시승 요청', visitDate: vd, visitTime: '11:00' } });
  L(5, 'sell', 'new', '예시고객마', .6, { detail: { model: 'Model 3', trim: 'Long Range AWD', year: '2021', km: '58000', price: '3000', accident: '무사고' }, message: '판매 견적을 받고 싶어요.' });
  L(6, 'sell', 'inspect', '예시고객바', 5, { detail: { model: 'Model Y', trim: 'Long Range AWD', year: '2022', km: '47000', price: '4000' } });
  L(7, 'want', 'talk', '예시고객사', 6, { detail: { model: 'Model Y', budget: '5,000만원 이하', purpose: '가족용' } });
  L(8, 'want', 'new', '예시고객아', 1, { detail: { model: 'Model 3', budget: '4,000만원 이하', color: '화이트', timing: '1개월 이내' } });
  L(9, 'buy', 'done', '예시고객자', 12, { ...car(8), detail: { topic: '실제 차량을 보고 싶어요.' } });
  // 바로구매(구매 신청) + 회원 지인 소개 링크로 들어온 문의
  L(10, 'buy', 'new', '예시고객차', .2, { ...car(1), detail: { kind: '구매 의사', topic: '구매 희망' }, src: { source: 'referral', medium: 'member', content: 'DEMOREF1' } });
  D['members/demo0member01'] = { name: '예시회원가', phone: tel(20), status: 'verified', memberNo: 'OC-0001', refCode: 'DEMOREF1', cars: [], verifiedAt: ago(40) };
  D[`bookingSlots/${day(0)}`] = { taken: ['14:00'] }; D[`bookingOwners/${day(0)}`] = { '14:00': 'demo0lead0000000003' };
  D[`bookingSlots/${vd}`] = { taken: ['10:00', '15:00'] };
  const C = (n, who, stage, x) => { D[`customers/demo0cust${p2(n)}`] = { name: who, phone: tel(n === 7 ? 9 : n), stage, stageAt: Date.now() - n * 3 * DAY, source: ['유튜브', '카카오톡', '홈페이지', '소개'][n % 4], vehicleIds: [], leadIds: [], owner: '예시 딜러', nextAt: '', memo: '', createdAt: ago(n * 3 + 5), updatedAt: ago(n), log: [{ at: Date.now() - n * 3 * DAY, by, text: '상담을 시작했습니다(예시)', kind: 'talk', method: '전화' }], ...x }; };
  C(1, '예시고객가', 'new', { model: 'Model 3', budget: 4500, purpose: '첫 테슬라', vehicleIds: [id(0)], leadIds: ['demo0lead0000000001'], timing: '1개월 이내' });
  C(2, '예시고객나', 'talk', { model: 'Model Y', budget: 5000, purpose: '가족용', vehicleIds: [id(1)], leadIds: ['demo0lead0000000002'], nextAt: day(0) });
  C(3, '예시고객다', 'visit', { model: 'Model 3', budget: 4400, purpose: '출퇴근', vehicleIds: [id(0)], leadIds: ['demo0lead0000000003'] });
  C(4, '예시고객라', 'recommend', { model: 'Model Y', budget: 4000, purpose: '첫 테슬라', vehicleIds: [id(4)], leadIds: ['demo0lead0000000004'] });
  C(5, '예시고객차', 'deal', { phone: tel(10), model: 'Model X', budget: 9500, purpose: '가족용', vehicleIds: [id(3)] });
  C(6, '예시고객카', 'review', { phone: tel(11), model: 'Model S', budget: 9000, purpose: '퍼포먼스', vehicleIds: [id(2)] });
  C(7, '예시고객자', 'delivered', { model: 'Model Y', vehicleIds: [id(8)], leadIds: ['demo0lead0000000009'] });
  D['proposals/demo0proposal0001'] = { active: true, title: '가족을 위한 추천 (예시)', message: '말씀해 주신 예산과 용도에 맞춰 골랐습니다.\n고객에게는 이런 화면이 전달됩니다.', items: [{ vid: id(1), reason: '트렁크가 넓고 장거리에도 여유가 있습니다.', order: 0 }, { vid: id(4), reason: '예산을 아끼고 싶을 때 알맞습니다.', order: 1 }, { vid: id(0), reason: '세단도 괜찮다면 배터리 상태가 가장 좋습니다.', order: 2 }], mainId: id(1), expiresAt: null, createdAt: ago(2), updatedAt: ago(2) };
  D['proposalNotes/demo0proposal0001'] = { customerId: 'demo0cust02', memo: '예시 추천', sentAt: Date.now() - DAY };
}

function biz(D) {
  const M = [['ask', 'Model 3', 'Long Range AWD', 2024, 20000, 4450], ['ask', 'Model 3', 'Long Range AWD', 2024, 15000, 4720], ['ask', 'Model 3', 'Long Range AWD', 2023, 28000, 4180], ['ask', 'Model Y', 'Long Range AWD', 2023, 38000, 4750], ['ask', 'Model Y', 'Long Range AWD', 2022, 45000, 4490], ['ask', 'Model Y', 'Long Range AWD', 2023, 50000, 4590], ['deal', 'Model 3', 'Long Range AWD', 2022, 39000, 3830], ['deal', 'Model 3', 'Long Range AWD', 2022, 44000, 3760], ['deal', 'Model 3', 'Long Range AWD', 2021, 36000, 3690], ['deal', 'Model Y', 'Performance', 2022, 58000, 4230], ['deal', 'Model Y', 'Long Range AWD', 2022, 46000, 4300], ['deal', 'Model Y', 'Long Range AWD', 2022, 52000, 4190], ['new', 'Model 3', 'Long Range AWD', 2026, 0, 5990], ['new', 'Model Y', 'RWD', 2026, 0, 5290]];
  for (let r = 0; r < 4; r++) M.forEach(([kind, model, trim, year, km, price], i) => { D[`marketListings/demo0mk${r}${p2(i)}`] = { kind, date: day(5 + i + r * 32), model, trim, year, km: km + r * 900, price: price + (kind === 'new' ? 0 : r * 35 + (i % 3) * 10), source: '예시 자료', url: '', note: '', createdAt: ago(5 + i) }; });
  D['appSettings/purchaseStrategy'] = { maxBuy: 6000, fund: 60000, minProfit: 200, minRoi: 5, reserve: 50, fee: 30, delivery: 20, refurb: 50, targetDays: 45 };
  const A = (n, x) => { D[`auctionListings/demo0auc${p2(n)}`] = { source: '기타', extId: `예시-${n}`, url: '', state: 'new', via: '직접 입력', collectedAt: day(1), accident: 'none', flood: 'none', total: 'none', hw: 'HW3', region: '예시', createdAt: ago(1), updatedAt: ago(1), ...x }; };
  const end = h => { const d = new Date(Date.now() + h * 36e5); return `${iso(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  A(1, { model: 'Model 3', trim: 'Long Range AWD', year: 2022, km: 38000, buyPrice: 3250, soh: 94, color: '화이트', endAt: end(9) });
  A(2, { model: 'Model Y', trim: 'Long Range AWD', year: 2022, km: 48000, buyPrice: 3700, soh: 93, color: '블랙', endAt: end(30), state: 'watch' });
  A(3, { model: 'Model 3', trim: 'Long Range AWD', year: 2021, km: 52000, buyPrice: 3550, soh: 90, accident: 'minor', color: '블루', endAt: end(54) });
  A(4, { model: 'Model S', trim: 'Long Range', year: 2021, km: 70000, buyPrice: 5600, accident: 'unknown', flood: 'unknown', total: 'unknown', hw: 'unknown', endAt: end(70) });
  A(5, { model: 'Model Y', trim: 'Performance', year: 2021, km: 80000, buyPrice: 3600, flood: 'yes', endAt: end(20) });
  A(6, { model: 'Model Y', trim: 'Performance', year: 2022, km: 57000, buyPrice: 3780, state: 'bought', result: { bought: 'yes', price: 3780, date: day(34), vehicleId: id(8), why: '상태가 좋고 예상 이익이 목표를 넘음(예시)' }, snapshot: { at: day(36), score: 82, verdict: 'buy', cap: 3850, sale: 4200, cost: 100, profit: 320 } });
  D['collectionLogs/demo0log01'] = { source: 'CSV', ok: 5, fail: 1, at: ago(1), by };
  const I = (n, section, x) => { D[`insights/demo0ins${p2(n)}`] = { section, kind: 'hypothesis', title: '', body: '', series: '', unit: '%', order: n, createdAt: ago(9), updatedAt: ago(9), ...x }; };
  I(1, 'segments', { title: '예시: 고객층 자료', body: '지어낸 값입니다. 조사 자료를 등록하면 이런 그래프로 나옵니다.', series: '30대:40, 40대:35, 50대:25' });
  I(2, 'psychology', { title: '예시: 구매를 망설이는 이유', body: '지어낸 값입니다.', series: '배터리:45, 가격:30, 사고 이력:25' });
  I(3, 'models', { title: '예시: 모델별 관심', body: '지어낸 값입니다.', series: 'Model Y:55, Model 3:35, Model S:6, Model X:4' });
  I(4, 'funnel', { title: '예시: 전환 가설', body: '영상에서 차량 상세로 이어지는 흐름을 확인합니다.' });
  I(5, 'strategy', { title: '예시: 마케팅 전략', body: '주 1회 매물 영상을 올립니다.' });
  // 이용 기록: 방문, 조회, 관심, 상담 클릭, 접수
  let k = 0; const E = (t, n, d, x = {}) => { D[`events/demo0ev${String(k++).padStart(4, '0')}`] = { t, sid: `demosid${n}`, at: ago(d), dev: n % 3 ? 'm' : 'pc', src: SRC[n % 4], ...x }; };
  for (let n = 1; n <= 80; n++) {
    const d = n * 7 % 88 + .3, c = [0, 1, 4, 5, 0, 2, 6][n % 7], v = id(c); E('visit', n, d, { page: 'home' }); E('home', n, d, { page: 'home' });
    if (n % 4) E('view', n, d, { page: 'car', v }); if (n % 3 === 0) E('model', n, d, { page: 'home', q: { model: CARS[c][0] } });
    if (n % 5 === 0) E('wish', n, d, { page: 'car', v }); if (n % 6 === 0) E('kakao', n, d, { page: 'car', v }); if (n % 9 === 0) E('tel', n, d, { page: 'car', v });
    if (n % 6 === 2) E('cta', n, n % 28 + .5, { page: n % 12 === 2 ? 'insurance_service_open' : 'loan_service_open', v }); if (n % 12 === 8) E('cta', n, n % 28 + .5, { page: 'external_service_click:kbcap', v });
    if (n % 8 === 0) E('compare', n, d, { page: 'compare', n: 2 }); if (n % 10 === 0) E('share', n, d, { page: 'car', v }); if (n % 7 === 0) E('video', n, d, { page: 'home', v: 'demo0000001' });
    if (n % 6 === 1) E('search', n, d, { page: 'buy', n: 2, q: { model: CARS[c][0], price: '0-5000' } }); if (n % 20 === 0) E('empty', n, d, { page: 'buy', n: 0, q: { model: 'Model X', price: '0-5000' } });
    if (n % 4 === 2) { const M = ['Model Y', 'Model 3', 'Model Y', 'Model X', 'any'][n % 5], B = ['4500', '6000', '3500', '9000'][n % 4 === 2 ? (n >> 2) % 4 : 0]; E('rs', n, d, { page: 'find' }); if (n % 8 !== 6) E('find', n, d, { page: 'find', vid: `demovid${n % 13}`, n: M === 'Model X' ? 0 : 1 + n % 3, c: { model: M, budget: B, purpose: ['commute', 'family', 'trip'][n % 3], timing: ['now', 'soon', 'later'][n % 3], prio: ['price', 'km', 'year'][n % 3] } }); }
  }
  for (let n = 1; n <= 8; n++) E('lead', n, n / 2, { page: 'buy' });
  D['users/demo'] = { role: 'admin', active: true, name: by };
  ['임대료', '광고비'].forEach((note, i) => { D[`expenses/demo0com0${i}`] = { vehicleId: '', category: '기타', amount: 80 + i * 40, date: day(10 + i), note: `예시 ${note}`, createdAt: ago(10) }; });
}
export function seed() { const D = {}; cars(D); site(D); people(D); biz(D); return D; }
