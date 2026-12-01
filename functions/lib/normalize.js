// 업체마다 다른 매물을 공통 구조로 바꾼다. 원문에 없는 값은 추정하지 않고 null(미확인)로 둔다
const MODEL = [[/(?:model|모델)\s*3/i, 'Model 3'], [/(?:model|모델)\s*y/i, 'Model Y'], [/(?:model|모델)\s*s/i, 'Model S'], [/(?:model|모델)\s*x/i, 'Model X'], [/cyber\s*truck|사이버\s*트럭/i, 'Cybertruck']];
export const modelOf = s => MODEL.find(([re]) => re.test(s))?.[1] || null;
export function trimOf(s) {
  // 등급 앞의 프리미엄·스탠다드와 모델 Y L은 다른 차량이므로 같은 트림으로 묶지 않는다
  const t = baseTrim(s); if (!t) return /프리미엄|premium/i.test(s) ? 'Premium' : null;
  if (/프리미엄|premium/i.test(s)) return `Premium ${t}`;
  if (/^(RWD|AWD)$/.test(t) && /스탠다드|standard/i.test(s)) return `Standard ${t}`;
  if (/^(RWD|AWD)$/.test(t) && /(?:^|\s)L\s+(?:RWD|AWD)\b/.test(s)) return `L ${t}`;
  return t;
}
function baseTrim(s) {
  if (/plaid|플래드|플레이드/i.test(s)) return 'Plaid';
  const p = s.match(/\bP?(?:60|70|75|85|90|100)D?\b/i); if (p && /d$|^p/i.test(p[0])) return p[0].toUpperCase();
  if (/performance|퍼포먼스/i.test(s)) return 'Performance';
  const drive = driveOf(s);
  if (/long\s*range|롱\s*레인지/i.test(s)) return drive ? `Long Range ${drive}` : 'Long Range';
  if (/standard\s*range|스탠다드\s*레인지|standard\s*plus/i.test(s)) return /plus|플러스|\+/i.test(s) ? 'Standard Range Plus' : 'Standard Range';
  return drive;
}
export const driveOf = s => /\bAWD\b|4WD|사륜/i.test(s) ? 'AWD' : /\bRWD\b|후륜/i.test(s) ? 'RWD' : null;
// 세대 이름이 매물 원문에 적혀 있을 때만 구분한다. 연식으로 짐작하지 않는다
export const genOf = s => /highland|하이랜드/i.test(s) ? '하이랜드' : /juniper|주니퍼/i.test(s) ? '주니퍼' : null;
export const dealOf = s => /리스|lease/i.test(s) ? 'lease' : /렌트|rent/i.test(s) ? 'rent' : null;
const n = v => { if (v == null || v === '') return null; const x = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '')); return Number.isFinite(x) ? x : null; };

export function listing(x) {
  const text = [x.model, x.badge, x.title].filter(Boolean).join(' '), name = x.badge || text;
  const ym = n(x.yearMonth), price = n(x.price), km = n(x.km), month = ym && ym > 99999 ? ym % 100 : null;
  const year = ym ? (ym > 99999 ? Math.floor(ym / 100) : ym) : null;
  return {
    provider: x.provider, source: x.source, id: String(x.id),
    model: modelOf(text) || '기타', rawModel: x.model || '', trim: trimOf(name), rawTrim: x.badge || '', drive: driveOf(text), gen: genOf(text), deal: dealOf(`${x.sellType || ''} ${text}`),
    year: year >= 2008 && year <= 2100 ? year : null, month: month >= 1 && month <= 12 ? month : null,
    km: km != null && km >= 0 ? km : null, price: price > 0 ? Math.round(price) : null,
    // 상담가 표시용 가격(9999 등)이나 지나치게 낮은 값은 통계에서 제외한다
    priceOdd: !(price > 0) || price < 500 || /^9{4,}$/.test(String(Math.round(price))),
    prevPrice: n(x.prevPrice), dropAt: /^\d{4}-\d{2}-\d{2}/.test(x.dropAt || '') ? x.dropAt.slice(0, 10) : null,
    region: x.region || null, url: x.url || null, listedAt: x.listedAt || null,
  };
}
// 페이지가 밀려 같은 매물이 두 번 오는 경우를 정리한다. 다른 플랫폼 매물은 합치지 않는다
export const dedupe = a => [...new Map(a.map(x => [`${x.provider}:${x.id}`, x])).values()];
