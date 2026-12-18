// 구매 준비(PURCHASE SUPPORT): 금융사·보험사 공식 조회 서비스로 보내는 링크. 제휴·중개가 아니다.
// 데이터: homepageSettings/extsvc { items: [{ id, kind: 'loan'|'ins', name, svc, logo, desc, url, on, order }] }
// 문서가 없으면 아래 기본값을 쓴다. 향후 제휴 서비스도 같은 구조에 kind만 추가해 넣는다.
// 고객 화면 노출 스위치(2026-12-18 대표 요청으로 숨김). 기능·설정·데이터는 그대로 두고, true로 바꾸면 바로 다시 보인다
// fin: 차량 상세 '대출한도·보험료 조회' 버튼과 구매 준비 창 / vcmp: 시세 화면 '유사 매물 비교하기'
export const SHOW = { fin: false, vcmp: false };
export const KINDS = [['loan', '대출한도'], ['ins', '보험료']];
export const NOTICE = ['금융사·보험사의 공식 서비스로 연결됩니다.', 'PARTNERS는 금융·보험상품을 판매하거나 중개하지 않습니다.'];

// 승인된 공식 도메인(이 도메인과 하위 도메인만 연결). 새 기관은 공식 도메인을 확인한 뒤 여기에 한 줄 추가한다
export const DOMAINS = {
  'kakaobank.com': '카카오뱅크', 'shinhancard.com': '신한카드', 'kbcapital.co.kr': 'KB캐피탈',
  'samsungfire.com': '삼성화재', 'hi.co.kr': '현대해상',
};

// 기본값(2026-12-13 확인). on=false는 공식 주소의 접속을 아직 확인하지 못한 서비스
export const DEFAULT_SVCS = [
  { id: 'kakaobank', kind: 'loan', name: '카카오뱅크', svc: '자동차 금융 비교', desc: '여러 금융사 중고차 대출을 앱에서 비교', url: '', on: false, order: 1 },
  { id: 'shinhan', kind: 'loan', name: '신한카드', svc: '신한 마이카 중고차 대출', desc: '중고차 구입 대출 한도 확인', url: 'https://mycar.shinhancard.com/conts/html/auto/used/ADPFM111A06.html', on: false, order: 2 },
  { id: 'kbcap', kind: 'loan', name: 'KB캐피탈', svc: '다이렉트 중고차 대출', desc: '중고차 대출 한도 확인', url: 'https://m.kbcapital.co.kr/landing/templateType.kbc?tCode=122_B_1', on: false, order: 3 },
  { id: 'samsung', kind: 'ins', name: '삼성화재', svc: '다이렉트 자동차보험', desc: '내 조건으로 보험료 계산', url: 'https://direct.samsungfire.com/m/promotion/direct_car.html', on: true, order: 1 },
  { id: 'hyundai', kind: 'ins', name: '현대해상', svc: '다이렉트 자동차보험', desc: '내 조건으로 보험료 계산', url: 'https://direct.hi.co.kr/service.do?m=8c94703cc5', on: true, order: 2 },
];

// HTTPS + 승인 도메인만 통과. 통과하면 정규화한 주소, 아니면 ''
export function okUrl(u) {
  try {
    const x = new URL(String(u || '').trim());
    if (x.protocol !== 'https:' || x.username || x.password || x.port) return '';
    const h = x.hostname.toLowerCase();
    return Object.keys(DOMAINS).some(d => h === d || h.endsWith('.' + d)) ? x.href : '';
  } catch { return ''; }
}
// 로고: 같은 사이트 파일 또는 승인 도메인·Firebase 저장소의 HTTPS 이미지만
export function okLogo(u) {
  const s = String(u || '').trim(); if (!s) return '';
  if (/^(\.\.\/|\/)?assets\/[\w./-]+\.(svg|png|webp|jpe?g)$/i.test(s)) return s;
  if (okUrl(s)) return s;
  try { const x = new URL(s); return x.protocol === 'https:' && x.hostname === 'firebasestorage.googleapis.com' ? x.href : ''; } catch { return ''; }
}

const str = (v, n) => String(v ?? '').trim().slice(0, n);
export function clean(it, i = 0) {
  const kind = KINDS.some(k => k[0] === it?.kind) ? it.kind : 'loan';
  return { id: str(it?.id, 24).replace(/[^\w-]/g, '') || `s${Date.now().toString(36)}${i}`, kind, name: str(it?.name, 20), svc: str(it?.svc, 30), logo: str(it?.logo, 300), desc: str(it?.desc, 40), url: str(it?.url, 400), on: it?.on === true, order: Number.isFinite(+it?.order) ? +it.order : i + 1 };
}
// 저장된 목록(없으면 기본값)을 정리해 분류·순서대로
export const allSvcs = doc => (Array.isArray(doc?.items) ? doc.items : DEFAULT_SVCS).map(clean).sort((a, b) => a.order - b.order);
// 고객 화면: 켜져 있고 주소가 검증된 것만
export const liveSvcs = (doc, kind) => allSvcs(doc).filter(s => s.kind === kind && s.on && s.name && okUrl(s.url));

// 카카오톡 등 인앱 브라우저: 외부 브라우저로 열기
export const inKakao = () => /KAKAOTALK/i.test(navigator.userAgent);
export const kakaoOut = url => `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;

// 이동 전 계산 조건(개인정보 없음). 이 탭에만 둔다
const PLAN = 'cd-plan';
export function savePlan(p) { try { sessionStorage.setItem(PLAN, JSON.stringify({ ...p, at: Date.now(), out: 1 })); } catch {} }
export function readPlan(vid) {
  try { const p = JSON.parse(sessionStorage.getItem(PLAN) || 'null'); return p && p.v === vid && Date.now() - p.at < 6 * 3600e3 ? p : null; } catch { return null; }
}
export function donePlan() { try { const p = JSON.parse(sessionStorage.getItem(PLAN) || 'null'); if (p) { delete p.out; sessionStorage.setItem(PLAN, JSON.stringify(p)); } } catch {} }

// 연결 전 미리보기(예시 모드·개발 미리보기 전용): 켜진 것이 없으면 등록된 서비스 전체를 '연결된 모습'으로 보여 준다. 실제 고객 화면에는 쓰지 않는다
export const previewSvcs = (doc, kind) => allSvcs(doc).filter(s => s.kind === kind && s.name);
