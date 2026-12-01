// 차량 색상 목록. 색을 추가하려면 한 줄을 넣는다.
//   code: 저장하는 내부 코드(한 번 쓰면 바꾸지 않는다), name: 고객 화면에 나오는 이름, hex: 표시용 색(두 가지면 두 개)
//   models, from, to: 특정 모델이나 연식에만 있는 색일 때만 적는다. 예) models: ['Model Y'], from: 2025
export const EXT_COLORS = [
  { code: 'white', name: '화이트', hex: ['#F5F6F5'] },
  { code: 'black', name: '블랙', hex: ['#17181A'] },
  { code: 'gray', name: '그레이', hex: ['#5F646B'] },
  { code: 'silver', name: '실버', hex: ['#BFC4C9'] },
  { code: 'blue', name: '블루', hex: ['#1F4382'] },
  { code: 'red', name: '레드', hex: ['#A51C27'] },
];
export const INT_COLORS = [
  { code: 'black', name: '블랙', hex: ['#1B1C1E'] },
  { code: 'white', name: '화이트', hex: ['#F3F2EE'] },
  { code: 'black-white', name: '블랙 & 화이트', hex: ['#1B1C1E', '#F3F2EE'] },
  { code: 'cream', name: '크림', hex: ['#E9DFC9'] },
  { code: 'beige', name: '베이지', hex: ['#C9B08C'] },
];
export const OTHER_COLOR = 'other';
export const colorsFor = (list, v) => list.filter(c => (!c.models || !v.model || c.models.includes(v.model)) && (!c.from || !v.year || v.year >= c.from) && (!c.to || !v.year || v.year <= c.to));
// 저장된 코드가 없는 예전 차량은 이름으로 찾고, 목록에 없는 이름은 기타로 본다
export function colorCode(list, code, name) {
  if (code === OTHER_COLOR || list.some(c => c.code === code)) return code;
  return list.find(c => c.name === name)?.code || (name ? OTHER_COLOR : '');
}
