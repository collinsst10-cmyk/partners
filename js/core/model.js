// 차량 데이터의 구조와 규칙. 고객 화면과 관리자 화면이 함께 쓴다.
import { toMs } from './util.js';
// 차량 상세 섹션별 체류 기록('sec' page 'dw.초.초…')의 고정 순서. 화면 순서(cardetail SECTION_ORDER)와 무관, 바꾸지 않는다
export const DW_KEYS = ['first', 'why', 'opts', 'price', 'video', 'check', 'hist', 'docs', 'spec'];
export const STATUS = { preparing: '판매 준비 중', available: '판매 가능', contract: '계약 진행', sold: '판매 완료' };
export const STATUS_ORDER = ['available', 'contract', 'preparing', 'sold'];

// 모델별 선택 가능한 등급. 목록에 없는 등급은 '기타'로 직접 입력한다.
export const TESLA = {
  'Model 3': ['RWD', 'Standard Range Plus', 'Long Range RWD', 'Long Range AWD', 'Performance'],
  'Model Y': ['RWD', 'Long Range RWD', 'Long Range AWD', 'Performance'],
  'Model S': ['75D', '90D', '100D', 'P100D', 'Long Range', 'AWD', 'Performance', 'Plaid'],
  'Model X': ['75D', '100D', 'P100D', 'Long Range', 'AWD', 'Performance', 'Plaid'],
};
export const PHOTO_CATS = ['외관 전면', '외관 측면', '외관 후면', '실내', '디스플레이', '글라스 루프', '트렁크', '휠 및 타이어', '주요 옵션', '차량 상태 및 흠집', '기타'];
// 고객 화면의 사진 분류. 외관 3종은 하나로 묶는다
export const photoGroup = c => /^외관/.test(c || '') ? '외관' : c || '기타';
export function photoGroups(media) {
  const order = [...new Set(PHOTO_CATS.map(photoGroup))].filter(g => g !== '기타');
  return order.map(name => ({ name, idx: media.flatMap((m, i) => photoGroup(m.category) === name ? [i] : []) })).filter(g => g.idx.length);
}
// 구매 목적. 담당 딜러가 차량마다 직접 지정한다
export const PURPOSES = {
  first: ['나의 첫 테슬라', '테슬라가 처음인 분께 먼저 권하는 차량입니다.'],
  commute: ['출퇴근용', '매일 오가는 길에 타기 좋다고 판단한 차량입니다.'],
  family: ['가족과 함께', '함께 타는 사람과 짐을 먼저 생각하고 고른 차량입니다.'],
  long: ['장거리 주행', '먼 길을 자주 가는 분께 권하는 차량입니다.'],
  drive: ['운전의 즐거움', '가속과 주행 감각을 중요하게 보는 분께 권하는 차량입니다.'],
  premium: ['프리미엄 라이프', '공간과 사양을 여유 있게 누리고 싶은 분께 권하는 차량입니다.'],
};
export const VIDEO_KIND = { car: '이 차량을 촬영한 영상', model: '모델 소개 영상(다른 차량)' };
export const HISTORY = { accident: '사고 이력', frame: '주요 골격 사고', flood: '침수 이력', total: '전손 이력', insurance: '보험 이력', usage: '용도 이력' };
export const HV = { unknown: '미확인', none: '없음 확인', yes: '있음' };
export const HW = { unknown: '미확인', 'HW2.5': 'HW2.5', HW3: 'HW3', HW4: 'HW4', other: '기타' };
export const AP = { unknown: '미확인', basic: '기본 오토파일럿', eap: '향상된 오토파일럿(EAP)', fsd: 'FSD' };
export const YN = { unknown: '미확인', yes: '확인됨', no: '해당 없음' };
export const LIEN = { unknown: '미확인', none: '없음', yes: '있음' };
export const SALETYPE = { '': '선택 안 함', direct: '직접 매도(자사 소유)', broker: '매매 알선' };

