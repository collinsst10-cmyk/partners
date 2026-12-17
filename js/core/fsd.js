// 회원 NEWS: FSD 발전 과정(확인한 이정표)과 한국 FSD 현황. 2026-12-16 기준 웹에서 확인(출처는 docs/FEATURES.md 회원 NEWS).
// 새 이정표·소식은 서버(teslaNews 예약 함수)가 teslaNews/feed 에 더한다. 여기 날짜는 지어내지 않고 확인한 것만 둔다
import { demo } from './firebase.js';

export const BASE = [
  { d: '2020.10', v: 'v8', t: '첫 FSD 베타', x: '미국 일부 오너, 도심 주행 시작' },
  { d: '2021.07', v: 'v9', t: '카메라만으로 주행', x: '레이더 없이 카메라로만' },
  { d: '2022.11', v: 'v11', t: '도심·고속도로 하나로' },
  { d: '2024.01', v: 'v12', t: 'AI가 운전 전체를 학습', x: '사람 운전 영상으로 배우는 방식' },
  { d: '2024.11', v: 'v13', t: 'HW4 고해상도 · 주차까지' },
  { d: '2025.10', v: 'v14', t: '도착 위치 선택 · 긴급차량 대응' },
  { d: '2025.11', kr: true, t: '한국 출시 · 미국산 S·X', x: '사이버트럭 포함, HW4 차량' },
  { d: '2026.07', kr: true, t: '미국산 모델 3·Y도 사용', x: 'HW3 차량용 v14 Lite' },
  { d: '2026.11', v: 'v15', t: 'HW4부터 순차 배포' },
];
// 한국에서 FSD를 쓸 수 있는 차. 중국산 3·Y는 서버가 출처 2곳 이상에서 승인을 확인하면(feed.krcn) '사용 가능'으로 바뀐다
export const korea = feed => [
  { t: '미국산 모델 S·X', on: true, s: '2025.11~' },
  { t: '미국산 모델 3·Y', on: true, s: '2026.07~' },
  { t: '중국산 모델 3·Y', on: !!feed?.krcn, s: feed?.krcn ? '사용 가능' : '승인 대기' },
];
// 중국산 3·Y 승인 절차: 확인한 기본 단계 + 서버가 더한 단계(feed.kr.steps, 출처 2곳 이상). 현황 문장도 서버가 바꾼다(feed.kr.note)
export const KR_STEPS = [{ t: '특례 신청', d: '2026.10' }, { t: '보완 자료', d: '2026.12' }];
export const krSteps = feed => [...KR_STEPS, ...(feed?.kr?.steps || []).filter(x => !KR_STEPS.some(b => b.t === x.t))].sort((a, b) => a.d.localeCompare(b.d));
// 내 차 바로 확인(v4.33): 생산지(us·cn)와 모델(S·3·X·Y) → 결과. 중국산은 3·Y뿐이다
export function fit(org, mdl, feed) {
  if (!org || !mdl) return { st: 'ask' };
  const name = `${org === 'us' ? '미국산' : '중국산'} Model ${mdl}`;
  if (org === 'us') return 'SX'.includes(mdl) ? { st: 'on', name, since: '2025년 11월부터', note: 'HW4 차량부터 FSD(감독형)를 쓸 수 있어요.' }
    : { st: 'on', name, since: '2026년 7월부터', note: 'HW3 차량은 v14 Lite로 쓸 수 있어요.' };
  if (feed?.krcn) return { st: 'on', name, since: '국내 승인 완료', note: '업데이트 일정은 테슬라 앱 안내를 확인해 주세요.' };
  const steps = krSteps(feed);
  return { st: 'wait', name, steps, note: feed?.kr?.note || '국토부가 안전성 자료를 검토하고 있어요. 승인 시점은 아직 정해지지 않았어요.' };
}
// 소프트웨어 업데이트(v4.51): 확인한 것(2026-12-17, 출처 2곳 이상) + 서버가 더한 것(feed.sw). 글은 짧게: 제목 한 줄, 달라진 점 3줄 이내
export const SW_BASE = [
  { v: '2026.44.25', d: '2026.12.15', t: '홀리데이 업데이트', pts: ['후방 카메라가 계속 보여요', '글자를 아주 크게 볼 수 있어요', '휴대폰이 게임 조종기가 돼요'], cars: ['HW3', 'HW4'], own: '와이파이에 연결해 두면 순서대로 받아요', terms: [],
    sum: '해마다 연말에 나오는 큰 업데이트예요. 나라와 차량에 따라 들어오는 기능이 달라요.',
    more: [{ t: '후방 카메라', d: '모델 3·Y에서 사각지대 카메라를 켜도 후방 화면이 계속 보여요.' }, { t: '아주 큰 글자', d: '화면 글자 크기에 더 큰 단계가 생겼어요.' }, { t: '게임 조종기', d: '테슬라 앱을 차 안 게임의 무선 조종기로 써요.' }, { t: '산타 모드', d: '썰매에 로켓 효과가 생기고 주차 중엔 캐럴이 나와요.' }, { t: '목록 밀기', d: '내비 목록을 밀어서 즐겨찾기에 넣거나 지워요.' }] },
  { v: 'FSD v14.2 Lite', d: '2026.11', kr: true, t: '한국 HW3 차량에 배포', pts: ['합류·끼어들기에 더 자연스럽게', '괜한 감속이 줄었어요', '주차 상태에서 출발·후진'], cars: ['미국산 3·Y', 'HW3'], own: 'FSD를 쓰는 미국산 HW3 차량이 받아요',
    sum: '이전 세대 컴퓨터(HW3) 차량도 최신 FSD에 가깝게 달리도록 만든 버전이에요.',
    more: [{ t: '합류·진출', d: '고속도로에 들어가고 나갈 때 더 자연스럽게 움직여요.' }, { t: '보행자·신호등', d: '보행자와 신호에 더 잘 대응해요.' }, { t: '끼어들기', d: '끼어드는 차에 부드럽게 대응해요.' }, { t: '출발·후진', d: '주차된 상태에서 출발하고 후진도 해요.' }, { t: '속도 성향', d: '느긋함부터 서두름까지 네 가지 중에 골라요.' }], terms: [{ k: 'Lite', d: '이전 컴퓨터용 가벼운 버전' }, { k: 'HW3', d: '이전 세대 주행 컴퓨터' }] },
];
export const software = feed => [...(feed?.sw || []).filter(x => !SW_BASE.some(b => b.v === x.v)), ...SW_BASE].sort((a, b) => b.d.padEnd(10, '.99').localeCompare(a.d.padEnd(10, '.99'))).slice(0, 4);

