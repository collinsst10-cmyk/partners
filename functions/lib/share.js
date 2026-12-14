// 차량 공유 미리보기: 카카오톡·문자 등 링크 미리보기 봇은 자바스크립트를 실행하지 않으므로
// 차량별 제목·가격·대표 사진을 담은 작은 HTML을 서버에서 만들고, 사람은 차량 상세 화면으로 바로 보낸다.
// 공개(published) 판매 중 차량만 차량 정보를 담는다. 그 밖에는 사이트 기본 미리보기를 쓴다
export const ID_RE = /^[a-z0-9]{6,40}$/;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = n => Math.round(n).toLocaleString('ko-KR');
const km = n => n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만km` : `${num(n)}km`;

export const name = v => [v.make && v.make !== 'Tesla' ? v.make : '', v.model, v.trim].filter(Boolean).join(' ');
// 확인된 값만 쓴다. 없는 값은 빼고 추정하지 않는다
export function summary(v) {
  return [
    v.status === 'contract' ? '계약 협의 중' : '',
    v.price > 0 ? `${num(v.price)}만원` : '',
    v.year ? `${v.year}년식` : '',
    v.km != null && v.km >= 0 ? km(v.km) : '',
    v.ev?.range > 0 ? `완충 ${num(v.ev.range)}km` : '',
    v.ev?.soh != null ? `배터리 ${v.ev.soh}%` : '',
    v.condition?.accident?.v === 'none' ? '무사고' : '',
  ].filter(Boolean).join(' · ');
}
export const listed = v => !!v && v.published === true && ['available', 'contract'].includes(v.status) && !v.deletedAt;

// site: 고객 사이트 주소(끝에 /), self: 이 공유 주소, img: 대표 사진 주소
export function sharePage({ id, v, site, self, img, brand = 'PARTNERS' }) {
  const ok = listed(v), to = ok || v ? `${site}car/?id=${id}` : site;
  const title = ok ? `${name(v)} | ${brand}` : `${brand} | 테슬라 중고차 전문`;
  const desc = ok ? summary(v) || '차량 상태와 가격을 확인해 보세요.' : '테슬라 중고차만 다룹니다. 확인한 것은 수치로, 확인하지 못한 것은 미확인으로 공개합니다.';
  const image = ok && img ? img : `${site}assets/og.png`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(brand)}"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(self)}">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#101113">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101113;color:#e9e9ea;font:15px/1.5 system-ui,sans-serif}a{color:inherit}</style>
</head><body><p><a href="${esc(to)}">차량 정보 보기</a></p>
<script>location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')})</script></body></html>`;
}

// 검색엔진용 차량 주소 목록. 공개 판매 중(판매 가능·계약 진행) 차량만
export function sitemap(site, vehicles) {
  const urls = vehicles.filter(v => ID_RE.test(v.id) && listed(v)).map(v => {
    const t = v.updatedAt?.toDate?.() || (typeof v.updatedAt === 'number' ? new Date(v.updatedAt) : null);
    return `<url><loc>${esc(`${site}car/?id=${v.id}`)}</loc>${t && !isNaN(t) ? `<lastmod>${t.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
}
