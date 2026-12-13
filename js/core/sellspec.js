// 내 차 판매(매입 견적) 선택지. 모델·연식에 맞는 것만 보여 준다.
// 연식 구간은 국내 출고 기준 근사치다(정확한 경계 연식은 미확인). 고칠 때는 이 파일만 바꾼다.
export const SELL_MODELS = [['Model S', 'S', 2017], ['Model 3', '3', 2019], ['Model X', 'X', 2017], ['Model Y', 'Y', 2021]];
export const KM = ['3만 이하', '3~6만', '6~10만', '10~15만', '15만 이상'];
export const UNKNOWN = '모름';
const END = 9999;
// [트림, 처음 연식, 마지막 연식]
const TRIMS = {
  'Model S': [['75D', 2017, 2019], ['90D', 2017, 2017], ['100D', 2017, 2019], ['P100D', 2017, 2019], ['Long Range', 2019, 2021], ['Performance', 2019, 2021], ['AWD', 2022, END], ['Plaid', 2022, END]],
  'Model 3': [['Standard Range Plus', 2019, 2021], ['RWD', 2021, END], ['Long Range RWD', 2025, END], ['Long Range AWD', 2019, END], ['Performance', 2019, END]],
  'Model X': [['75D', 2017, 2018], ['100D', 2017, 2019], ['P100D', 2017, 2019], ['Long Range', 2019, 2021], ['Performance', 2019, 2021], ['AWD', 2022, END], ['Plaid', 2022, END]],
  'Model Y': [['RWD', 2023, END], ['Long Range RWD', 2025, END], ['Long Range AWD', 2021, END], ['Performance', 2021, END]],
};
const start = m => SELL_MODELS.find(x => x[0] === m)?.[2] || 2017;
export const yearsFor = m => { const n = new Date().getFullYear(); return m ? Array.from({ length: n - start(m) + 1 }, (_, i) => String(n - i)) : []; };
export const trimsFor = (m, y) => { const t = TRIMS[m] || [], yy = +y; return [...t.filter(([, a, b]) => !yy || (yy >= a && yy <= b)).map(x => x[0]), UNKNOWN]; };
const hwFor = (m, y) => { const n = +y; if (!n) return []; return n <= 2017 ? ['HW2.0', 'HW2.5'] : n === 2018 ? ['HW2.5'] : n === 2019 ? ['HW2.5', 'HW3'] : n <= 2022 ? ['HW3'] : n <= 2024 ? ['HW3', 'HW4'] : ['HW4']; };
// 외장·내장 색(칩 색은 화면 표시용 근사치)
const EXT = [['펄 화이트', '#ECECE8'], ['솔리드 블랙', '#111214'], ['딥 블루', '#1F3A6B'], ['미드나잇 실버', '#4B4F55', 0, 2023], ['레드 멀티코트', '#9E1620', 0, 2023], ['실버 메탈릭', '#B9BDC3', 0, 2019, 'SX'], ['오브시디언 블랙', '#1C1C21', 0, 2019, 'SX'], ['스텔스 그레이', '#5A5D62', 2023], ['울트라 레드', '#C3121F', 2023], ['퀵실버', '#9C9FA4', 2024]];
const INT = [['블랙', '#1A1A1B'], ['화이트', '#E6E4DF'], ['크림', '#D7CBB2', 0, END, 'SX']];
const letter = m => (m || '').slice(6);
const colors = (L, m, y) => L.filter(([, , a = 0, b = END, only]) => (!only || only.includes(letter(m))) && (!+y || (+y >= a && +y <= b))).map(([n, c]) => [n, c]);
const seats = m => ({ 'Model Y': ['5인승', '7인승'], 'Model X': ['5인승', '6인승', '7인승'] }[m] || []);
const extras = m => ['PPF', '썬팅', '블랙박스', '홈 충전기', '매트·트레이', ...(['Model X', 'Model Y'].includes(m) ? ['견인 고리'] : [])];

