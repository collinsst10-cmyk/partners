// 데이터 제공업체 목록. 업체를 추가하려면 encarapi.js 와 같은 모양의 파일을 만들어 여기에 등록한다
//   id, name, status('ready'|'planned'), quota, policy, provides
//   request(page)  -> { path, query }            보낼 요청
//   headers(key)   -> 인증 머리글
//   parse(json)    -> { total, items: 공통 매물[], fields: 실제로 온 항목 } (형식이 다르면 MarketError('format'))
import { encarapi } from './encarapi.js';
const planned = (id, name, note) => ({ id, name, status: 'planned', note });
export const PROVIDERS = [
  encarapi,
  planned('xapi', 'XAPI Korea (엔카·KB차차차·K카)', '무료 월 500회, 분당 5회, 요청당 최대 50대. 약관은 공개되어 있으나 원본 재배포를 금지한다'),
  planned('kbchachacha', 'KB차차차', '직접 제공 계약 확인 필요'),
  planned('kcar', 'K카', '직접 제공 계약 확인 필요'),
  planned('carisyou', '카이즈유', '제공 계약 확인 필요'),
  planned('nicednr', 'NICE D&R', '제공 계약 확인 필요'),
  planned('molit', '국토교통부 자동차 공공데이터', '공공데이터포털 이용 신청 필요'),
  planned('partners', 'PARTNERS 자체 거래', '매입·판매 기록은 관리자 자료에서 직접 사용 중'),
];
export const provider = id => PROVIDERS.find(p => p.id === id) || null;
