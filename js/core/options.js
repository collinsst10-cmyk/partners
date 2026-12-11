// 주요 옵션 목록: 이름 정리, 노출 우선순위, 공통 실사 이미지 연결
// 공통 이미지는 같은 모델·같은 세대에만 붙인다(homepageSettings/optionArt.items['Model 3|1|fsd'] = { path, credit })
// tier: 1 고가 소프트웨어 2 차별화 사양 3 프리미엄 기능 4 주요 편의 5 일반
export const OPT_CATALOG = [
  ['fsd', 'FSD', 1, /FSD|완전 ?자율/i],
  ['eap', '향상된 오토파일럿', 1, /EAP|향상된 ?오토/i],
  ['ryzen', 'AMD 라이젠', 2, /ryzen|라이젠|AMD/i],
  ['hw4', 'HW4', 2, /HW ?4/i],
  ['hw3', 'HW3', 2, /HW ?3/i],
  ['vent', '통풍 시트', 2, /통풍/],
  ['tow', '견인 고리', 2, /견인|토우|tow/i],
  ['audio', '프리미엄 오디오', 3, /오디오|사운드|스피커/],
  ['air', '에어 서스펜션', 3, /에어 ?서스/],
  ['yoke', '요크 스티어링', 3, /요크|yoke/i],
  ['rearscreen', '2열 디스플레이', 3, /(2열|뒷좌석|후석) ?(디스플레이|스크린)/],
  ['roof', '글라스 루프', 4, /글라스|파노라마|선루프/],
  ['heatwheel', '열선 스티어링', 4, /열선 ?(핸들|스티어링)/],
  ['heatrear', '2열 열선 시트', 4, /(2열|뒷좌석) ?열선/],
  ['heat', '열선 시트', 4, /열선/],
  ['ptg', '전동 트렁크', 4, /(전동|파워) ?(트렁크|리프트|테일)/],
  ['ambient', '앰비언트 라이트', 4, /앰비언트/],
  ['seat7', '7인승', 4, /7인승/],
  ['basic', '기본 오토파일럿', 5, /기본 ?오토/],
  ['wheel', '휠', 5, /인치|휠/],
];
export const OPT_MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];
// 세대 구분. 다른 세대의 사진은 붙이지 않는다
export const GENS = { 'Model 3': [['1', '2019~2023'], ['2', '2024~ (하이랜드)']], 'Model Y': [['1', '2020~2024'], ['2', '2025~ (주니퍼)']], 'Model S': [['1', '~2020'], ['2', '2021~ (리프레시)']], 'Model X': [['1', '~2020'], ['2', '2021~ (리프레시)']] };
export const genOf = v => {
  const y = +v.year || 0; if (!GENS[v.model] || !y) return '';
  return y >= ({ 'Model 3': 2024, 'Model Y': 2025, 'Model S': 2021, 'Model X': 2021 })[v.model] ? '2' : '1';
};
export const optKey = text => OPT_CATALOG.find(o => o[3].test(text)) || null;
// 확인된 옵션 문자열 → [{ key, name, tier, text }] 우선순위 순(같은 등급은 입력 순서)
export function rankOptions(list) {
  const seen = new Set(), out = [];
  list.forEach((text, i) => { const c = optKey(text), k = c ? c[0] : 'x' + i; if (seen.has(k)) return; seen.add(k); out.push({ key: c?.[0] || '', name: c && c[0] !== 'wheel' ? c[1] : text, tier: c ? c[2] : 5, text, i }); });
  return out.sort((a, b) => a.tier - b.tier || a.i - b.i);
}
