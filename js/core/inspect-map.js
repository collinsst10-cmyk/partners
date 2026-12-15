// 대표 직접 점검 탑뷰. 차종·세대별로 이미지와 점검 위치를 따로 관리한다
// 좌표는 이미지 기준 상대값(0~100, 왼쪽 위가 0·0, 차 앞이 위). 화면 크기가 바뀌어도 그대로 맞는다
// side: 설명을 차의 왼쪽(l)·오른쪽(r) 어느 쪽에 둘지. 같은 쪽 안에서는 y 순서대로 두어 연결선이 엇갈리지 않게 한다
// 여기에 없는 점검 영역은 차 아래 아이콘 줄에 나온다. img가 없으면 고객 화면은 기존 목록형으로 보인다
const asset = file => new URL(`../../assets/inspect/${file}`, import.meta.url).href;

export const INSPECT_MAPS = {
  // Model Y 구형(2020~2024). 이미지: 정수직 탑뷰, 투명 배경, 차체가 가장자리에 닿게 자른 것
  'Model Y:1': {
    name: 'Model Y', img: null /* 'model-y-1.webp' */, w: 1000, h: 2180,
    points: {
      exterior: { x: 50, y: 9, side: 'l' },
      battery: { x: 50, y: 53, side: 'l' },
      charging: { x: 9, y: 88, side: 'l' },
      tire: { x: 93, y: 19, side: 'r' },
      electronics: { x: 50, y: 39, side: 'r' },
      interior: { x: 64, y: 62, side: 'r' },
    },
  },
  // 예정: 'Model Y:2'(주니퍼), 'Model 3:1', 'Model 3:2'(하이랜드), 'Model S:1'·'Model S:2', 'Model X:1'·'Model X:2'
};

export function inspectMap(model, gen) {
  const m = INSPECT_MAPS[`${model}:${gen}`]; if (!m) return null;
  return { ...m, img: m.img ? asset(m.img) : '' };
}
