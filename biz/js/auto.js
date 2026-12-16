// 업무앱 자동 처리(AI 비서). 대표가 누르던 반복 단계를 앱이 대신한다
// 방문 예약: 고객이 고른 시간이 영업 요일·시간 안이고 비어 있으면 바로 확정한다(다른 확정과 겹치면 그대로 두고 대표가 본다)
import { bookingTimes, bookingDays } from '../../js/core/suite-api.js';

const done = new Set();
export async function autoVisits(list) {
  const want = (list || []).filter(l => l.type === 'visit' && l.status === 'new' && !l.detail?.slotDate && /^\d\d:\d\d$/.test(l.detail?.visitTime || '') && !done.has(l.id));
  if (!want.length) return 0;
  const S = await import('../../admin/js/suite.js'), B = await S.getBooking(), days = new Set(bookingDays(B)), times = new Set(bookingTimes(B));
  let n = 0;
  for (const l of want) {
    done.add(l.id); const d = l.detail.visitDate, t = l.detail.visitTime;
    if (!days.has(d) || !times.has(t)) continue;
    try { await S.bookLead(l, { d, t }, { status: 'confirm' }, `자동 확정: ${d} ${t}`); n++; }
    catch (e) { if (!(e instanceof S.SlotTaken)) console.warn('방문 예약 자동 확정 실패', l.id, e); }
  }
  return n;
}
