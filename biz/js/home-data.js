import { toMs } from '../../js/core/util.js';
import { isListed, publishProblems } from '../../js/core/model.js';
import { count } from '../../admin/js/data.js';
import { aggregate } from '../../admin/js/interest-calc.js';

const DAY = 864e5, KST = 9 * 3600e3;
export const koreaDay = ms => new Date(ms + KST).toISOString().slice(0, 10);
export const youtubeSource = src => /^(?:youtube(?:\.com)?|youtu\.be|(?:www\.|m\.)youtube\.com)$/i.test(src?.source || src?.ref || '');
const contact = e => ['tel', 'kakao', 'consult'].includes(e.t)
  || e.t === 'cta' && ['car:consult', 'car:visit'].includes(e.page)
  || e.t === 'ask' && e.page === 'ask:header';

export function audience(records, days, now) {
  const end = Math.floor((now + KST) / DAY) * DAY - KST;
  const start = end - (days - 1) * DAY;
  const previous = records.filter(e => e.at >= start - days * DAY && e.at < now - days * DAY);
  const current = records.filter(e => e.at >= start && e.at <= now);
  const prior = new Set(records.filter(e => e.at < start && e.vid).map(e => e.vid));
  const known = new Set(current.map(e => e.vid).filter(Boolean));
  const visitors = rows => new Set(rows.map(e => e.vid || e.sid).filter(Boolean)).size;
  const sessions = rows => new Set(rows.map(e => e.sid).filter(Boolean)).size;
  const sources = new Map();
  for (const e of current) if (e.sid && !sources.has(e.sid)) sources.set(e.sid,
    youtubeSource(e.src) ? 'YouTube' : e.src?.source || e.src?.ref || '직접 방문');
  const recent = records.filter(e => e.at >= now - 30 * 60e3 && e.at <= now);
  const bins = days === 1 ? 24 : days, step = days === 1 ? 3600e3 : DAY;
  const series = Array.from({ length: Math.min(bins, Math.floor((now - start) / step) + 1) }, () => new Set());
  for (const e of current) if (e.vid || e.sid) series[Math.floor((e.at - start) / step)]?.add(e.vid || e.sid);
  const before = visitors(previous), total = visitors(current);
  return {
    total, sessions: sessions(current), recent: visitors(recent),
    change: before && records.some(e => e.at < start - days * DAY) ? Math.round((total - before) / before * 100) : null,
    series: series.map(s => s.size), returning: [...known].filter(v => prior.has(v)).length,
    fresh: [...known].filter(v => !prior.has(v)).length,
    actions: [current.filter(e => e.t === 'view').length, current.filter(e => e.t === 'wish').length,
      current.filter(contact).length, records.some(e => e.t === 'cta' && e.page === 'purchase_slider_complete')
        ? current.filter(e => e.t === 'cta' && e.page === 'purchase_slider_complete').length : null],
    sources: count([...sources.values()], v => v).slice(0, 3),
    youtube: [...sources.values()].filter(x => x === 'YouTube').length,
    youtubeConsults: current.filter(e => e.t === 'lead' && e.page !== 'intent' && youtubeSource(e.src)).length,
  };
}

// 보유 재고 = 판매 중 + 계약 진행. HOME 숫자와 매물조회 필터(#/cars/model·age·hidden·fix)가 같은 기준을 쓴다
export const inStock = v => ['available', 'contract'].includes(v.status);
// 보유 기간: 등록일(createdAt) 하나로만 센다. 매입일(vehicleFinance)은 관리자 전용이고 일부 차량만 있어 섞지 않는다
export const ageDays = (v, now = Date.now()) => toMs(v.createdAt) ? Math.floor((now - toMs(v.createdAt)) / DAY) : null;
export const AGE_KEYS = ['0', '30', '60', 'none'];
export const ageKey = (v, now) => { const d = ageDays(v, now); return d === null ? 'none' : d < 30 ? '0' : d < 60 ? '30' : '60'; };
// 차량 정보 보완 필요: 공개에 필요한 차량별 항목(사진·개인정보 확인·법정 게재·기본 정보) 중 빠진 것. 딜러 공통 정보·번호판(비공개 문서)·공개 여부는 뺀다
export const missingInfo = v => publishProblems({ ...v, legal: v.legal || {} }, null, null, null)
  .filter(p => p.tab !== 'dealer' && !['pub', 'status', 'plate'].includes(p.key));

export function inventory(vehicles, records, now) {
  const all = vehicles.filter(v => !v.isTest && !v.deletedAt);
  const stock = all.filter(inStock);
  const selling = stock.filter(v => v.status === 'available').length;
  const published = stock.filter(isListed).length;
  const ages = [0, 0, 0, 0];
  for (const v of stock) ages[AGE_KEYS.indexOf(ageKey(v, now))]++;
  const month = koreaDay(now).slice(0, 7);
  const interest = records && aggregate(records, now);
  // 관심 차량 TOP 3: HOME에서는 보여 주지 않지만 데이터 분석 메뉴가 쓰도록 그대로 계산해 둔다
  const favorites = interest && stock.map(v => ({ v, n: interest.get(v.id)?.now || 0 }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
  return {
    total: stock.length, selling, published, hidden: stock.length - published, rate: stock.length ? Math.round(100 * published / stock.length) : null,
    contract: stock.length - selling, added: all.filter(v => toMs(v.createdAt) && koreaDay(toMs(v.createdAt)).startsWith(month)).length,
    models: ['S', '3', 'X', 'Y'].map(m => [m, stock.filter(v => v.model === 'Model ' + m).length]),
    ages: ['30일 미만', '30~59일', '60일 이상', '등록일 미상'].map((s, i) => [s, ages[i]]), favorites,
    long: ages[1] + ages[2], fix: stock.filter(v => missingInfo(v).length).length,
  };
}

// 상담 현황 분류(0 신규·1 상담 중·2 방문 예약·3 후속 연락, -1 끝난 문의). HOME 숫자와 상담문의 목록 필터가 함께 쓴다
export function consultKind(lead, date) {
  if (lead.isTest || ['done', 'lost', 'contract'].includes(lead.status)) return -1;
  const visit = lead.detail?.slotDate || lead.detail?.visitDate;
  if (lead.status === 'new') return 0;
  if (['confirm', 'visit'].includes(lead.status) || visit && visit >= date) return 2;
  if (lead.status === 'follow' || lead.nextAt) return 3;
  return 1;
}
// 다음 연락일이 오늘이거나 지난 문의(끝난 문의 제외)
export const callDue = (lead, date) => !!lead.nextAt && lead.nextAt <= date && !lead.isTest && !['done', 'lost', 'contract'].includes(lead.status);

export function consultations(leads, now) {
  const date = koreaDay(now), totals = [0, 0, 0, 0];
  for (const lead of leads) { const k = consultKind(lead, date); if (k >= 0) totals[k]++; }
  return totals;
}