// 상세 정보. t: one 단일, many 복수(solo는 혼자만 고를 수 있는 값), color 컬러칩, num 숫자, month 년월, date 날짜, area 글
// o(m, y)가 빈 목록이면 그 항목은 숨긴다(예: Model 3 시트 구성)
export const GROUPS = [
  ['spec', '기본 제원', [{ k: 'reg', t: 'month', l: '최초 등록일' }, { k: 'odo', t: 'num', l: '정확한 주행거리', u: 'km', max: 7 }]],
  ['sw', '소프트웨어', [{ k: 'ap', t: 'one', l: '주행 보조', o: () => ['기본 AP', 'EAP', 'FSD', UNKNOWN] }]],
  ['hw', '하드웨어', [{ k: 'hw', t: 'one', l: 'HW 버전', o: (m, y) => hwFor(m, y).length ? [...hwFor(m, y), UNKNOWN] : [] }]],
  ['color', '색상', [{ k: 'ext', t: 'color', l: '외장', o: (m, y) => colors(EXT, m, y) }, { k: 'int', t: 'color', l: '내장', o: (m, y) => colors(INT, m, y) }]],
  ['acc', '사고 이력', [{ k: 'acc', t: 'many', l: '해당 항목 모두', o: () => ['무사고', '교환', '판금', '도색', '사고 수리', UNKNOWN], solo: ['무사고', UNKNOWN] }]],
  ['bat', '배터리', [{ k: 'soh', t: 'num', l: 'SOH', u: '%', max: 3 }, { k: 'sohAt', t: 'date', l: '진단일' }, { k: 'batRep', t: 'one', l: '교체 이력', o: () => ['없음', '교체함', UNKNOWN] }]],
  ['war', '보증', [{ k: 'wGen', t: 'one', l: '일반 보증', o: () => ['남음', '만료', UNKNOWN] }, { k: 'wBat', t: 'one', l: '배터리 보증', o: () => ['남음', '만료', UNKNOWN] }]],
  ['own', '소유 이력', [{ k: 'owners', t: 'one', l: '소유자', o: () => ['1인 소유', '2인', '3인 이상', UNKNOWN] }, { k: 'use', t: 'one', l: '용도', o: () => ['자가용', '렌트·리스', '법인', UNKNOWN] }]],
  ['care', '관리 상태', [{ k: 'tire', t: 'one', l: '타이어', o: () => ['양호', '최근 교체', '교체 필요'] }, { k: 'svc', t: 'one', l: '정비', o: () => ['정기 점검', '수리 필요', UNKNOWN] }, { k: 'body', t: 'one', l: '외관 손상', o: () => ['없음', '작은 흠집', '수리 필요'] }]],
  ['opt', '추가 옵션', [{ k: 'wheel', t: 'one', l: '휠', o: () => ['기본 휠', '옵션 휠', '사제 휠'] }, { k: 'seat', t: 'one', l: '시트 구성', o: m => seats(m) }, { k: 'extra', t: 'many', l: '기타 옵션', o: m => extras(m) }]],
  ['etc', '기타', [{ k: 'want', t: 'num', l: '희망 판매가', u: '만원', max: 5 }, { k: 'memo', t: 'area', l: '특이사항', max: 300 }]],
];
export const FIELDS = GROUPS.flatMap(g => g[2]);
export const MORE_KEYS = FIELDS.map(f => f.k);
const opts = (f, m, y) => (f.o ? f.o(m, y) : null);
export const visible = (f, m, y) => !f.o || opts(f, m, y).length > 0;
const valid = (f, v, m, y) => { const o = opts(f, m, y); if (!o) return true; const names = o.map(x => Array.isArray(x) ? x[0] : x); return Array.isArray(v) ? v.every(x => names.includes(x)) : names.includes(v); };
const filled = v => Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== '';
// 모델·연식이 바뀌면 맞지 않게 된 값만 지운다(나머지 입력은 그대로)
export function prune(more, m, y) {
  const o = {};
  for (const f of FIELDS) { const v = more?.[f.k]; if (filled(v) && visible(f, m, y) && valid(f, v, m, y)) o[f.k] = v; }
  return o;
}
export const countMore = more => FIELDS.filter(f => filled(more?.[f.k])).length;
export const groupCount = (g, more) => g[2].filter(f => filled(more?.[f.k])).length;
// 관리자·요약용 한 줄. 미입력 항목은 쓰지 않는다(미선택을 무사고·정상으로 판단하지 않음)
export const fmt = (f, v) => Array.isArray(v) ? v.join(', ') : f.u === 'km' ? `${Number(v).toLocaleString('ko-KR')}km` : f.u ? `${v}${f.u}` : String(v);
// 항목이 하나뿐인 묶음(사고 이력 등)은 값만 쓴다
export const moreRows = more => GROUPS.map(([, t, fs]) => [t, fs.filter(f => filled(more?.[f.k])).map(f => [fs.length > 1 ? f.l : '', fmt(f, more[f.k])])]).filter(x => x[1].length);
export const PURPOSE = { sell: '차량 판매', switch: '다른 테슬라로 교체', price: '내 차 가격 확인' };
export const TIMING = ['바로', '1개월 내', '3개월 내', '미정'];
// 고객에게 보이는 진행 상태(관리 화면의 상태 키를 그대로 쓴다)
export const CUSTOMER_STATUS = { new: '접수 완료', talk: '상담 중', inspect: '실차 확인', offer: '견적 제안', done: '매입 완료', hold: '보류', lost: '상담 종료' };
export const CLOSED = ['done', 'lost'];
// 같은 번호·같은 차량(모델·연식) 중복 접수를 서버가 막도록 문서 번호를 정한다
export const quoteId = (uid, model, year) => `${uid}_${letter(model)}${year}`;
