// 교체·재구매 연락 시점(v4.37): 오너 회원의 보유 기간·주행거리·보증 종료·관심 활동을 보고, 대표가 먼저 연락하면 좋은 회원을 고른다.
// 고객에게 자동으로 보내지 않는다. 전화·문자 버튼은 대표 휴대폰 앱을 열 뿐이고, 누르면 연락한 날만 남겨 90일 동안 목록에서 뺀다.
// 기록에 있는 값만 쓴다(가격·시세·혜택을 지어내지 않음). 보증은 최초 등록일, 거리는 회원이 넣거나 찍은 값 → 구매 때 값(caresched.js)
import { toMs } from '../../js/core/util.js';
import { warranty, kmNow, leftText, ms } from '../../js/core/caresched.js';

const DAY = 864e5, MON = 30.44 * DAY;
export const SNOOZE = 90 * DAY; // 연락한 뒤 다시 띄우기까지
export const HOLD_Y = 3, KM_HIGH = 100000, KM_WARN = 72000; // 보유 3년, 주행 10만km, 기본 보증 8만km 전 8천km
const yrs = t => { const mo = Math.floor(t / MON), y = Math.floor(mo / 12), m = mo % 12; return `${y}년${m ? ` ${m}개월` : ''}`; };
const man = km => `${(Math.floor(km / 1000) / 10).toLocaleString('ko-KR')}만km`;

// 차 한 대의 이유들. s: 정렬 점수, t: 목록 한 줄, m: 문자 한 문장(사실만)
export function reasons(m, c, now = Date.now()) {
  const out = [], km = kmNow(c, m.odo?.[c.id] || (m.scan?.[c.id]?.odo ? { km: m.scan[c.id].odo, at: m.scan[c.id].at } : null)), w = warranty(c, km, now);
  if (w) {
    const b = w.basic, left = b.end - now;
    if (left > 0 && left <= 6 * MON) out.push({ k: 'basic', s: 40, t: `기본 보증 ${leftText(left)} 남음`, m: `기본 보증이 ${leftText(left)} 남았어요` });
    else if (left <= 0 && -left <= 6 * MON) out.push({ k: 'basic', s: 30, t: '기본 보증 끝남', m: '기본 보증 기간이 끝났어요' });
    const bl = w.batt.end - now;
    if (bl > 0 && bl <= 12 * MON) out.push({ k: 'batt', s: 35, t: `배터리 보증 ${leftText(bl)} 남음`, m: `배터리 보증이 ${leftText(bl)} 남았어요` });
  }
  if (km?.km >= KM_WARN && km.km < 80000 && !out.some(x => x.k === 'basic')) out.push({ k: 'km8', s: 35, t: `주행 ${man(km.km)} · 보증 8만km 앞`, m: `주행거리가 ${man(km.km)}로 기본 보증 8만km에 가까워요` });
  else if (km?.km >= KM_HIGH) out.push({ k: 'km', s: 20, t: `주행 ${man(km.km)}`, m: `주행거리가 ${man(km.km)}를 넘었어요` });
  const held = ms(c.purchasedAt) ? now - ms(c.purchasedAt) : 0;
  if (held >= HOLD_Y * 12 * MON) out.push({ k: 'hold', s: 25, t: `보유 ${yrs(held)}`, m: `함께한 지 ${yrs(held).replace(/ \d+개월$/, '')}이 지났어요` });
  return out;
}
// 회원 단위 관심 활동: 판매 중인 차를 담아 둠, 입고 알림 모델
function interest(m, onSale) {
  const out = [], wish = (m.wish || []).filter(w => onSale.has(w.i)).length, want = (m.want || []).filter(Boolean);
  if (wish) out.push({ k: 'wish', s: 30, t: `관심차 ${wish}대 담음`, m: `담아 두신 관심 차량이 아직 판매 중이에요` });
  if (want.length) out.push({ k: 'want', s: 25, t: `입고 알림 ${want.join('·')}`, m: `${want[0]} 입고 소식을 먼저 알려 드릴 수 있어요` });
  return out;
}
export const contacted = (m, now = Date.now()) => toMs(m.sw?.at) > 0 && now - toMs(m.sw.at) < SNOOZE;
// 연락할 오너: 인증 회원(직원·개발자 ID 제외) 중 이유가 있는 회원. 점수 높은 순. 최근 90일 안에 연락한 회원은 뺀다
export function due(members, vehicles = [], now = Date.now()) {
  const onSale = new Set(vehicles.filter(v => !v.deletedAt && !v.isTest && v.status === 'available').map(v => v.id));
  return members.filter(m => m.status === 'verified' && !m.loginId && !m.isTest && !contacted(m, now)).map(m => {
    const cars = (m.cars || []).map(c => ({ c, r: reasons(m, c, now) })), top = cars.sort((a, b) => sum(b.r) - sum(a.r))[0];
    const r = [...(top?.r || []), ...interest(m, onSale)].sort((a, b) => b.s - a.s);
    return { m, c: top?.c || null, r, s: sum(r) };
  }).filter(x => x.r.length).sort((a, b) => b.s - a.s);
}
const sum = r => r.reduce((a, x) => a + x.s, 0);
export const line = x => x.r.map(r => r.t).join(' · ');
// 문자: 가장 큰 이유 한 문장 + 부담 없는 연락 권유. 가격·혜택은 넣지 않는다(대표가 통화로 안내)
export const smsText = x => [`[PARTNERS] ${x.m.name ? `${x.m.name}님, ` : ''}안녕하세요. PARTNERS입니다.`,
  `${x.c?.name ? `타고 계신 ${x.c.name}, ` : ''}${x.r[0].m}.`,
  '지금 차 상태 점검이나 다음 테슬라가 궁금하시면 편하게 연락 주세요.'].join('\n');
// 연락 기록: 회원 문서 sw(연락한 때·횟수·이유 키만). 메모 같은 글은 남기지 않는다(회원 본인도 자기 문서를 읽을 수 있다)
export const logPatch = (x, how, now = Date.now()) => ({ sw: { at: now, n: (x.m.sw?.n || 0) + 1, how, why: x.r.map(r => r.k).slice(0, 4) } });
