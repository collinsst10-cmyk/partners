// encar-api.com. 문서: https://www.encar-api.com/docs , https://www.encar-api.com/openapi.json (2026-10-23판)
// 엔카의 공식 API가 아닌 독립 서비스다. 실제 키로 응답을 확인하기 전까지 형식을 신뢰하지 않고 parse에서 검사한다
import { MarketError } from '../errors.js';
import { listing } from '../normalize.js';

export const encarapi = {
  id: 'encarapi', name: 'encar-api.com', status: 'ready', source: '엔카', base: 'https://api.encar-api.com/api', pageSize: 500, maxPages: 8,
  docs: 'https://www.encar-api.com/docs',
  quota: { day: 100, month: 3000, checkedAt: '2026-12-02', from: 'https://www.encar-api.com/pricing' },
  policy: {
    checkedAt: '2026-12-02', from: 'https://www.encar-api.com/faq',
    official: false, terms: false, commercial: '업체 안내에는 판매업체 홈페이지가 주 용도로 적혀 있음. 이용약관 문서는 없음',
    cacheMinutes: 5, // FAQ: 몇 분 동안 서버에 보관할 수 있고, 예약 수집보다 사용자가 볼 때 요청하라고 안내
    store: false, auto: false, photos: false, // 저장·자동 수집·사진 사용을 허용한다는 문서를 찾지 못함
  },
  // 문서에 있는 항목과 없는 항목
  provides: { model: true, trim: '원문 표기에 있을 때', gen: '원문 표기에 있을 때', year: true, km: true, price: true, region: true, priceDrop: true,
    listedAt: false, origin: false, extColor: false, intColor: false, hw: false, battery: false, fsd: false, accident: false, warranty: false, photo: false, saleType: false },
  headers: key => ({ 'x-api-key': key }),
  request: (page, count = 500) => ({ path: '/cars', query: { manufacturer: 'Tesla', page, count } }),
  rate(h) {
    const g = k => { const v = h.get(k); return v == null || v === '' ? NaN : Number(v); };
    return { limit: g('x-ratelimit-limit'), remaining: g('x-ratelimit-remaining'), reset: g('x-ratelimit-reset') };
  },
  parse(j) {
    if (!j || !Array.isArray(j.results) || !Number.isFinite(Number(j.total)) || j.total == null) throw new MarketError('format', '응답 형식이 문서와 달라 사용하지 않았습니다. 연결 테스트로 응답 구조를 확인해 주세요.');
    const ok = j.results.filter(r => r && typeof r === 'object' && r.Id != null && Number(r.Price) >= 0 && r.Price != null);
    if (j.results.length && ok.length < j.results.length * .8) throw new MarketError('format', '매물 번호나 가격이 없는 응답이 많아 사용하지 않았습니다.');
    // 제조사 조건이 무시된 응답을 테슬라 시세로 쓰지 않는다
    const tesla = ok.filter(r => /tesla|테슬라/i.test(`${r.Manufacturer} ${r.en?.manufacturer || ''}`));
    if (ok.length && !tesla.length) throw new MarketError('format', '테슬라 매물이 아닌 응답이 와서 사용하지 않았습니다.');
    return { total: Number(j.total), items: tesla.map(toListing) };
  },
  // 연결 테스트용: 실제로 온 항목 이름과 형식만 확인한다
  shape(j) {
    const r = j?.results?.[0]; if (!r) return [];
    return Object.entries(r).map(([k, v]) => ({ k, t: Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v }));
  },
  expects: ['Id', 'Manufacturer', 'Model', 'Badge', 'Price', 'Year', 'Mileage', 'OfficeCityState'],
};
function drop(d) {
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return {}; } } // 문서에 문자열과 객체가 섞여 있다
  return d && typeof d === 'object' ? { prevPrice: d.previousPrice, dropAt: typeof d.droppedAt === 'string' ? d.droppedAt : null } : {};
}
function toListing(r) {
  const id = String(r.Id), s = v => typeof v === 'string' ? v : '';
  return listing({
    provider: 'encarapi', source: '엔카', id, model: s(r.Model) || s(r.en?.model), badge: s(r.Badge) || s(r.en?.badge), title: `${s(r.en?.title)} ${s(r.en?.model)} ${s(r.en?.badge)}`,
    yearMonth: r.Year ?? r.FormYear, km: r.Mileage, price: r.Price, ...drop(r.priceDrop), region: s(r.OfficeCityState),
    // 업체는 원본 주소를 주지 않는다. 엔카 매물 번호로 만든 주소다
    url: /^\d{5,12}$/.test(id) ? `https://fem.encar.com/cars/detail/${id}` : null,
  });
}
