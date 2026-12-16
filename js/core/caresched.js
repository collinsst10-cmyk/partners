// 테슬라 관리 주기·보증 계산(MY TESLA CARE, 업무앱 회원 케어 기록이 같이 쓴다)
// 근거(2026-12 확인): 테슬라 Model 3·Y·S 설명서 '정비 주기'(위치 교환 10,000km 또는 홈 깊이 차 1.5mm, 에어컨 필터 2년, HEPA 3년, 와이퍼 1년,
// 캘리퍼 청소·윤활 1년(겨울 제설제 지역), 브레이크액 점검 4년), '타이어 관리'(홈 3mm·겨울 4mm, 6년), 테슬라 코리아 보증 안내(기본 4년·80,000km,
// 배터리·구동장치 8년·모델별 거리·용량 70%). 주기는 일반적인 운행 기준이며 차의 정비 메뉴와 테슬라 앱이 우선한다
export const CARE = { tire: '타이어 교체', rotation: '타이어 위치 교환', battery: '배터리 진단', filter: '에어컨 필터', hepa: 'HEPA 필터', wiper: '와이퍼', caliper: '브레이크 캘리퍼 청소', brakefluid: '브레이크액 점검', brake: '브레이크 점검', etc: '기타 정비' };
// m: 개월 주기, km: 거리 주기, only: 해당 모델만
export const SCHED = [
  { k: 'filter', m: 24, s: '2년마다', diy: true },
  { k: 'hepa', m: 36, s: '3년마다', only: ['Model S', 'Model X', 'Model Y'] },
  { k: 'wiper', m: 12, s: '1년마다' },
  { k: 'caliper', m: 12, s: '1년마다 · 겨울 제설제' },
  { k: 'brakefluid', m: 48, s: '4년마다' },
];
export const ROTATE_KM = 10000, TIRE_YEARS = 6;
// 업무앱이 기록할 때 다음 예정일을 자동으로 잡는 개월 수. 위치 교환은 거리 기준이라 확인 알림용 6개월(배터리 진단은 PARTNERS 관리 주기)
export const NEXT_M = { tire: { t: 'rotation', m: 6 }, rotation: { m: 6 }, battery: { m: 12 }, brake: { m: 12 }, ...Object.fromEntries(SCHED.map(x => [x.k, { m: x.m }])) };
export const schedFor = model => SCHED.filter(x => !x.only || x.only.includes(model));

const DAY = 864e5;
export const ms = s => { const m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(String(s || '')); return m ? new Date(+m[1], m[2] - 1, +(m[3] || 1)).getTime() : 0; };
export const addM = (t, m) => { const d = new Date(t); d.setMonth(d.getMonth() + m); return d.getTime(); };
// 지금 주행거리: 회원이 넣거나 찍은 값(odo) → 구매 때 값
export const kmNow = (c, odo) => Number(odo?.km) > 0 ? { km: +odo.km, at: odo.at, mine: true } : Number(c?.km) > 0 ? { km: +c.km, at: ms(c.purchasedAt), mine: false } : null;
// 마지막 기록(같은 차, 같은 종류). 새 타이어로 바꾸면 위치 교환도 새로 센다
export const lastOf = (recs, k) => recs.filter(r => r.kind === k || (k === 'rotation' && r.kind === 'tire')).sort((a, b) => ms(b.date) - ms(a.date))[0] || null;
// 주기 항목 상태: 기록이 없으면 날짜를 지어내지 않는다(due 없음)
export function itemState(x, recs, now = Date.now()) {
  const r = lastOf(recs, x.k); if (!r || !ms(r.date)) return { x, r: null };
  const from = ms(r.date), due = addM(from, x.m);
  return { x, r, from, due, p: Math.min(100, Math.max(0, Math.round((now - from) / (due - from) * 100))), left: Math.ceil((due - now) / DAY) };
}
// 위치 교환: 마지막 기록의 km + 10,000km. 지금 주행거리가 있어야 남은 거리를 보인다
export function rotation(recs, km) {
  const r = lastOf(recs, 'rotation'); if (!r) return { r: null };
  const base = Number(r.km) > 0 ? +r.km : 0, cur = km?.km || 0;
  if (!base || !cur || cur < base) return { r };
  const used = cur - base;
  return { r, left: ROTATE_KM - used, p: Math.min(100, Math.round(used / ROTATE_KM * 100)) };
}
// DOT 끝 4자리(주·연) → 제조 시점과 나이(년)
export function tireAge(dot, now = Date.now()) {
  const m = /^(\d{2})(\d{2})$/.exec(String(dot || '')); if (!m) return null;
  const t = new Date(2000 + +m[2], 0, 1).getTime() + (+m[1] - 1) * 7 * DAY;
  return { t, years: Math.max(0, (now - t) / (365.25 * DAY)), label: `${2000 + +m[2]}년 ${+m[1]}주차` };
}
// 배터리·구동장치 보증 거리: S·X 240,000km, 후륜(RWD·Standard) 160,000km, 롱레인지·퍼포먼스 192,000km. 모르면 거리 없이 기간만
const battKm = c => { const m = c?.model || '', t = `${c?.trim || ''} ${c?.name || ''}`;
  if (/Model [SX]/.test(m)) return 240000;
  if (/Long|Performance|롱레인지|퍼포먼스|LR\b/i.test(t)) return 192000;
  if (/RWD|Standard|스탠다드|후륜|SR\+?/i.test(t)) return 160000;
  return 0; };
// 보증: 최초 등록일 기준(테슬라 기준은 첫 인도일. 정확한 날짜는 테슬라 앱). 거리는 지금 주행거리가 있을 때만 비교
export function warranty(c, km, now = Date.now()) {
  const s = ms(c?.firstReg); if (!s) return null;
  const one = (y, lim) => { const end = addM(s, y * 12), kmOver = lim && km?.km >= lim; return { end, km: lim, over: now > end || kmOver, p: Math.min(100, Math.round((now - s) / (end - s) * 100)), left: end - now }; };
  return { basic: one(4, 80000), batt: one(8, battKm(c)) };
}
// 남은 기간 글: 3년 7개월 / 5개월 / 종료
export const leftText = ms0 => { if (ms0 <= 0) return '종료'; const mo = Math.floor(ms0 / (30.44 * DAY)), y = Math.floor(mo / 12), m = mo % 12; return y ? `${y}년${m ? ` ${m}개월` : ''}` : mo ? `${mo}개월` : `${Math.ceil(ms0 / DAY)}일`; };
// 공기압: 네 바퀴 중 가장 높은 값보다 3psi(0.2bar, 20kPa) 이상 낮은 바퀴. 권장 공기압은 차 문 옆 표시를 따른다(지어내지 않음)
export const lowTires = s => { const ks = ['fl', 'fr', 'rl', 'rr'].filter(k => Number(s?.[k]) > 0); if (ks.length < 2) return [];
  const mx = Math.max(...ks.map(k => +s[k])), gap = s.unit === 'bar' ? .2 : s.unit === 'kPa' ? 20 : 3; return ks.filter(k => mx - s[k] >= gap); };
// 완충 환산 거리: 지금 주행 가능 거리 ÷ 잔량(%). 잔량 30% 미만은 오차가 커서 쓰지 않는다
export const fullRange = s => Number(s?.pct) >= 30 && Number(s?.range) > 0 ? Math.round(s.range / s.pct * 100) : 0;
