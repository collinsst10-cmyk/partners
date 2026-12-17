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
    // 차량 화면에서 읽는 값(휴대폰 등록). X.* 는 저장하지 않고 계산에만 쓴다
    case 'vin': { const v = s.toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-HJ-NPR-Z0-9]{17}$/.test(v) ? ['X.vin', v] : null; }
    case 'mcu': return ['X.mcu', s];
    case 'opts': return ['X.opts', s];
    case 'hw': { const k = /2\.5/.test(s) ? 'HW2.5' : /4/.test(s) ? 'HW4' : /3|완전\s*자율|full\s*self/i.test(s) ? 'HW3' : null; return k ? ['tesla.hw', k] : null; }
    case 'ap': { const k = /완전\s*자율|fsd|full\s*self/i.test(s) ? 'fsd' : /향상|enhanced|eap/i.test(s) ? 'eap' : /기본|basic|오토파일럿|autopilot/i.test(s) ? 'basic' : null; return k ? ['tesla.ap', k] : null; }
    case 'rangeNow': { const n = +digits(s); return n > 0 && n < 1000 ? ['X.rangeNow', n] : null; }
    case 'battPct': { const n = parseFloat(s); return n > 0 && n <= 100 ? ['X.battPct', n] : null; }
    // 보험이력 조회 자료(v4.44). 금액은 원 → 만원(글에 '만'이 있으면 이미 만원)
    case 'insCount': { const n = +digits(s); return s && /\d/.test(s) && n < 100 ? ['legal.insCount', n] : null; }
    case 'insAmount': { const n = +digits(s); return /\d/.test(s) && n < 1e10 ? ['legal.insAmount', /만/.test(s) ? n : Math.round(n / 10000)] : null; }
    case 'histAt': { const m = /(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})/.exec(s); return m ? ['legal.histAt', `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`] : null; }
    case 'histSrc': return s ? ['legal.histSrc', s.slice(0, 30)] : null;
    case 'total': case 'usage': { const k = /없음|무|none/i.test(s) ? 'none' : /있음|유|yes/i.test(s) ? 'yes' : null; return k ? [`condition.${f}.v`, k] : null; }
    case 'soh': { const n = parseFloat(s); return n > 0 && n <= 100 ? ['ev.soh', n] : null; }
  }
  return null;
}

// 테슬라 차대번호 → 모델·연식(4번째 글자 = 모델, 10번째 = 모델 연도). 모르는 글자면 null
const VIN_YEAR = 'HJKLMNPRSTVWXY';
export function vinInfo(vin) {
  const v = String(vin || '').toUpperCase(); if (!/^(5YJ|7SA|LRW|XP7|SFZ)[A-Z0-9]{14}$/.test(v)) return null;
  const m = 'S3XY'.includes(v[3]) ? `Model ${v[3]}` : null, i = VIN_YEAR.indexOf(v[9]);
  return m || i >= 0 ? { model: m, year: i >= 0 ? 2017 + i : null } : null;
}
// 지금 주행가능거리와 배터리 잔량으로 완충 주행거리 추정. 잔량이 낮으면 오차가 커서 80% 이상일 때만
export const fullRange = (rangeNow, pct) => rangeNow > 0 && pct >= 80 && pct <= 100 ? Math.round(rangeNow / pct * 100) : null;
// AI가 읽은 등급 글자를 목록의 등급으로(가장 길게 맞는 것). 없으면 null
export function matchTrim(text, list) {
  const n = x => String(x).toLowerCase().replace(/[^a-z0-9]/g, ''), t = n(String(text).replace(/듀얼\s*모터|dual\s*motor/gi, 'AWD').replace(/롱\s*레인지/g, 'Long Range').replace(/퍼포먼스/g, 'Performance').replace(/후륜\s*구동|rear[-\s]*wheel\s*drive/gi, 'RWD').replace(/상시\s*사륜\s*구동|all[-\s]*wheel\s*drive/gi, 'AWD'));
  return [...list].sort((a, b) => n(b).length - n(a).length).find(x => t.includes(n(x))) || null;
}