// 발전 과정의 세 시기: 시작(~2022) · AI 전환(2024~2025.10) · 한국(2025.11~)
export const ERAS = [['시작', '2023'], ['AI가 운전을 배우다', '2025.11'], ['한국 상륙', '9999']];
export const eras = list => ERAS.map(([t, end], i) => { const from = i ? ERAS[i - 1][1] : '0', rows = list.filter(x => x.d >= from && x.d < end); return { t, kr: i === 2, rows, y: rows.length ? `${rows[0].d.slice(0, 4)}–${i === 2 ? '' : rows.at(-1).d.slice(0, 4)}` : '' }; }).filter(e => e.rows.length);

// 이정표 합치기: 서버가 더한 것 중 버전·날짜가 겹치지 않는 것만, 날짜순
export const timeline = feed => [...BASE, ...(feed?.tl || []).filter(x => !BASE.some(b => (x.v && b.v === x.v) || (b.d === x.d && b.t === x.t)))].sort((a, b) => a.d.localeCompare(b.d));

const DAY = 864e5;
const EX = () => ({ // 예시 미리보기 전용(2026-12 실제 소식을 짧게 옮긴 것). 저장하지 않는다
  items: [
    { id: 'e1', t: 'FSD v15 배포 시작', s: '미국 HW4 모델 Y부터 순차 배포. 주변을 더 실감 나게 보여 주는 화면이 더해졌어요.', pts: ['미국 HW4 모델 Y 고객부터 순서대로 받아요', '주변 차와 도로를 더 실감 나게 그려 줘요', 'HW3 차량은 v14 Lite 계열로 따로 업데이트돼요'], own: '한국은 미국산 차량부터 순서를 기다리면 돼요', tag: 'FSD', src: '예시', url: '', at: Date.now() - 25 * DAY },
    { id: 'e2', t: '중국산 3·Y FSD 보완 자료 제출', s: '테슬라코리아가 12월 7일 보완 자료를 냈어요. 승인 시점은 아직 정해지지 않았어요.', pts: ['10월 22일 특례 신청, 12월 7일 보완 자료 제출', '국토부가 안전성 실증 자료를 검토하고 있어요', '승인 시점은 아직 정해지지 않았어요'], own: '중국산 모델 3·Y 오너는 승인 소식을 기다리면 돼요', tag: '한국', src: '예시', url: '', at: Date.now() - 9 * DAY },
    { id: 'e3', t: 'HW3 차량용 v14.3 Lite', s: '구형 컴퓨터(HW3) 차량도 개선된 FSD를 받아요.', tag: '업데이트', src: '예시', url: '', at: Date.now() - 14 * DAY },
  ], tl: [], updatedAt: Date.now() });

export async function feed() {
  if (demo) return EX();
  const f = await (await import('./sellauth.js')).rt(), s = await f.getDoc(f.doc(f.db, 'teslaNews', 'feed'));
  return s.exists() ? s.data() : {};
}
