// 기록에 남은 짧은 영문 값(유입·화면·가격 조건)을 화면에 보일 한국어로 바꾼다. 저장값과 집계 기준은 그대로 두고 표시할 때만 쓴다
import { SHARE_SRC } from '../../js/core/track.js';
import { num } from '../../js/core/util.js';

const SRC = { ...SHARE_SRC, referral: '지인 소개', naver: '네이버', google: '구글', daum: '다음', bing: '빙', facebook: '페이스북', threads: '스레드', tiktok: '틱톡', ad: '광고', ads: '광고', qr: 'QR 코드' };
const MED = { video: '영상', social: 'SNS', member: '회원 링크', paid: '광고', cpc: '광고', organic: '검색', share: '공유' };
const HOST = [[/kakao|kko\.to/, '카카오톡'], [/youtu/, '유튜브'], [/instagram/, '인스타그램'], [/facebook|fb\./, '페이스북'], [/naver/, '네이버'], [/google/, '구글'], [/daum/, '다음']];
const srcWord = s => SRC[String(s).toLowerCase()] || HOST.find(([re]) => re.test(String(s).toLowerCase()))?.[1] || s;
// 유입: '유튜브 · 영상', '지인 소개', '네이버'(이전 사이트 주소), 없으면 '직접 접속'
export const srcName = s => {
  if (!s?.source) return s?.ref ? srcWord(s.ref) : '직접 접속';
  const a = srcWord(s.source), m = s.medium ? MED[String(s.medium).toLowerCase()] || s.medium : '';
  return !m || s.source === 'referral' || m === a ? a : `${a} · ${m}`;
};
const PAGE = { home: 'HOME', buy: '매물조회', cars: '매물조회', car: '차량 상세', contact: '상담문의', visit: '방문 예약', want: '희망 매물', intent: '구매 의사', sell: '내 차 판매', club: 'MEMBERS', care: '사후관리', find: '차량 찾기', wish: '관심차량', compare: '차량 비교', cost: '구매 비용', chat: '채팅', guide: '가이드', reviews: '후기', story: '이야기', for: '맞춤 제안', report: '점검 리포트', shop: '제휴 매장', privacy: '개인정보' };
export const pageName = p => PAGE[p] || p;
// 가격 조건 '0-5000' → '5,000만원 이하', '3000-5000' → '3,000~5,000만원', '5000-' → '5,000만원 이상'. 다른 값은 그대로
export const condName = v => {
  const m = /^(\d*)-(\d*)$/.exec(String(v)); if (!m) return v; const [lo, hi] = [+m[1], +m[2]];
  return lo && hi ? `${num(lo)}~${num(hi)}만원` : hi ? `${num(hi)}만원 이하` : lo ? `${num(lo)}만원 이상` : v;
};
// 검색 조건 묶음을 한 줄로: { model, price, year, km } → 'Model X, 5,000만원 이하, 2022년 이후'
export const condText = q => Object.entries(q || {}).map(([k, v]) => k === 'year' && +v ? `${v}년 이후` : k === 'km' && +v ? `${num(v)}km 이하` : k === 'price' ? condName(v) : v).filter(Boolean).join(', ');
