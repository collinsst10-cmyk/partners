// 예시 미리보기의 MEMBERS 회원 자료. 모두 지어낸 값이며 실제 회원·차량·시세와 관계가 없다. 저장하지 않고 이 탭에서만 쓴다.
// 차량은 예시 매물(demo-data.js)의 판매 완료 차량 번호를 쓴다. 날짜는 여는 날을 기준으로 만든다.
const DAY = 864e5, p2 = n => String(n).padStart(2, '0');
const day = d => { const t = new Date(Date.now() + d * DAY); return `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`; };
const sec = d => ({ seconds: Math.floor((Date.now() - d * DAY) / 1000) });

export const user = { uid: 'demo-member', phone: '01000000000' };
export const doc = () => ({
  name: '예시 회원', memberNo: 'PC-0001', status: 'verified', verifiedAt: { seconds: Math.floor((Date.now() - 300 * DAY) / 1000) }, refCode: 'demo0ref', notify: false,
  cars: [
    { id: 'demo0car09', name: 'Model 3 Long Range AWD', model: 'Model 3', trim: 'Long Range AWD', year: 2022, km: 39000, price: 3830, stockNo: '예시-0003',
      purchasedAt: day(-300), deliveredAt: day(-296), tire: { front: '235/45R18', rear: '235/45R18', at: day(-296) }, battery: { soh: 93, at: day(-296), method: '진단기 측정(예시)' },
      warranty: '배터리 2030년 7월까지(예시)', tradeEst: 3300,
      next: [{ t: '타이어 위치 교환', due: day(9), from: day(-170) }, { t: '에어컨 필터 교체', due: day(40), from: day(-300) }],
      value: { price: 3420, at: day(-3), source: '예시 시세', hist: [[day(-300), 3830], [day(-210), 3700], [day(-120), 3580], [day(-3), 3420]] } },
    { id: 'demo0car10', name: 'Model Y Long Range AWD', model: 'Model Y', trim: 'Long Range AWD', year: 2022, km: 46800, price: 4300, stockNo: '예시-0002',
      purchasedAt: day(-60), deliveredAt: day(-57), tire: { front: '255/45R19', rear: '255/45R19', at: day(-57) }, next: [{ t: '배터리 점검', due: day(120), from: day(-60) }] },
  ],
  docs: [{ name: '자동차 등록증(예시)', carId: 'demo0car09', path: '', at: day(-296) }, { name: '성능·상태 점검 기록부(예시)', carId: 'demo0car09', path: '', at: day(-300) }],
});
export const care = () => [
  { id: 'c1', carId: 'demo0car09', kind: 'rotation', date: day(-170), km: 47200, note: '앞뒤 위치 교환, 공기압 조정' },
  { id: 'c2', carId: 'demo0car09', kind: 'battery', date: day(-120), soh: 93, note: '셀 편차 정상 범위' },
  { id: 'c3', carId: 'demo0car09', kind: 'filter', date: day(-90), km: 49800 },
  { id: 'c4', carId: 'demo0car09', kind: 'battery', date: day(-296), soh: 93 },
];
export const catalog = () => [
  { id: 'config', sellText: '내 차를 팔 때 회원 우대가로 대표가 직접 매입해요', referOn: true, referText: '소개한 분이 계약하면 감사 혜택을 드려요.' },
  { id: 't1', kind: 'tire', on: true, brand: '예시 타이어', name: '전기차 전용 사계절', size: '235/45R18', price: 260000, memberPrice: 219000 },
  { id: 't2', kind: 'tire', on: true, brand: '예시 타이어', name: '저소음 퍼포먼스', size: '235/45R18', price: 310000, memberPrice: 268000 },
  { id: 't3', kind: 'tire', on: true, brand: '예시 타이어', name: 'SUV 전용 사계절', size: '255/45R19', price: 340000, memberPrice: 289000 },
  // 혜택 예시: 대표가 내용을 정하기 전 보여 주기용(사용자 2026-12-16 '있다고 가정하고 보여줘'). 정비 시설 없이 판매 업체가 직접 해 줄 수 있는 것만. 실제 회원에게는 업무앱에서 켠 것만 보인다
  { id: 'b3', kind: 'benefit', on: true, name: '대차 우대', desc: '다음 차로 바꿀 때', req: true },
  { id: 'b2', kind: 'benefit', on: true, name: '내 차 시세 확인', desc: '대표가 직접 알려 드려요', req: true },
  { id: 'b1', kind: 'benefit', on: true, name: '입고 먼저 안내', desc: '원하는 차가 들어오면 먼저', req: true },
  { id: 's1', kind: 'service', on: true, cat: 'wash', name: '출장 세차', desc: '예시 제휴 업체', price: 50000, memberPrice: 40000 },
  { id: 's2', kind: 'service', on: true, cat: 'coat', name: '유리막 코팅', desc: '예시 제휴 업체', price: 600000, memberPrice: 480000 },
];
const reqs = [
  { id: 'r1', kind: 'tire', itemName: '전기차 전용 사계절', at: sec(20), status: 'done', reply: '교체를 마쳤습니다(예시)' },
  { id: 'r2', kind: 'value', at: sec(5), status: 'doing' },
];
export const requests = () => reqs.slice();
export const addRequest = r => { reqs.unshift({ ...r, id: 'r' + (reqs.length + 1), at: sec(0), status: 'new' }); };
