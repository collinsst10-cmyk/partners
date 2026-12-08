// 서류 AI 값 → 차량 저장 형식 변환(브라우저·테스트 공용, 의존성 없음)
const digits = s => String(s).replace(/[^\d]/g, '');
// AI 값 → 저장 형식. 맞지 않으면 null(적용하지 않음)
export function toField(f, v) {
  const s = String(v).trim();
  switch (f) {
    case 'model': { const m = /(?:model|모델)\s*([3ysx])(?![a-z])/i.exec(s), k = m && m[1].toUpperCase(); return k ? ['model', `Model ${k}`] : null; }
    case 'trim': return ['trim', s.slice(0, 40)];
    case 'year': { const y = +digits(s).slice(0, 4); return y >= 2012 && y <= new Date().getFullYear() + 1 ? ['year', y] : null; }
    case 'firstReg': { const m = /(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})/.exec(s); return m ? ['firstReg', `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`] : null; }
    case 'km': { const n = +digits(s); return s && n >= 0 && n < 1e6 ? ['km', n] : null; }
    case 'plate': return /^\d{2,3}\s?[가-힣]\s?\d{4}$/.test(s) ? ['P.plate', s.replace(/\s/g, '')] : null;
    case 'extColor': return ['extColor', s.slice(0, 30)];
    case 'inspectionNo': return ['legal.inspectionNo', s.slice(0, 40)];
    case 'accident': case 'flood': { const k = /없음|무|none/i.test(s) ? 'none' : /있음|유|yes/i.test(s) ? 'yes' : null; return k ? [`condition.${f}.v`, k] : null; }
    case 'soh': { const n = parseFloat(s); return n > 0 && n <= 100 ? ['ev.soh', n] : null; }
  }
  return null;
}
