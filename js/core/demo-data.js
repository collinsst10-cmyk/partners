// 예시 미리보기의 자료. 모두 지어낸 값이며 실제 차량, 고객, 시세와 관계가 없다. 날짜는 여는 날을 기준으로 만든다.
import { newVehicle } from './model.js';
import { SHOTS } from './shots.js';
import { catalog, care } from './demo-member.js';

const DAY = 864e5, ago = d => ({ $ms: Math.round(Date.now() - d * DAY) });
const p2 = n => String(n).padStart(2, '0'), iso = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const day = d => iso(Date.now() - d * DAY), by = '한도윤';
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
      intro: `${year}년 ${month}월 등록, ${km.toLocaleString('ko-KR')}km 탄 ${model} ${trim}입니다.\n${soh ? `배터리 건강도는 ${soh}%로 직접 확인했어요.\n` : ''}실내외 상태가 깨끗하고, 방문하시면 하부까지 함께 보여 드려요.`, publicNotes: done ? '방문하시면 배터리 화면과 하부 상태를 함께 확인해 드립니다.' : '',
      fees: done ? [{ name: '이전 등록 대행료', amount: 30 }, { name: '매도비', amount: 44 }] : [], cover: { mid: mid(n, 0), actual: true }, photoCount: PICS.length, photosChecked: true, rev: 1,
      createdAt: ago(days), updatedAt: ago(Math.min(days, 2)), statusAt: ago(status === 'sold' ? days - 28 : days) });
    if (done) Object.assign(v.condition, { accident: n === 6 ? { v: 'yes', note: '앞 범퍼 단순 교환 1회' } : ok('보험 이력 확인'), frame: ok('진단 업체 확인'), flood: ok(''), total: ok(''), insurance: n === 1 ? { v: 'yes', note: '내 차 피해 1회, 82만원' } : ok(''),
      maintenance: '와이퍼, 에어컨 필터 교환\n타이어 4본 중 2본 교환', exterior: '전체 광택과 생활 흠집 정리를 마쳤습니다.', interior: '운전석 시트에 가벼운 주름이 있고 냄새는 없습니다.', options: '글래스 루프\n열선 시트\n통풍 시트\n프리미엄 오디오', flaws: '앞 범퍼 하단에 손가락 길이의 흠집이 있습니다.' });
    Object.assign(v.ev, { soh, range: soh && n % 3 !== 2 ? [438, 412, 365, 451, 398, 520, 489][n % 7] : null, sohDate: soh ? day(days) : '', sohMethod: soh ? '진단기 측정' : '', warranty: done ? `${year + 8}년 ${month}월까지` : '', charging: done ? '완속 충전 위주로 사용' : '' });
    Object.assign(v.tesla, { hw, ap, applied: ['eap', 'fsd'].includes(ap) ? 'yes' : 'unknown', transfer: ['eap', 'fsd'].includes(ap) ? 'yes' : 'unknown' });
    if (done) Object.assign(v.legal, { plate: status === 'sold' ? '' : plate, lien: 'none', presentationNo: `2026-${41000 + n}`, inspectionNo: `2026-${52000 + n}`, saleType: 'direct', owners: 1 + (n % 2), region: '서울' });
    // 옵션 수 예시: 많은 차(전체 옵션 보기), 적은 차(더보기 없음)
    if (n === 0) v.condition.options += '\nAMD 라이젠\n히트펌프\n전동 트렁크\n열선 스티어링\n2열 열선 시트\n앰비언트 라이트\n이중접합 유리\n2열 디스플레이';
    if (n === 3) v.condition.options = '글래스 루프\n팔콘윙 도어';
    if (n === 5) Object.assign(v, { priceWas: 4120, priceDropAt: ago(8), showDrop: true, priceWhy: '타이어 4개를 새로 교체했고, 정비 기록이 모두 있어요' });
    if (n === 0) Object.assign(v, { videoUrl: 'https://youtu.be/demo0000001', videoTitle: '이 차를 함께 살펴봅니다', videoKind: 'car', videoMore: '실내 영상 | https://youtu.be/demo0000002\n주행 영상 | https://youtu.be/demo0000003\n충전 영상 | https://youtu.be/demo0000004' });
    // AI가 읽어 둔 값(v4.40 공개 전 확인 예시): 기록부·소프트웨어 화면. 두 번째 차는 기록부 최초 등록일이 달라 '확인 필요'로 보인다
    const aiRead = { insp: { items: [{ field: 'firstReg', value: n === 1 ? `${year}.${p2(month % 12 + 1)}.02` : `${year}.${p2(month)}.15` }, { field: 'km', value: String(km - 300) }, { field: 'accident', value: n === 6 ? '있음' : '없음' }, ...(done ? [{ field: 'inspectionNo', value: `2026-${52000 + n}` }] : [])], at: Date.now(), doc: '' }, soft: { items: [{ field: 'model', value: model }, { field: 'km', value: String(km) }], ids: '', at: Date.now() }, ...(n === 2 ? { hist: { items: [{ field: 'insCount', value: '1' }, { field: 'insAmount', value: '86만원' }, { field: 'histSrc', value: '카히스토리' }, { field: 'total', value: '없음' }, { field: 'usage', value: '없음' }], at: Date.now(), doc: '' } } : {}) };
    D[`vehicles/${vid}`] = v; D[`vehicles/${vid}/private/data`] = { plate, memo: '매입 때 앞 타이어 2개 교체. 고객에게 보이지 않는 메모예요.', aiRead };
    // 사진 품질 예시(v4.42): 두 번째 차 옆면 사진은 흔들림으로 표시
    if (n === 1) D[`vehicles/${vid}/private/photos`] = { ed: { [mid(n, 2)]: { v: 1, st: null, k: 100, au: null, ao: false, mn: {}, tx: [], rot: 0, tilt: 0, crop: null, masks: [], scene: 'ext', base: 'orig', q: ['blur'], log: [] } } };
    PICS.forEach((shot, i) => { D[`vehicles/${vid}/vehicleMedia/${mid(n, i)}`] = { order: i, category: SHOTS[shot].cat, shot, note: shot === 'scratch' ? '앞 범퍼 하단 생활 흠집' : '', hash: '', orig: '', actual: true, checked: true, w: 1080, h: 810 }; });
    if (done) D[`vehicleStatusHistory/demo0hist${p2(n)}`] = { vehicleId: vid, stockNo: stock(n), from: 'preparing', to: status === 'sold' ? 'available' : status, at: ago(days), by: 'demo' };
    if (status === 'sold') D[`vehicleStatusHistory/demo0sold${p2(n)}`] = { vehicleId: vid, stockNo: stock(n), from: 'available', to: 'sold', at: ago(days - 28), by: 'demo' };
    if (n === 7) return;
    D[`vehicleFinance/${vid}`] = { name: name(n), purchasePrice: Math.round(price * .089) * 10, purchaseDate: day(days + 6), purchaseFrom: ['개인 고객', '경매', '매매상사'][n % 3], createdAt: ago(days), updatedAt: ago(1),
      ...(status === 'sold' ? { salePrice: price - 20, contractDate: day(days - 26), saleDate: day(days - 28) } : {}), ...(n === 8 ? { customerId: 'demo0cust07', buyerLeadId: 'demo0lead0000000009' } : {}) };
    [['상품화(외관)', 35], ['정비·소모품', 22], ['탁송', 15]].forEach(([category, amount], i) => { D[`expenses/demo0exp${p2(n)}${i}`] = { vehicleId: vid, category, amount: amount + n, date: day(days + 2 - i), note: '', createdAt: ago(days) }; });
  });
  D['appSettings/counter'] = { ['y' + YEAR]: CARS.length };
  // AI 사용 기록 예시(v4.41 차량 1대당 비용): 등록 중 차 3대, 작업별 횟수·비용·처리 시간. 금액은 예시
  [[0, 'photos', 6, 12, 4100], [0, 'caption', 9, 7, 2600], [0, 'docs', 4, 30, 6200], [0, 'story', 1, 18, 7400], [1, 'photos', 5, 12, 3900], [1, 'caption', 8, 7, 2400], [1, 'docs', 3, 31, 5800], [1, 'checksum', 1, 6, 1900], [2, 'photos', 4, 11, 3700], [2, 'docs', 5, 29, 6000], [2, 'copy', 1, 16, 5200]]
    .forEach(([n, task, k, won, ms]) => { for (let i = 0; i < k; i++) D[`aiUsageLogs/demo0ai${p2(n)}${task}${i}`] = { task, budget: 'admin', provider: 'claude', model: 'claude-sonnet-5-5', vid: id(n), ms: ms + i * 90, won, tokens: 3000, err: '', by: 'demo', at: ago(0) }; });
  [0, 1, 4].forEach((n, i) => { D[`featuredVehicles/${id(n)}`] = { order: i, title: ['짧은 주행거리의 첫 테슬라', '가족을 위한 한 대', '이번 주 신규 입고'][i], copy: '', visible: true, active: true }; });
  D[`vehicles/${id(5)}/priceHistory/r2`] = { from: 4120, to: 3980, at: ago(8) };
  const it = (s, note = '') => ({ s, note });
  [0, 1, 4].forEach(n => {
    D[`vehicles/${id(n)}/report/main`] = { published: true, checkedAt: day(CARS[n][13]), checker: '한도윤', items: { battery: it('ok', `건강도 ${CARS[n][6]}%`), history: it(n === 1 ? 'note' : 'ok', n === 1 ? '보험 이력 1회' : '보험 이력 없음'), frame: it('ok'), flood: it('ok'), exterior: it('note', '앞 범퍼 하단 흠집'), interior: it('ok', '생활감 적음'), tire: it('check', '앞 타이어는 곧 교환 시기입니다'), maintenance: it('ok'), warranty: it('ok', '배터리 보증 남음'), software: it('unknown') },
      marks: [{ view: 'front', x: 34, y: 78, kind: 'scratch', note: '앞 범퍼 하단', mid: mid(n, 13) }, { view: 'left', x: 24, y: 76, kind: 'wheel', note: '앞바퀴 휠 테두리', mid: '' }], flaws: [{ title: '앞 범퍼 하단 생활 흠집', note: '가까이에서 보면 보이는 정도이며 교환할 부위는 아닙니다.', mids: [mid(n, 13)] }],
      pros: '주행거리가 짧고 실내가 깨끗합니다.\n배터리 상태를 수치로 확인했습니다.', cons: '앞 타이어는 머지않아 교환이 필요합니다.', battery: { method: '진단기 측정', cond: '완속 충전 후, 외기 15도', doc: '배터리 진단 결과', note: '' }, updatedAt: ago(2) };
    D[`vehicles/${id(n)}/documents/demo0doc0${n}`] = { title: '배터리 진단 결과', kind: '배터리 진단 자료', date: day(5), pub: true, pdf: false, path: `vehicles/${id(n)}/doc_demo${n}.jpg`, createdAt: ago(4) };
  });
  // 증빙자료 여러 건 예시(과거이력 아래 목록·더보기 확인용)
  D[`vehicles/${id(0)}/documents/demo0doc10`] = { title: '성능·상태점검기록부', kind: '성능·상태점검기록부', date: day(6), pub: true, pdf: false, path: `vehicles/${id(0)}/doc_demo10.jpg`, createdAt: ago(6) };
  D[`vehicles/${id(0)}/documents/demo0doc11`] = { title: '보험이력 조회서', kind: '보험이력', date: day(6), pub: true, pdf: false, path: `vehicles/${id(0)}/doc_demo11.jpg`, createdAt: ago(6) };
  D[`vehicles/${id(0)}/documents/demo0doc12`] = { title: '정비 내역서', kind: '정비·수리 내역', date: day(7), pub: true, pdf: false, path: `vehicles/${id(0)}/doc_demo12.jpg`, createdAt: ago(7) };
  // 시세 비교 예시(시장분석 자동 저장과 같은 모양). 값은 예시
  D[`vehicles/${id(0)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 6, lo: 4180, hi: 4720, med: 4450, avg: 4440, asOf: day(1), sources: '엔카 판매 희망가 6대', cond: 'Model 3 Long Range AWD, 2023~2025년, 0~3.8만km', scope: 'trim', model: 'Model 3', trim: 'Long Range AWD', years: [2023, 2025], kms: [0, 38400], kmMed: 29500, yearMed: 2024,
    comps: [{ price: 4450, year: 2024, month: 3, km: 21000, trim: 'Long Range AWD' }, { price: 4180, year: 2023, month: 11, km: 26500, trim: 'Long Range AWD' }, { price: 4620, year: 2024, month: 8, km: 12800, trim: 'Long Range AWD' }], updatedAt: ago(1) };
  // SMART(최저가보다 낮음)·PREMIUM(최고가보다 높음) 예시
  D[`vehicles/${id(1)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 5, lo: 4720, hi: 5290, med: 4970, avg: 4990, asOf: day(1), sources: '엔카 판매 희망가 5대', cond: 'Model Y Long Range AWD, 2022~2024년, 2.5~6만km', scope: 'trim', model: 'Model Y', trim: 'Long Range AWD', years: [2022, 2024], kms: [25000, 60000], kmMed: 43000, yearMed: 2023, comps: [], updatedAt: ago(1) };
  D[`vehicles/${id(4)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 3, lo: 3450, hi: 3780, med: 3600, avg: 3610, asOf: day(1), sources: '엔카 판매 희망가 3대', cond: 'Model Y RWD, 2023~2025년, 1~5만km', scope: 'trim', model: 'Model Y', trim: 'RWD', years: [2023, 2025], kms: [10000, 50000], kmMed: 36000, yearMed: 2023, comps: [], updatedAt: ago(1) };
  D[`vehicles/${id(5)}/report/value`] = { published: true, auto: true, kind: 'ask', n: 4, lo: 3690, hi: 4090, med: 3850, avg: 3870, asOf: day(2), sources: '엔카 판매 희망가 4대', cond: 'Model 3 Performance, 2021~2023년, 2.9~6.9만km', scope: 'trim', model: 'Model 3', trim: 'Performance', years: [2021, 2023], kms: [28700, 68700], kmMed: 52000, yearMed: 2022,
    comps: [{ price: 3850, year: 2022, month: 6, km: 51000, trim: 'Performance' }, { price: 3690, year: 2021, month: 12, km: 60200, trim: 'Performance' }], updatedAt: ago(2) };
}

const TRUST = { warranty: '배터리·구동계는 제조사 보증이 그대로 이어져요.\n그 밖의 주요 부품은 인도 후 3개월, 5,000km까지 저희가 책임집니다.',
  refund: '인도 후 7일, 500km 안에 알리지 않은 하자가 확인되면 전액 환불해 드려요.', delivery: '전국 어디든 탁송해 드려요.\n수도권은 무료, 그 밖의 지역은 실비만 받습니다.' };
function site(D) {
  D['dealerProfiles/main'] = { name: '한도윤', title: '대표', specialty: '테슬라 중고차 12년', intro: '테슬라만 12년째 사고팔고 있습니다.\n제가 직접 확인한 차만 소개하고, 아쉬운 점도 먼저 말씀드립니다.', phone: '010-0000-0000', kakao: 'https://pf.kakao.com/_demo', address: '서울 강서구 공항대로 000, 1층 전시장', hours: '평일 10:00~19:00, 토요일 예약', youtube: 'https://www.youtube.com/@demo', instagram: '', otherSns: '', company: 'PARTNERS 모터스', companyAddress: '서울 강서구 공항대로 000', companyPhone: '000-000-0000', employeeNo: '0000-000000', bizInfo: '사업자등록번호 000-00-00000', adInfo: '', photoPath: 'site/dealer_demo.jpg' };
  D['homepageSettings/main'] = { formsOpen: true, analytics: true, ctaMode: 'both', ctaLabel: '대표와 상담', sellPromise: '대표가 직접 매입합니다\n실차 확인 후 그 자리에서 가격을 제안합니다\n대금은 당일 입금해 드립니다', clubBenefits: '배터리 무료 진단 연 1회\n회원 타이어 가격\n대차 우대\n지인 소개 감사 혜택', menus: { reviews: true }, trust: Object.fromEntries(['warranty', 'refund', 'delivery'].map(k => [k, { on: true, text: TRUST[k] }]).concat([['steps', { on: true, text: '상담\n실차 확인\n계약\n이전 등록\n인도' }]])) };
  D['homepageSettings/booking'] = { on: true, days: [1, 2, 3, 4, 5, 6], from: '10:00', to: '19:00', step: 60, lead: 1, horizon: 21, closed: [], testDrive: true };
  D['appSettings/payment'] = { enabled: true, deposit: 100, refundText: '계약 후 7일 안에 취소하시면 계약금을 전액 돌려 드려요.\n차량 인도 뒤에는 환불 안내에 따릅니다.', clientKey: '' };
  D['homepageSettings/cost'] = { reg: 10, fee: 44, taxRate: 7, rate: 5.9, rates: { 24: 5.7, 36: 5.9, 48: 6.2, 60: 6.5 }, down: 30, months: 48, rateAt: day(3) };
  const C = (n, type, x) => { D[`contents/demo0con${p2(n)}`] = { type, published: true, order: n, createdAt: ago(20), updatedAt: ago(5), ...x }; };
  C(1, 'youtube', { title: 'Model 3 롱레인지, 1만km대 차를 구석구석', url: 'https://youtu.be/demo0000001', body: '이 차의 장점과 아쉬운 점', vehicleId: id(0), vehicleModel: 'Model 3' });
  C(2, 'youtube', { title: 'Model Y, 아이 둘 가족이 타 보면', url: 'https://youtu.be/demo0000002', body: '', vehicleId: id(1), vehicleModel: 'Model Y' });
  C(3, 'youtube', { title: '새 주인을 찾은 Model Y 퍼포먼스', url: 'https://youtu.be/demo0000003', body: '', vehicleId: id(8), vehicleModel: 'Model Y' });
  C(4, 'review', { title: '설명 들은 그대로였어요', author: '김**', vehicleName: 'Model Y Performance', date: day(40).slice(0, 7), body: '배터리 수치와 흠집 위치까지 사진으로 먼저 보내 주셔서, 방문했을 때 확인만 하고 바로 계약했어요. 탁송도 약속한 날짜에 정확히 왔습니다.', permit: true });
  C(5, 'review', { title: '단점까지 먼저 알려 주셨어요', author: '이**', vehicleName: 'Model 3 RWD', date: day(90).slice(0, 7), body: '타이어 교체 시기가 다가온다고 먼저 말씀해 주셔서 오히려 믿음이 갔어요. 첫 테슬라인데 앱 설정까지 같이 해 주셨습니다.', permit: true });
  C(6, 'case', { title: '첫 전기차로 Model 3를 고른 과정', vehicleName: 'Model 3 Long Range AWD', date: day(60).slice(0, 7), body: '예산과 주행거리를 먼저 정리하고 두 대를 비교했습니다. 출퇴근 거리와 집 충전 여부를 보고 롱레인지로 정했어요.', permit: true });
  C(7, 'guide', { category: '배터리', title: '배터리 건강도는 어떻게 보나요', body: '배터리 건강도는 새 차 때 대비 지금 쓸 수 있는 용량이에요. 같은 연식이라도 충전 습관에 따라 달라서, 저희는 진단기로 직접 재서 공개합니다.', basis: '진단기 측정' });
  C(8, 'guide', { category: '중고차 구매 가이드', title: '방문 전에 확인할 것', body: '보고 싶은 차의 배터리 수치, 사고 이력, 타이어 상태를 먼저 받아 보세요. 방문해서는 하부와 충전구를 함께 확인하면 좋아요.', basis: '대표 경험' });
  C(9, 'story', { category: '판매 철학', title: '확인한 것만 말합니다', body: '배터리, 사고, 옵션은 직접 확인한 값만 적습니다.\n확인하지 못한 것은 미확인으로 표시합니다.' });
  C(10, 'story', { category: '업체 소개', title: '테슬라만 다루는 매장', body: '테슬라만 다루기 때문에 모델별 약점과 확인할 곳을 정확히 압니다.\n매입부터 인도 후 관리까지 대표가 직접 챙깁니다.' });
  C(11, 'faq', { category: '구매 절차', title: '방문하지 않고 살 수 있나요?', body: '네. 영상 통화로 차를 보여 드리고, 계약은 전자 서명, 차는 집 앞까지 탁송해 드려요.', basis: '테슬라 안내' });
  C(12, 'faq', { category: '배터리', title: '배터리 보증은 이어지나요?', body: '네. 테슬라 배터리 보증은 차를 따라 다음 주인에게 그대로 이어져요. 남은 기간은 차량 상세에서 볼 수 있어요.', basis: '테슬라 안내' });
}

const SRC = [{ source: 'youtube', medium: 'video', campaign: 'demo', content: 'demo0000001' }, { ref: 'search.example' }, {}, { source: 'kakao' }];
function people(D) {
  const tel = n => `0100000${String(n).padStart(4, '0')}`, vd = day(-1);
  const L = (n, type, status, who, d, x = {}) => { D[`leads/demo0lead${String(n).padStart(10, '0')}`] = { type, origin: 'web', status, name: who, phone: tel(n), message: '', detail: {}, consent: true, consentVer: '2026-12-01', src: SRC[n % 4], sid: `demosid${n}`, createdAt: ago(d), ...x }; };
  const car = n => ({ vehicleId: id(n), vehicleName: `${name(n)} (${stock(n)})` });
  L(1, 'buy', 'new', '김서준', .1, { ...car(0), message: '[질문] 아이 둘 태우고 장거리 괜찮을까요', detail: { summary: 'ASK 질문: 배터리 상태는 괜찮나요? → 배터리 건강도 93%예요. / 예상 구매비용은 얼마인가요? → 총 예상 구매비용은 약 4,771만원이에요. / 아이 둘 태우고 장거리 괜찮을까요' }, aiNote: { need: '가족 장거리 주행 가능 여부', first: ['완충 주행가능거리 안내', '총비용 4,771만원 기준 할부 조건 확인'], at: Date.now() } });
  L(2, 'buy', 'talk', '이하은', 2, { ...car(1), detail: { topic: '할부 조건을 알아보고 싶어요.' }, nextAt: day(0), log: [{ at: Date.now() - DAY, by, text: '통화함. 할부 조건 안내 예정' }] });
  L(3, 'visit', 'confirm', '박지호', 3, { ...car(0), detail: { kind: '실차 확인', visitDate: day(0), visitTime: '14:00', slotDate: day(0), slotTime: '14:00' } });
  L(4, 'visit', 'new', '최유나', .4, { ...car(4), detail: { kind: '시승 요청', visitDate: vd, visitTime: '11:00' } });
  // 내 차 판매: 고객용 견적(sellQuotes)과 관리자용 접수(leads)는 같은 번호를 쓴다
  const Q = (n, who, status, d, car, x = {}, q = {}) => {
    L(n, 'sell', status, who, d, { detail: { model: car.model, trim: car.trim, year: String(car.year), km: `${car.km} km`, kind: { sell: '판매', switch: '교체', price: '가격 확인' }[q.purpose || 'sell'], timing: ['바로', '1개월 내', '3개월 내'][n % 3], ...(q.want?.length ? { summary: `희망 모델: ${q.want.join(', ')}` } : {}), ...(q.more?.want ? { price: String(q.more.want) } : {}) }, verified: 'phone', ...x });
    D[`sellQuotes/demo0lead${String(n).padStart(10, '0')}`] = { car, more: {}, nMore: Object.keys(q.more || {}).length, purpose: 'sell', want: [], timing: ['바로', '1개월 내', '3개월 내'][n % 3], uid: `demo-seller${n}`, phone: tel(n), status, photos: 0, createdAt: ago(d), updatedAt: ago(Math.min(d, 1)), ...q };
  };
  Q(5, '정민재', 'new', .6, { model: 'Model 3', trim: 'Long Range AWD', year: 2021, km: '58,000' }, {}, { more: { odo: 58200, ap: 'EAP', soh: 91, acc: ['무사고'], want: 3000 }, photos: 6 });
  Q(6, '강수빈', 'inspect', 5, { model: 'Model Y', trim: 'Long Range AWD', year: 2022, km: '47,000' }, { nextAt: day(-2), log: [{ at: Date.now() - 4 * DAY, by, text: '통화함. 토요일 오전 방문 진단' }] }, { more: { odo: 47100, ap: '기본 AP', hw: 'HW3', acc: ['무사고'] }, photos: 4 });
  Q(13, '문재원', 'offer', 3, { model: 'Model 3', trim: 'RWD', year: 2023, km: '31,000' }, { log: [{ at: Date.now() - 2 * DAY, by, text: '사진 확인 후 견적 제안' }] }, { purpose: 'switch', want: ['Model Y'], more: { odo: 31200, soh: 96, acc: ['무사고'], want: 3300 }, photos: 8, offer: 3180, validUntil: day(-5), msg: '배터리 상태가 좋아 시세보다 조금 더 드렸어요. Model Y로 바꾸시면 차액 상담도 함께 해 드려요.' });
  Q(14, '배하린', 'done', 18, { model: 'Model Y', trim: 'Performance', year: 2022, km: '55,000' }, {}, { more: { odo: 55400, ap: 'FSD', soh: 92 }, photos: 10, offer: 3750, final: 3780, validUntil: day(10), msg: '좋은 차 맡겨 주셔서 감사합니다.' });
  L(7, 'want', 'talk', '윤태오', 6, { detail: { model: 'Model Y', budget: '5,000만원 이하', purpose: '가족용' } });
  L(8, 'want', 'new', '임서연', 1, { detail: { model: 'Model 3', budget: '4,000만원 이하', color: '화이트', timing: '1개월 이내' } });
  L(9, 'buy', 'done', '한지우', 12, { ...car(8), detail: { topic: '실제 차량을 보고 싶어요.' } });
  // 바로구매(구매 신청) + 회원 지인 소개 링크로 들어온 문의
  L(10, 'buy', 'new', '조은비', .2, { ...car(1), detail: { kind: '구매 의사', topic: '구매 희망' }, src: { source: 'referral', medium: 'member', content: 'DEMOREF1' } });
  // 지인 소개(v4.35): 소개받은 분이 방문 예약·계약까지 간 예시(업무앱 회원 › 지인 소개)
  L(16, 'visit', 'confirm', '서도윤', 1.2, { ...car(2), detail: { kind: '실차 확인', visitDate: day(-1), visitTime: '15:00' }, src: { source: 'referral', medium: 'member', content: 'DEMOREF1' } });
  L(17, 'buy', 'contract', '하유진', 6, { ...car(5), detail: { kind: '구매 의사', topic: '구매 희망' }, referPaid: Date.now() - DAY, src: { source: 'referral', medium: 'member', content: 'DEMOREF2' } });
  // 계약·출고까지 간 접수(데이터 분석의 전환 단계가 끝까지 채워지게)
  L(11, 'buy', 'contract', '권나연', 2.5, { ...car(3), detail: { kind: '구매 의사', topic: '구매 희망' }, log: [{ at: Date.now() - DAY, by, text: '계약금 입금 확인, 다음 주 인도' }] });
  L(12, 'buy', 'done', '남궁현', 4, { ...car(9), detail: { topic: '할부 조건을 알아보고 싶어요.' }, message: '[질문] 집 충전기 없이 타도 괜찮을까요' });
  L(16, 'want', 'new', '노승우', 2, { detail: { model: 'Model X', budget: '1억원 이하', purpose: '가족용', timing: '3개월 이내' } });
  L(15, 'buy', 'talk', '송예린', 1.4, { ...car(2), message: '[질문] FSD 옮겨 갈 수 있나요', detail: { summary: 'ASK 질문: 완충하면 실제로 몇 km 가나요? → 완충 시 약 438km예요. / FSD 옮겨 갈 수 있나요' } });
  // 회원: 인증 회원(구매 고객)과 일반 회원(누구나 가입)
  const MC = (n, nm, km, soh) => { const c = CARS[n]; return { id: id(n), name: `${c[0]} ${c[1]}`, model: c[0], trim: c[1], year: c[2], km, price: c[5], stockNo: stock(n), purchasedAt: day(c[13] - 28), deliveredAt: day(c[13] - 31), battery: { soh, at: day(c[13] - 31), method: '진단기 측정' } }; };
  D['members/demo0member01'] = { name: '오지훈', phone: tel(20), status: 'verified', memberNo: 'OC-0001', refCode: 'DEMOREF1', via: 'phone', cars: [MC(9, 0, 39000, 93)], odo: { [id(9)]: { km: 75400, at: Date.now() - 3 * DAY } }, wish: [{ i: id(1), p: CARS[1][5] }], verifiedAt: ago(40) };
  D['members/demo0member02'] = { name: '한지우', phone: tel(9), status: 'verified', memberNo: 'OC-0002', refCode: 'DEMOREF2', via: 'oidc.kakao', cars: [MC(8, 0, 58100, 91)], verifiedAt: ago(3) };
  D['members/demo0member03'] = { name: '배하린', phone: tel(14), status: 'verified', memberNo: 'OC-0003', refCode: 'DEMOREF3', via: 'phone', cars: [{ ...MC(10, 0, 46800, 93), firstReg: day(365 * 3.65), purchasedAt: day(365 * 3.1) }], verifiedAt: ago(70) }; // 교체·재구매 연락(기본 보증 곧 끝남·보유 3년) 예시
  D['members/demo0member04'] = { name: '유시우', phone: tel(21), status: 'verified', memberNo: 'OC-0004', refCode: 'DEMOREF4', via: 'google.com', cars: [MC(11, 0, 30100, 95)], verifiedAt: ago(110) };
  D['members/demo0member05'] = { name: '남궁현', phone: tel(12), status: 'pending', note: 'Model 3 Long Range AWD 구매', createdAt: ago(.3) };
  [[22, 'oidc.kakao', [[5, 4120], [1, 0]], ['Model Y'], 3], [23, 'google.com', [[0, 0]], [], 6], [24, 'phone', [[2, 0], [3, 0]], ['Model S'], 9], [25, 'oidc.kakao', [[4, 0]], [], 12]].forEach(([n, via, wish, want, d], i) => {
    D[`members/demo0gen0${i}`] = { phone: tel(n), status: 'member', via, wish: wish.map(([c, p]) => ({ i: id(c), p: p || CARS[c][5], t: Date.now() - d * DAY })), want, createdAt: ago(d), src: [{ source: 'kakao', medium: 'share' }, { source: 'youtube', medium: 'share' }, {}, { source: 'kakao', medium: 'inapp' }][i] };
  });
  // 회원 관리 기록(정비·배터리 진단): 고객 MY TESLA의 관리 기록과 같은 모양
  for (const [i, x] of care().entries()) for (const mm of ['demo0member01', 'demo0member02', 'demo0member03']) { const { id: rid, carId, ...r } = x; D[`members/${mm}/care/${rid}`] = { ...r, carId: mm === 'demo0member01' ? carId : '', at: ago(i) }; }
  // 회원 요청: 제휴 매장 예약, 타이어, 차량 가치 상담, 혜택 신청
  const RQ = (n, uid, kind, d, x) => { D[`memberRequests/demo0req0${n}`] = { uid, kind, status: 'new', at: ago(d), ...x }; };
  RQ(1, 'demo0member02', 'tire', .2, { carName: name(8), itemName: '저소음 퍼포먼스', shopId: 'p1', shopName: 'PARTNERS 타이어 강서점', date: day(-2), time: '11:00' });
  RQ(2, 'demo0member01', 'value', .8, { carName: name(9), status: 'doing' });
  RQ(3, 'demo0member03', 'benefit', 1.5, { carName: name(10), itemName: '배터리 무료 진단' });
  RQ(4, 'demo0member04', 'care', 3, { carName: name(11), shopId: 'p2', shopName: 'PARTNERS EV케어 마곡점', date: day(-4), time: '14:00', status: 'booked' });
  RQ(5, 'demo0member01', 'tire', 20, { carName: name(9), itemName: '전기차 전용 사계절', status: 'done', reply: '교체를 마쳤습니다' });
  // 회원 혜택·제휴 매장: 고객 화면(MEMBERS 예시)과 같은 목록을 쓴다
  for (const x of catalog()) { const { id: cid, ...rest } = x; D[`memberCatalog/${cid}`] = rest; }
  D[`bookingSlots/${day(0)}`] = { taken: ['14:00'] }; D[`bookingOwners/${day(0)}`] = { '14:00': 'demo0lead0000000003' };
  D[`bookingSlots/${vd}`] = { taken: ['10:00', '15:00'] };
  const C = (n, who, stage, x) => { D[`customers/demo0cust${p2(n)}`] = { name: who, phone: tel(n === 7 ? 9 : n), stage, stageAt: Date.now() - n * 3 * DAY, source: ['유튜브', '카카오톡', '홈페이지', '소개'][n % 4], vehicleIds: [], leadIds: [], owner: '한도윤', nextAt: '', memo: '', createdAt: ago(n * 3 + 5), updatedAt: ago(n), log: [{ at: Date.now() - n * 3 * DAY, by, text: '첫 상담을 했습니다', kind: 'talk', method: '전화' }], ...x }; };
  C(1, '김서준', 'new', { model: 'Model 3', budget: 4500, purpose: '첫 테슬라', vehicleIds: [id(0)], leadIds: ['demo0lead0000000001'], timing: '1개월 이내' });
  C(2, '이하은', 'talk', { model: 'Model Y', budget: 5000, purpose: '가족용', vehicleIds: [id(1)], leadIds: ['demo0lead0000000002'], nextAt: day(0) });
  C(3, '박지호', 'visit', { model: 'Model 3', budget: 4400, purpose: '출퇴근', vehicleIds: [id(0)], leadIds: ['demo0lead0000000003'] });
  C(4, '최유나', 'recommend', { model: 'Model Y', budget: 4000, purpose: '첫 테슬라', vehicleIds: [id(4)], leadIds: ['demo0lead0000000004'] });
  C(5, '조은비', 'deal', { phone: tel(10), model: 'Model X', budget: 9500, purpose: '가족용', vehicleIds: [id(3)] });
  C(6, '서도현', 'review', { phone: tel(11), model: 'Model S', budget: 9000, purpose: '퍼포먼스', vehicleIds: [id(2)] });
  C(7, '한지우', 'delivered', { model: 'Model Y', vehicleIds: [id(8)], leadIds: ['demo0lead0000000009'] });
  D['proposals/demo0proposal0001'] = { active: true, title: '가족을 위한 추천', message: '말씀해 주신 예산과 용도에 맞춰 골랐습니다.\n고객에게는 이런 화면이 전달됩니다.', items: [{ vid: id(1), reason: '트렁크가 넓고 장거리에도 여유가 있습니다.', order: 0 }, { vid: id(4), reason: '예산을 아끼고 싶을 때 알맞습니다.', order: 1 }, { vid: id(0), reason: '세단도 괜찮다면 배터리 상태가 가장 좋습니다.', order: 2 }], mainId: id(1), expiresAt: null, createdAt: ago(2), updatedAt: ago(2) };
  D['proposalNotes/demo0proposal0001'] = { customerId: 'demo0cust02', memo: '가족용 3대 추천', sentAt: Date.now() - DAY };
}

function biz(D) {
  const M = [['ask', 'Model 3', 'Long Range AWD', 2024, 20000, 4450], ['ask', 'Model 3', 'Long Range AWD', 2024, 15000, 4720], ['ask', 'Model 3', 'Long Range AWD', 2023, 28000, 4180], ['ask', 'Model Y', 'Long Range AWD', 2023, 38000, 4750], ['ask', 'Model Y', 'Long Range AWD', 2022, 45000, 4490], ['ask', 'Model Y', 'Long Range AWD', 2023, 50000, 4590], ['deal', 'Model 3', 'Long Range AWD', 2022, 39000, 3830], ['deal', 'Model 3', 'Long Range AWD', 2022, 44000, 3760], ['deal', 'Model 3', 'Long Range AWD', 2021, 36000, 3690], ['deal', 'Model Y', 'Performance', 2022, 58000, 4230], ['deal', 'Model Y', 'Long Range AWD', 2022, 46000, 4300], ['deal', 'Model Y', 'Long Range AWD', 2022, 52000, 4190], ['new', 'Model 3', 'Long Range AWD', 2026, 0, 5990], ['new', 'Model Y', 'RWD', 2026, 0, 5290], ['ask', 'Model S', 'Plaid', 2023, 30000, 9100], ['ask', 'Model S', 'Plaid', 2022, 42000, 8650], ['ask', 'Model X', 'AWD', 2023, 36000, 9600]];
  for (let r = 0; r < 4; r++) M.forEach(([kind, model, trim, year, km, price], i) => { D[`marketListings/demo0mk${r}${p2(i)}`] = { kind, date: day(5 + i + r * 32), model, trim, year, km: km + r * 900, price: price + (kind === 'new' ? 0 : r * 35 + (i % 3) * 10), source: '엔카', url: '', note: '', createdAt: ago(5 + i) }; });
  D['appSettings/purchaseStrategy'] = { maxBuy: 6000, fund: 60000, minProfit: 200, minRoi: 5, reserve: 50, fee: 30, delivery: 20, refurb: 50, targetDays: 45 };
  const A = (n, x) => { D[`auctionListings/demo0auc${p2(n)}`] = { source: '기타', extId: `예시-${n}`, url: '', state: 'new', via: '직접 입력', collectedAt: day(1), accident: 'none', flood: 'none', total: 'none', hw: 'HW3', region: '경기', createdAt: ago(1), updatedAt: ago(1), ...x }; };
  const end = h => { const d = new Date(Date.now() + h * 36e5); return `${iso(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  A(1, { model: 'Model 3', trim: 'Long Range AWD', year: 2022, km: 38000, buyPrice: 3250, soh: 94, color: '화이트', endAt: end(9) });
  A(2, { model: 'Model Y', trim: 'Long Range AWD', year: 2022, km: 48000, buyPrice: 3700, soh: 93, color: '블랙', endAt: end(30), state: 'watch' });
  A(3, { model: 'Model 3', trim: 'Long Range AWD', year: 2021, km: 52000, buyPrice: 3550, soh: 90, accident: 'minor', color: '블루', endAt: end(54) });
  A(4, { model: 'Model S', trim: 'Long Range', year: 2021, km: 70000, buyPrice: 5600, accident: 'unknown', flood: 'unknown', total: 'unknown', hw: 'unknown', endAt: end(70) });
  A(5, { model: 'Model Y', trim: 'Performance', year: 2021, km: 80000, buyPrice: 3600, flood: 'yes', endAt: end(20) });
  A(6, { model: 'Model Y', trim: 'Performance', year: 2022, km: 57000, buyPrice: 3780, state: 'bought', result: { bought: 'yes', price: 3780, date: day(34), vehicleId: id(8), why: '상태가 좋고 예상 이익이 목표를 넘음' }, snapshot: { at: day(36), score: 82, verdict: 'buy', cap: 3850, sale: 4200, cost: 100, profit: 320 } });
  D['collectionLogs/demo0log01'] = { source: 'CSV', ok: 5, fail: 1, at: ago(1), by };
  const I = (n, section, x) => { D[`insights/demo0ins${p2(n)}`] = { section, kind: 'hypothesis', title: '', body: '', series: '', unit: '%', order: n, createdAt: ago(9), updatedAt: ago(9), ...x }; };
  I(1, 'segments', { title: '고객층', body: '30~40대가 4명 중 3명이에요. 가족용 문의가 가장 많아요.', series: '30대:40, 40대:35, 50대:25' });
  I(2, 'psychology', { title: '구매를 망설이는 이유', body: '배터리 걱정이 가장 커요. 상세 화면 첫 줄에 배터리 수치를 두는 이유예요.', series: '배터리:45, 가격:30, 사고 이력:25' });
  I(3, 'models', { title: '모델별 관심', body: 'Model Y 관심이 절반을 넘어요. 매입 때 Model Y를 먼저 봐요.', series: 'Model Y:55, Model 3:35, Model S:6, Model X:4' });
  I(4, 'funnel', { title: '전환 가설', body: '영상에서 차량 상세로 이어지는 흐름을 확인합니다.' });
  I(5, 'strategy', { title: '마케팅 전략', body: '주 1회 매물 영상을 올립니다.' });
  // 월간 자동 조사(v5.110) 검토 대기 예시: 숫자·출처는 화면 확인용 가짜 값(example.com)
  const R = ago(3), RU = 'https://example.com/demo-report';
  D['insights/demo0dr01'] = { section: 'models', kind: 'external', title: '예시: 중고 테슬라 이전등록 (지난달)', body: '예시 자료입니다. 중고 테슬라 이전등록이 전월보다 늘었어요.\nModel Y가 절반을 넘어요.', series: 'Model Y:812, Model 3:540, Model S:41, Model X:22', unit: '대', period: '지난달', sample: '국내 중고 테슬라 이전등록(예시)', source: '예시 기관', asOf: '2026-12-12', url: RU, cites: [{ url: RU, title: '예시 보도', q: 'Model Y 812대, Model 3 540대' }], replaces: 'demo0ins03', draft: true, auto: true, createdAt: R, updatedAt: R };
  D['insights/demo0dr02'] = { section: 'strategy', kind: 'hypothesis', ai: true, title: '예시: 이번 달 수요 정리', body: 'Model Y 수요가 가장 커요.\n이번 달은 Model Y 매입 후보를 먼저 봅니다.', draft: true, auto: true, createdAt: R, updatedAt: R };
  D['appSettings/demandResearch'] = { at: Date.now() - 3 * 864e5, month: '', by: 'auto', added: 2, dropped: [{ title: '예시: 출처 없는 연령 통계', why: '출처 인용 없음' }], searches: 9, won: 740, running: 0, err: '' };
  // 이용 기록: 방문, 조회, 관심, 상담 클릭, 접수
  let k = 0; const E = (t, n, d, x = {}) => { D[`events/demo0ev${String(k++).padStart(4, '0')}`] = { t, sid: `demosid${n}`, at: ago(d), dev: n % 3 ? 'm' : 'pc', src: SRC[n % 4], vid: `demovis${n % 37}`, ...x }; };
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
  // 오늘 방문(업무앱 HOME '고객 유입'): 하루 동안 고르게, 몇 명은 30분 안
  for (let n = 81; n <= 104; n++) {
    const d = n > 100 ? (n - 100) * .004 : (n - 80) * .018, c = [0, 1, 4, 2, 5][n % 5], v = id(c);
    E('visit', n, d, { page: 'home', dev: 'm' }); E('home', n, d, { page: 'home', dev: 'm' }); if (n % 3) E('view', n, d, { page: 'car', v, dev: 'm' }); if (n % 7 === 0) E('wish', n, d, { page: 'car', v, dev: 'm' });
  }
  // 다시 찾은 방문, 차량 상세 섹션 체류(이탈 분석), 결과 없는 검색, 오늘의 상담 버튼·구매 슬라이드
  for (let n = 1; n <= 46; n++) {
    const d = n % 7 + .2, v = id([0, 1, 4, 2, 5][n % 5]), last = 2 + (n * 3) % 8;
    E('sec', n, d, { page: 'dw.' + Array.from({ length: last }, (_, i) => 4 + ((n + i * 7) % 15)).join('.'), n: last, v });
    for (const k of ['why', 'opts', 'price', 'video', 'check', 'hist', 'docs', 'spec'].slice(0, last - 1)) E('sec', n, d, { page: 'car:' + k, v });
  }
  [[2, 'Model X', '0-5000'], [3, 'Model S', '0-6000'], [5, 'Model Y', '0-3500']].forEach(([d, model, price], i) => E('empty', 200 + i, d + .4, { page: 'buy', n: 0, q: { model, price } }));
  [[.05, 'tel'], [.12, 'kakao'], [.3, 'tel']].forEach(([d, t], i) => E(t, 90 + i, d, { page: 'car', v: id(i), dev: 'm' }));
  [.08, .5].forEach((d, i) => E('cta', 95 + i, d, { page: 'purchase_slider_complete', v: id(i * 4), dev: 'm' }));
  // 많이 묻는 질문: ASK에서 고객이 직접 쓴 질문(서버가 월별로 모으는 문서와 같은 모양)
  const M0 = iso(Date.now() + 9 * 36e5).slice(0, 7).replace('-', ''), A2 = [
    ['완충하면 실제로 몇 km 가나요', 14, 0], ['배터리 교체한 적 있나요', 11, 1], ['겨울에 주행거리 많이 줄어드나요', 9, 0], ['가격 조금 조정 가능한가요', 9, 4], ['FSD 옮겨 갈 수 있나요', 8, 2],
    ['할부 월 납입금이 얼마인가요', 7, 1], ['사고 이력 자세히 볼 수 있나요', 6, 5], ['집 충전기 없이 타도 괜찮을까요', 6, 0], ['보증 기간 얼마나 남았나요', 5, 1], ['시승 가능한가요', 5, 4],
    ['타이어 교체 시기가 언제인가요', 4, 0], ['탁송비 얼마인가요', 4, 2], ['HW4인가요', 3, 2], ['내 차 팔고 바꿀 수 있나요', 3, 1], ['실내 냄새 없나요', 2, 6]];
  D[`insights/faqAsk-${M0}`] = { qs: Object.fromEntries(A2.map(([q, n, c], i) => [`q${i}`, { q, n, car: id(c), at: ago(i * .7 + .1) }])), updatedAt: ago(.1) };
  // 대표 프로필(업무앱 운영관리 > 대표 프로필의 24개 항목)
  D['representativeProfiles/private'] = { visible: ['name', 'title', 'photoPath', 'teslaYears', 'teslaSales', 'intro', 'greeting', 'sales', 'aftercare'], fields: {
    name: '한도윤', title: '대표', phone: '010-0000-0000', photoPath: 'site/dealer_demo.jpg', mascotPath: 'site/dealer_demo.jpg', usedCarYears: 15, teslaYears: 12, specialty: '테슬라 전 모델 매입·판매, 배터리 진단',
    totalSales: 1240, teslaSales: 860, intro: '테슬라만 12년째 사고팔고 있습니다.\n제가 직접 확인한 차만 소개합니다.', greeting: '처음 테슬라를 사시는 분도 편하게 물어보세요.\n아쉬운 점부터 먼저 말씀드릴게요.',
    acquisition: '사고·침수·배터리 이상이 있는 차는 매입하지 않습니다.', recommendation: '예산과 타는 거리를 먼저 듣고, 꼭 필요한 옵션만 권합니다.', sales: '확인한 값만 말하고, 확인하지 못한 것은 미확인으로 알려 드립니다.',
    consultation: '전화 한 통이면 사진과 배터리 수치를 바로 보내 드립니다.', aftercare: '인도 후 1년 동안 타이어·배터리 상태를 함께 챙깁니다.',
    tone: '짧고 친절하게, 존댓말', values: '정직, 투명한 정보', prefer: '직접 확인했어요, 수치로 보여 드릴게요', avoid: '무조건, 최고, 추천',
    youtube: 'https://www.youtube.com/@demo', instagram: 'https://www.instagram.com/demo', otherSns: 'https://blog.naver.com/demo' }, updatedAt: ago(3) };
  // 고객 알림 발송 기록(입고·가격 인하)
  [['stock', '010-****-0008', 'Model 3 입고 안내', 'sent', .6], ['price', '010-****-0022', 'Model 3 Performance 140만원 인하', 'sent', 1.2], ['price', '010-****-0024', 'Model 3 Performance 140만원 인하', 'sent', 1.2], ['stock', '010-****-0007', 'Model Y 입고 안내', 'sent', 3]]
    .forEach(([kind, to, line, status, d], i) => { D[`notifyLogs/demo0nl${i}`] = { kind, to, text: `[PARTNERS]\n${line}`, status, at: ago(d) }; });
  D['users/demo'] = { role: 'admin', active: true, name: by };
  ['임대료', '광고비'].forEach((note, i) => { D[`expenses/demo0com0${i}`] = { vehicleId: '', category: '기타', amount: 80 + i * 40, date: day(10 + i), note, createdAt: ago(10) }; });
}
// PC HOME 운영 대시보드(v5.150) 예시: 서버 homeStats가 만드는 요약과 같은 모양(최근 120일, 정해진 규칙으로 만든 가짜 숫자) + SNS 채널 예시
function home(D) {
  const K = 9 * 3600e3, kd = ms => new Date(ms + K).toISOString().slice(0, 10), now = Date.now(), days = {}, yt = { days: {} }, live = CARS.map((c, n) => [id(n), c]).filter(([, c]) => c[12] !== 'sold');
  const r = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  let subs = 1180, views = 152000;
  for (let i = 119; i >= 0; i--) {
    const d = kd(now - i * DAY), wk = new Date(now - i * DAY + K).getUTCDay(), base = 38 + (119 - i) * 0.18 + (wk === 0 || wk === 6 ? 14 : 0), uv = Math.round(base * (0.8 + r(i) * 0.4) * (i === 0 ? new Date(now + K).getUTCHours() / 24 : 1));
    const hn = Array(24).fill(0); for (let k = 0; k < uv; k++) hn[Math.min(23, 9 + Math.floor(r(i * 31 + k) * 13))]++;
    const cars = {}; live.forEach(([vid, c], n) => { const w = [9, 6, 3, 2, 5, 4, 2, 1][n] || 1, v = Math.round(uv * w / 30 * (0.6 + r(i * 7 + n) * 0.8)); if (v) cars[vid] = [v, Math.round(v * 0.12 * r(i + n))]; });
    const yv = Math.round(uv * 0.22), iv = Math.round(uv * 0.12), nv = Math.round(uv * 0.62);
    days[d] = { uv, nv, rv: uv - nv, hn, views: Object.values(cars).reduce((a, x) => a + x[0], 0), wish: Object.values(cars).reduce((a, x) => a + x[1], 0), lead: Math.round(uv / 22), consult: Math.round(uv / 30), visit: Math.round(uv / 60), cars, cmp: {},
      src: { youtube: yv, instagram: iv, naver: Math.round(uv * 0.16), google: Math.round(uv * 0.07), kakao: Math.round(uv * 0.14), other: Math.round(uv * 0.04), direct: Math.max(0, uv - yv - iv - Math.round(uv * 0.41)) } };
    subs += Math.round(r(i + 3) * 6); views += Math.round(900 + r(i + 9) * 1400 + (wk === 6 ? 900 : 0));
    if (i <= 60) yt.days[d] = { f: subs, v: views, w: null, r: null, e: null, m: 86 };
  }
  yt.recent = [['Model Y 롱레인지 실차 리뷰', 2, 4210], ['Model 3 하이랜드 출고 전 점검', 6, 2870], ['테슬라 중고 고를 때 배터리 보는 법', 11, 9120], ['Model S 플래드 시승기', 17, 3560]].map(([title, d, v], i) => ({ id: `demo0yt${i}`, kind: 'video', title, thumb: '', at: now - d * DAY, views: v, likes: Math.round(v / 30), comments: Math.round(v / 200) }));
  const today = kd(now), at = now - 12 * 60e3;
  D['homeStats/summary'] = { v: 1, since: kd(now - 119 * DAY), at, days, sns: { youtube_main: yt }, more: false,
    uniq: { day: today, w7: { uv: 268, nv: 181, rv: 87, puv: 241 }, w30: { uv: 1043, nv: 702, rv: 341, puv: 918 }, w90: { uv: 2690, nv: 1876, rv: 814, puv: 2104 } },
    brief: { day: today, at: now - 3 * 3600e3, src: 'ai', text: '어제 홈페이지 방문자는 46명으로 지난 7일 평균과 비슷했고, YouTube에서 10명이 들어왔습니다. 최근 7일 가장 많이 본 차량은 Model 3 Long Range AWD입니다. 오늘은 미응답 문의 2건과 방문 예약 1건을 먼저 확인해 주세요.', why: '', facts: {} } };
  D['snsAccounts/youtube_main'] = { platform: 'youtube', role: 'main', name: 'PARTNERS 테슬라', handle: '@partners-demo', avatar: '', state: 'connected', extId: 'demo-channel', followers: subs, media: 86, views, lastSync: now - 2 * 3600e3, videoSync: { at: now - 2 * 3600e3 } };
  D['contentPublish/demo0p1_youtube'] = { pid: 'demo0p1', platform: 'youtube', mode: 'api', state: 'scheduled', at: { $ms: now + 5 * 3600e3 } };
}
export function seed() { const D = {}; cars(D); site(D); people(D); biz(D); home(D); return D; }
// 시세 차트 예시: 시장분석 서버가 날마다 쌓는 기록과 같은 모양(최근 1년, 사흘 간격). 외부 시세를 부르지 않는다
export function marketSnap() {
  // 모델: [대표 시세, {등급: 시세}, 예시 매물 수]. 매물은 고정 씨앗으로 만들어 열 때마다 같은 목록이 나온다
  const base = { 'Model 3': [3950, { 'Long Range AWD': 4420, RWD: 3420, Performance: 3880 }, 70], 'Model Y': [4380, { 'Long Range AWD': 4750, RWD: 3870, Performance: 4300 }, 90], 'Model S': [6900, { Plaid: 8800, 'Long Range': 6300 }, 12], 'Model X': [8600, { AWD: 9300, Plaid: 10800 }, 10], Cybertruck: [18900, { 'Cyberbeast': 18900 }, 1] };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const REG = ['서울', '경기', '인천', '부산', '대구', '대전', '광주'], at = Date.now() - 36e5, prevAt = at - 3 * DAY, items = [];
  const st = L => { const s = L.map(x => x.price).sort((a, b) => a - b), q = f => s[Math.floor((s.length - 1) * f)]; return s.length ? { n: s.length, med: q(.5), q1: q(.25), q3: q(.75), min: s[0], max: s.at(-1) } : null; };
  let id = 41000000;
  for (const [m, [, T, n]] of Object.entries(base)) for (let i = 0; i < n; i++) {
    const [t, v] = Object.entries(T)[i % Object.keys(T).length], year = 2020 + Math.floor(rnd() * 5), km = Math.round((2025 - year) * (9000 + rnd() * 9000) / 100) * 100;
    const price = Math.round(v * (1 - (2024 - year) * .07) * (0.92 + rnd() * .16) / 10) * 10, first = rnd() < .12 ? at : at - Math.round(5 + rnd() * 60) * DAY;
    const cut = rnd() < .18 ? price + Math.round(50 + rnd() * 250) : null;
    items.push({ provider: 'demo', id: String(id++), model: m, trim: t, gen: year >= 2024 && m === 'Model 3' ? '하이랜드' : '', year, month: 1 + Math.floor(rnd() * 12), km, price, prevPrice: cut, region: REG[Math.floor(rnd() * REG.length)], source: '엔카', url: '', first, firstPrice: cut || price, last: at, active: true,
      priceOdd: rnd() < .02, deal: rnd() < .03 ? 'lease' : '', hist: cut ? [{ at: first, p: cut }, { at: at - Math.round(rnd() * 3) * DAY, p: price }] : [{ at: first, p: price }] });
  }
  for (let i = 0; i < 6; i++) Object.assign(items[i * 17], { active: false, goneAt: at - i * DAY });
  const daily = [], ok = items.filter(x => x.active && !x.priceOdd && !x.deal);
  for (let d = 363; d >= 0; d -= 3) {
    const k = d / 365, w = Math.sin(d / 23) * .012, f = 1 + k * .09 + w, sc = L => { const s = st(L); return s && { ...s, med: Math.round(s.med * f), q1: Math.round(s.q1 * f), q3: Math.round(s.q3 * f), min: Math.round(s.min * f), max: Math.round(s.max * f) }; };
    const row = { day: day(d), got: ok.length - (d % 5), added: 2 + (d % 4), cut: 1 + (d % 3), gone: d % 3, all: sc(ok), models: {}, trims: {} };
    for (const [m, [, T]] of Object.entries(base)) { const L = ok.filter(x => x.model === m); if (L.length) row.models[m] = sc(L); for (const t of Object.keys(T)) { const LT = L.filter(x => x.trim === t); if (LT.length) row.trims[`${m}|${t}`] = sc(LT); } }
    daily.push(row);
  }
  const active = items.filter(x => x.active).length;
  return { provider: 'demo', source: '예시', providerName: '예시 자료', at, prevAt, items, daily, empty: false, complete: true, total: active, stored: { count: items.length, active, firstAt: at - 363 * DAY, retainDays: 180 } };
}