export function newVehicle() {
  const hist = () => ({ v: 'unknown', note: '' });
  return {
    stockNo: '', isTest: false, stage: 'draft', make: 'Tesla', model: '', trim: '', year: null, firstReg: '', km: null,
    fuel: '전기', drive: '', extColor: '', extColorCode: '', intColor: '', intColorCode: '', price: null, deposit: null, fees: [],
    status: 'preparing', published: false, arrival: false, deletedAt: null,
    intro: '', dealerNote: '', priceWhy: '', publicNotes: '', videoUrl: '', videoTitle: '', videoKind: 'car', videoMore: '',
    purposes: [], related: [], showDrop: false, priceWas: null, priceDropAt: null, priceFirst: null,
    condition: { accident: hist(), frame: hist(), flood: hist(), total: hist(), insurance: hist(), usage: hist(),
      maintenance: '', exterior: '', interior: '', options: '', features: '', flaws: '' },
    ev: { soh: null, range: null, sohDate: '', sohMethod: '', warranty: '', charging: '' },
    tesla: { hw: 'unknown', hwNote: '', ap: 'unknown', applied: 'unknown', transfer: 'unknown', note: '' },
    legal: { showPlate: true, plate: '', lien: 'unknown', lienNote: '', presentationNo: '', inspectionNo: '', inspectionUrl: '', saleType: '', saleTypeNote: '', owners: null, region: '', insCount: null, insAmount: null, histSrc: '', histAt: '' },
    cover: null, photoCount: 0, photosChecked: false, rev: 0,
  };
}
export const newPrivate = () => ({ plate: '', memo: '' });
// 예전에 저장한 문서에 빠진 항목이 있어도 안전하게 채운다
export function withDefaults(v) {
  const merge = (d, s) => { for (const k in d) { if (s[k] === undefined) s[k] = d[k]; else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && s[k] && typeof s[k] === 'object') merge(d[k], s[k]); } return s; };
  return merge(newVehicle(), v);
}
export const fullName = v => [v.make === 'Tesla' ? '' : v.make, v.model, v.trim].filter(Boolean).join(' ') || '이름 미입력 차량';
export const canFeature = v => v.published === true && v.status === 'available' && !v.deletedAt;
// 신규 입고는 실제 등록일에서 30일까지만 표시한다
const within = (t, days) => { const m = toMs(t); return !m || Date.now() - m < days * 864e5; };
export const isArrival = v => v.arrival === true && v.published === true && v.status === 'available' && within(v.createdAt, 30);
// 가격 인하는 공개 중에 실제로 내린 기록이 있고, 관리자가 표시를 켠 경우에만 30일 동안 표시한다
export const priceDrop = v => v.showDrop === true && v.status === 'available' && v.priceWas > v.price && toMs(v.priceDropAt) && within(v.priceDropAt, 30) ? v.priceWas : 0;
// 확인된 옵션만. 소프트웨어는 차량에 적용된 것을 확인했을 때만 포함한다
export const lines = t => String(t || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
export function confirmedOptions(v) {
  const t = v.tesla, o = [];
  if (v.make === 'Tesla') {
    if (/^HW/.test(t.hw)) o.push(t.hw);
    if (t.ap === 'basic') o.push(AP.basic); else if (['eap', 'fsd'].includes(t.ap) && t.applied === 'yes') o.push(AP[t.ap]);
  }
  return [...new Set([...lines(v.condition.options), ...o])];
}
/* 관련 차량: 관리자가 지정한 차량, 같은 모델, 비슷한 가격, 같은 구매 목적, 추천 차량 순으로 점수를 매긴다 */
export function relatedCars(v, list, featuredIds = new Set(), any = false) {
  const score = c => {
    const pin = (v.related || []).indexOf(c.id); let s = pin >= 0 ? 100 - pin : 0;
    if (c.model === v.model) s += 4;
    if (v.price > 0 && Math.abs(c.price - v.price) <= v.price * .15) s += 3;
    s += Math.min(2, (v.purposes || []).filter(p => c.purposes?.includes(p)).length);
    return s + (featuredIds.has(c.id) ? 1 : 0);
  };
  return list.filter(c => c.id !== v.id && canFeature(c)).map(c => [score(c), c]).filter(x => any || x[0] > 0)
    .sort((a, b) => b[0] - a[0] || Math.abs(a[1].price - v.price) - Math.abs(b[1].price - v.price)).slice(0, 8).map(x => x[1]);
}
export const isListed = v => v.published === true && ['available', 'contract'].includes(v.status);

// 등록 완료에 필요한 기본 항목. key 는 편집 화면에서 해당 입력칸을 찾는 이름이다
export function basicProblems(v) {
  const p = [], add = (ok, tab, label, key) => ok || p.push({ tab, label, key, basic: true });
  add(v.model, 'basic', '모델명', 'model'); add(v.trim, 'basic', '세부 등급', 'trim');
  add(Number.isInteger(v.year), 'basic', '연식', 'year'); add(v.km != null && v.km >= 0, 'basic', '주행거리', 'km');
  add(v.price > 0, 'basic', '판매 가격', 'price');
  return p;
}
// 고객용 홈페이지 공개에 필요한 항목. 같은 조건을 firestore.rules 에서도 강제한다.
export function publishProblems(v, dealer, media, priv) {
  const p = basicProblems(v), add = (ok, tab, label, key) => ok || p.push({ tab, label, key });
  add(!v.isTest, 'sale', '테스트 차량은 공개할 수 없습니다', 'pub');
  const c = media ? media[0] : v.cover;
  add(c, 'photo', '대표 사진', 'cover'); if (c) add(c.actual === true, 'photo', '대표 사진은 실제 차량 사진이어야 합니다', 'cover');
  if (c) add(media ? media.every(m => m.checked) : v.photosChecked, 'photo', '사진의 번호판·얼굴 등 개인정보 확인', 'checked');
  add(['available', 'contract', 'sold'].includes(v.status), 'sale', '판매 상태를 판매 가능으로 변경', 'status');
  if (v.status === 'sold') return p;
  const l = v.legal, d = dealer || {};
  const plate = priv ? priv.plate : l.plate;
  add(plate, 'basic', '차량번호(법정 게재)', 'plate'); add(l.showPlate, 'sale', '차량번호 고객 화면 표시(법정 게재)', 'legal.showPlate');
  add(['none', 'yes'].includes(l.lien), 'sale', '압류·저당 여부 확인', 'legal.lien');
  add(l.presentationNo, 'sale', '제시신고번호', 'legal.presentationNo');
  add(l.inspectionNo || l.inspectionUrl, 'sale', '성능·상태점검기록부 번호 또는 링크', 'legal.inspectionNo');
  add(l.saleType, 'sale', '매매 유형(직접 매도/알선)', 'legal.saleType');
  add(d.phone || d.kakao, 'dealer', '상담 전화번호 또는 카카오톡 링크');
  add(d.name, 'dealer', '담당 딜러 이름'); add(d.employeeNo, 'dealer', '종사원증 번호');
  add(d.company, 'dealer', '소속 매매상사'); add(d.companyAddress, 'dealer', '매매상사 주소'); add(d.companyPhone, 'dealer', '매매상사 전화번호');
  return p;
}
// 가격은 항상 만원 단위 숫자로 저장한다
export function priceWarning(n) {
  if (n == null || n === '') return '';
  if (n >= 100000) return '10억원이 넘습니다. 원 단위로 입력하지 않았는지 확인해 주세요. (만원 단위)';
  if (n > 0 && n < 300) return '300만원보다 작습니다. 만원 단위로 입력했는지 확인해 주세요.';
  if (n > 30000) return '3억원이 넘습니다. 금액을 다시 확인해 주세요.';
  return '';
}
export const DEFAULT_HOME = { brandName: 'PARTNERS', logoPath: '', heroTitle: '테슬라, 두 번째 오너에게', heroSub: '', heroEn: 'YOUR NEXT TESLA', heroModels: ['Model 3', 'Model Y', 'Model S', 'Model X'], heroImgM: '', heroImgPc: '', heroIntro: true, whyPoints: '테슬라 중고차만 다룹니다\n확인한 것은 수치로 공개합니다\n확인하지 못한 것은 미확인으로 표시합니다', bannerEnabled: true, showFeatured: true, showDealer: true, ctaMode: 'both', ctaLabel: '구매 상담',
  sections: null, menus: {}, formsOpen: false, analytics: false };

// 차량 상세 '안심 구매' 안내. 문구는 관리자(상담 설정)가 정하며, 켜고 내용을 적은 항목만 고객에게 보인다. 기본값으로 약속을 만들지 않는다
export const TRUST_ITEMS = [['warranty', '보증', '예: 보증 범위와 기간'], ['refund', '환불', '예: 환불 가능한 경우와 조건'], ['delivery', '전국 탁송', '예: 탁송 지역, 비용, 소요 기간'], ['steps', '계약 절차', '한 줄에 한 단계씩. 예: 상담, 실차 확인, 계약, 이전 등록, 인도']];
export const trustItems = h => TRUST_ITEMS.map(([k, label]) => ({ k, label, text: String(h?.trust?.[k]?.text || '').trim(), on: h?.trust?.[k]?.on === true })).filter(x => x.on && x.text);

/* 고객용 HOME 영역. 순서와 공개 여부를 관리자가 정한다 */
// 기본 순서는 구매 심리 흐름: 매물 → 판매자 신뢰 → 점검 → 영상 → 후기 → 조건 찾기
export const HOME_SECTIONS = { inventory: '판매 중인 차량 (추천 차량 우선)', dealer: '대표 소개', battery: '차량 점검', youtube: '유튜브', reviews: '고객 후기', find: '조건으로 찾기', finance: '할부 계산', sell: '내 차 판매', select: '대표 매물 크게 보기', arrival: '신규 입고', lineup: '모델별 매물', poster: '브랜드 포스터' };
const SECTION_OFF = ['select', 'arrival', 'lineup', 'poster'];
// 구역 구성이 크게 바뀌면 올린다. 이전 구성에서 저장한 순서는 쓰지 않는다
export const HOME_VER = 2;
export function homeSections(h = {}) {
  const ids = Object.keys(HOME_SECTIONS), saved = (h.homeVer === HOME_VER && h.sections || []).filter(s => ids.includes(s.id));
  const on = id => id === 'dealer' ? h.showDealer !== false : !SECTION_OFF.includes(id);
  const rows = saved.map(s => ({ id: s.id, on: s.on !== false }));
  ids.forEach((id, i) => { if (!rows.some(r => r.id === id)) rows.splice(Math.min(i, rows.length), 0, { id, on: on(id) }); });
  return rows;
}
/* 고객용 메뉴. path 는 사이트 루트 기준 */
export const SITE_MENU = [
  { id: 'buy', label: '매물조회', path: 'cars/', core: true },
  { id: 'sell', label: '내 차 판매', path: 'sell/' },
  { id: 'guide', label: '테슬라 가이드', path: 'guide/' },
  { id: 'story', label: 'PARTNERS 이야기', path: 'story/' },
  { id: 'reviews', label: '고객 후기', path: 'reviews/', off: true },
  { id: 'chat', label: '대표와 상담하기', path: 'chat/' },
  { id: 'care', label: '사후 관리', path: 'care/' },
  { id: 'contact', label: '상담', path: 'contact/', core: true },
];
// 후기는 실제 후기가 등록된 뒤 관리자가 켠다
export const menuOn = (h, id) => { const m = SITE_MENU.find(x => x.id === id); return m?.core ? true : h?.menus?.[id] ?? !m?.off; };

export const CONTENT_TYPES = { guide: '테슬라 가이드', youtube: '유튜브 콘텐츠', review: '고객 후기', story: 'PARTNERS 이야기', faq: '자주 묻는 질문', case: '판매 사례' };
export const FAQ_CATS = ['배터리', '충전', '보증', '차량 상태', '사고 및 정비 이력', '구매 절차', '이전 등록', '할부', '기존 차량 판매', '소프트웨어 옵션', '출고 이후 문의'];
export const GUIDE_CATS = ['모델별 특징', '연식별 차이', '트림과 하드웨어', 'FSD', '충전과 유지비', '배터리', '중고차 구매 가이드', '자주 묻는 질문'];
export const STORY_CATS = ['업체 소개', '대표 소개', '판매 철학', '테슬라 전문성'];

/* 상담 접수 */
/* 고객 구매 진행 단계. 상담 단계와 계약 완료를 구분한다 */
export const STAGES = { new: '신규 문의', talk: '상담 진행', recommend: '차량 추천', review: '구매 검토', visit: '방문·시승 예정', seen: '실차 확인 완료', deal: '계약 협의', contract: '계약 완료', delivered: '출고 완료', closed: '상담 종료' };
export const LEAD_TYPES = { buy: '구매 상담', sell: '판매 상담', visit: '방문 예약', want: '희망 매물' };
export const LEAD_STATUS = {
  buy: { new: '신규', talk: '상담 중', visit: '방문 예정', contract: '계약', done: '출고 완료', lost: '종료' },
  sell: { new: '신규 접수', talk: '상담 중', inspect: '방문 진단', offer: '견적 제안', done: '매입 완료', hold: '보류', lost: '취소·불성립' },
  visit: { new: '신규', confirm: '예약 확정', done: '방문 완료', follow: '후속 상담 필요', contract: '계약', lost: '취소' },
  want: { new: '신규', talk: '상담 중', match: '매물 안내', contract: '계약', done: '출고 완료', lost: '종료' },
};
// 개인정보 수집·이용 동의 내용. 바꾸면 버전도 올린다
// 개인정보 처리방침 시행일(/privacy/). 회원 가입 때 본 판을 members.privacyVer로 남긴다
export const PRIVACY_VER = '2026-12-17';
// 제휴 매장 예약 때 받는 제3자 제공 동의 판(memberRequests.consent)
export const SHOP_CONSENT = '2026-12-17';
export const CONSENT = { ver: '2026-12-17', items: '이름, 연락처, 상담 내용(내 차 판매는 차량 정보와 사진 포함), 이번 방문의 이용 기록 번호와 유입 경로', purpose: '차량 구매·판매 상담과 방문 예약 안내', keep: '상담 종료 후 1년', deny: '동의하지 않아도 전화나 카카오톡으로 상담할 수 있습니다.' };
// 구매 판단에 바로 쓰는 확인된 정보만 배지로(고객이 먼저 찾는 순서: 무사고·FSD·배터리·하드웨어). 미확인 항목은 쓰지 않는다(상세에서 미확인으로 표시)
export const keyFacts = v => [v.condition?.accident?.v === 'none' && ['무사고', 'ok'], v.tesla?.ap === 'fsd' ? ['FSD 포함', 'fsd'] : v.tesla?.ap === 'eap' ? ['EAP 포함', 'fsd'] : '',
  v.ev?.soh != null && [`배터리 ${v.ev.soh}%`, ''], ['HW3', 'HW4'].includes(v.tesla?.hw) && [v.tesla.hw, '']].filter(Boolean);
