// 사진 촬영 구도. 고객 화면의 사진 분류(category)와 권장 노출 순서(rank)를 함께 정한다.
// cat 은 model.js 의 PHOTO_CATS 중 하나. 코드(키)는 저장되는 값이므로 바꾸지 않는다.
export const FLAW = '차량 상태 및 흠집';
export const SHOT_GROUPS = { ext: '외관', int: '실내', func: '수납·기능', cond: '차량 상태' };
export const SHOTS = {
  f45: { g: 'ext', label: '전면 45도', cat: '외관 전면', rank: 1 },
  r45: { g: 'ext', label: '후면 45도', cat: '외관 후면', rank: 2.1 },
  front: { g: 'ext', label: '정면', cat: '외관 전면', rank: 2 },
  rear: { g: 'ext', label: '후면', cat: '외관 후면', rank: 2.2 },
  left: { g: 'ext', label: '좌측면', cat: '외관 측면', rank: 2.3 },
  right: { g: 'ext', label: '우측면', cat: '외관 측면', rank: 2.4 },
  wheel: { g: 'ext', label: '휠·타이어', cat: '휠 및 타이어', rank: 7 },
  dash: { g: 'int', label: '운전석·대시보드', cat: '실내', rank: 3 },
  steer: { g: 'int', label: '스티어링 휠', cat: '실내', rank: 4 },
  display: { g: 'int', label: '센터 디스플레이', cat: '디스플레이', rank: 5 },
  seatf: { g: 'int', label: '앞좌석', cat: '실내', rank: 3.1 },
  seatr: { g: 'int', label: '뒷좌석', cat: '실내', rank: 3.2 },
  roof: { g: 'int', label: '글래스 루프', cat: '글라스 루프', rank: 4.1 },
  trunk: { g: 'func', label: '트렁크', cat: '트렁크', rank: 6 },
  frunk: { g: 'func', label: '프렁크', cat: '트렁크', rank: 6.1 },
  charge: { g: 'func', label: '충전 포트', cat: '주요 옵션', rank: 7.1 },
  option: { g: 'func', label: '주요 옵션·기능', cat: '주요 옵션', rank: 5.2 },
  battery: { g: 'func', label: '배터리·주행 화면', cat: '디스플레이', rank: 5.1 },
  scratch: { g: 'cond', label: '스크래치', cat: FLAW, rank: 8 },
  dent: { g: 'cond', label: '찍힘', cat: FLAW, rank: 8.1 },
  wheeldmg: { g: 'cond', label: '휠 손상', cat: FLAW, rank: 8.2 },
  intdmg: { g: 'cond', label: '실내 오염·손상', cat: FLAW, rank: 8.3 },
  seatdmg: { g: 'cond', label: '시트 상태', cat: FLAW, rank: 8.35 },
  flawetc: { g: 'cond', label: '기타 특이사항', cat: FLAW, rank: 8.4 },
  misc: { g: '', label: '기타 사진', cat: '기타', rank: 7.5 },
};
const CAT_RANK = { '외관 전면': 2, '외관 측면': 2.5, '외관 후면': 2.3, 실내: 4.5, 디스플레이: 5, '글라스 루프': 4.1, 트렁크: 6.2, '휠 및 타이어': 7, '주요 옵션': 5.3, [FLAW]: 8.5 };
export const shotOf = m => SHOTS[m?.shot] || null;
export const isFlaw = m => m.category === FLAW;
// 관리 화면의 네 분류(외관·실내·수납·기능·차량 상태). 구도가 없으면 고객 화면 분류로 정한다. '' 는 기타·미분류
const CAT_G = { '외관 전면': 'ext', '외관 측면': 'ext', '외관 후면': 'ext', '휠 및 타이어': 'ext', 실내: 'int', 디스플레이: 'int', '글라스 루프': 'int', 트렁크: 'func', '주요 옵션': 'func', [FLAW]: 'cond' };
export const groupOf = m => shotOf(m)?.g ?? CAT_G[m.category] ?? '';
// 분류하지 않은 사진. 예전에 '기타'로 둔 사진도 여기에 든다
export const unsorted = m => !shotOf(m) && (!m.category || m.category === '기타');
export const photoLabel = m => [shotOf(m)?.label || (m.category === '기타' ? '' : m.category), isFlaw(m) && m.note, m.actual ? '' : '예시 이미지'].filter(Boolean).join(', ');
const rank = m => shotOf(m)?.rank ?? CAT_RANK[m.category] ?? 7.6;
// 대표 사진은 그대로 두고 나머지를 권장 순서로. 같은 순위는 지금 순서를 지킨다
export const recommended = media => media.length < 3 ? [...media] : [media[0], ...media.slice(1).map((m, i) => [rank(m), i, m]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2])];
