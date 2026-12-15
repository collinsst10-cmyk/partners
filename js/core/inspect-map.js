// 대표 직접 점검 탑뷰. 차종·세대별로 이미지와 점검 위치를 따로 관리한다
// 좌표는 이미지 기준 상대값(0~100, 왼쪽 위가 0·0, 차 앞이 위). 화면 크기가 바뀌어도 그대로 맞는다
// side: 설명을 차의 왼쪽(l)·오른쪽(r) 어느 쪽에 둘지. 같은 쪽 안에서는 y 순서대로 두어 연결선이 엇갈리지 않게 한다
// 여기에 없는 점검 영역은 차 아래 아이콘 줄에 나온다. 이미지가 없는 차종·세대(img 없음)는 고객 화면에서 기존 목록형으로 보인다
const asset = file => new URL(`../../assets/inspect/${file}`, import.meta.url).href;

// Model Y 구형·주니퍼는 차체 치수가 같아 점검 위치를 함께 쓴다
const Y_POINTS = {
  exterior: { x: 50, y: 13.7, side: 'l' },
  battery: { x: 50, y: 54.7, side: 'l' },
  charging: { x: 10.8, y: 92.6, side: 'l' },
  tire: { x: 91.8, y: 18.9, side: 'r' },
  electronics: { x: 50, y: 39.4, side: 'r' },
  interior: { x: 66.4, y: 64.2, side: 'r' },
};
// 이미지는 tools/topview-model-y.py로 만든 자체 렌더(정수직 탑뷰, 미러 끝까지 딱 맞게 자름)
export const INSPECT_MAPS = {
  'Model Y:1': { name: 'Model Y', img: 'model-y-1.webp', w: 640, h: 1431, points: Y_POINTS },   // 구형 2020~2024
  'Model Y:2': { name: 'Model Y', img: 'model-y-2.webp', w: 640, h: 1431, points: Y_POINTS },   // 주니퍼 2025~
  // 예정: 'Model 3:1', 'Model 3:2'(하이랜드), 'Model S:1'·'Model S:2', 'Model X:1'·'Model X:2'
};

export function inspectMap(model, gen) {
  const m = INSPECT_MAPS[`${model}:${gen}`]; if (!m) return null;
  return { ...m, img: m.img ? asset(m.img) : '' };
}
