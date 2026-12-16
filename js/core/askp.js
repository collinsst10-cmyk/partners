// ASK PARTNERS: 이 매물 전용 질문과 답. 기본 답은 등록된 데이터로 바로 만든다(AI 호출 없음, 비용 0).
// 모델 비교·유지비처럼 일반 지식이 필요한 질문은 관리자가 검토해 공개한 답(vehicles/{id}/report/qa)이 있을 때만 보인다.
import { num } from './util.js';
import { HISTORY, fullName } from './model.js';
import { rankOptions } from './options.js';
import { confirmedOptions } from './model.js';
import { tierOf, TIERS } from './pricecomp.js';

const unk = x => x === 'unknown';
const ieyo = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이에요' : '예요'); };
// 답을 만든 근거 데이터의 서명. 데이터가 바뀌면 미리 만든 AI 답은 숨긴다
export function factSig(v) {
  const s = JSON.stringify([v.price, v.km, v.year, v.ev?.soh, v.ev?.range, Object.keys(HISTORY).map(k => v.condition?.[k]?.v), v.tesla?.hw, v.tesla?.ap, v.tesla?.applied, v.condition?.options, v.legal?.owners]);
  let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36);
}
// 모델별로 관리자가 AI 초안 → 검토 → 공개할 수 있는 질문
export const MODEL_QS = {
  'Model 3': ['하이랜드(신형)와 어떤 차이가 있나요?', '현재 주행거리에서 확인할 사항은 무엇인가요?'],
  'Model Y': ['구형과 주니퍼의 차이는 무엇인가요?', '가족용 차량으로 어떤 장점이 있나요?'],
  'Model X': ['팔콘윙 도어 관리 상태는 어떤가요?', '유지관리 시 고려할 사항은 무엇인가요?'],
  'Model S': ['리프레시 전후 어떤 차이가 있나요?', '유지관리 시 고려할 사항은 무엇인가요?'],
  common: ['구매 후 유지비는 얼마인가요?'],
};

/* 데이터로 답할 수 있는 질문만 고른다. a(ctx) → { c: 결론, r: 근거[], w: 고려할 점[], go, src } */
const QS = [
  ['price', '시세 대비 합리적인 가격인가요?', c => c.eval && c.eval.level !== 'none', c => {
    const e = c.eval, low = e.diff < 0;
    return { c: `${ieyo(e.label)}. 비교 매물 중앙값보다 ${num(Math.abs(e.diff))}만원 ${low ? '낮아요' : e.diff > 0 ? '높아요' : '같아요'}.`, r: [`비교 매물 ${e.n}대, ${num(e.lo)}~${num(e.hi)}만원`, `중앙값 ${num(Math.round(e.ref))}만원 (${e.pct > 0 ? '+' : ''}${e.pct}%)`, e.kind === 'deal' ? '실거래 가격 기준' : '판매 희망가(호가) 기준이라 실제 거래가와 다를 수 있어요'], w: e.level === 'high' ? ['옵션·배터리·사고 이력 차이를 함께 보세요'] : [], go: 'price', src: `${e.sources || '시세 비교'} · ${e.asOf} 기준` };
  }],
  ['battery', '배터리 상태는 괜찮나요?', c => c.v.ev?.soh != null || c.v.ev?.range > 0 || (c.rep?.items?.battery && !unk(c.rep.items.battery.s)), c => {
    const ev = c.v.ev || {}, b = c.rep?.items?.battery, r = [];
    if (ev.soh != null) r.push(`배터리 건강도 ${ev.soh}%${ev.sohDate ? ` (${ev.sohDate} 측정${ev.sohMethod ? `, ${ev.sohMethod}` : ''})` : ''}`);
    if (ev.range > 0) r.push(`완충 시 주행가능거리 약 ${num(ev.range)}km (계기판)`);
    // 점검 메모가 이미 위에 쓴 건강도 숫자만 되풀이하면 메모는 뺀다
    const bn = b?.note && !(ev.soh != null && String(b.note).replace(/\s/g, '').replace(/배터리|건강도|SOH|:/gi, '') === `${ev.soh}%`) ? b.note : '';
    if (b && !unk(b.s)) r.push(`대표 점검: ${({ ok: '양호', fair: '보통', note: '특이사항', check: '확인 필요' })[b.s]}${bn ? ` · ${bn}` : ''}`);
    if (ev.warranty) r.push(`배터리 보증: ${ev.warranty}`);
    return { c: ev.soh != null ? `측정한 배터리 건강도는 ${ev.soh}%예요.` : '확인된 배터리 정보를 정리했어요.', r, w: ['측정 시점의 값이며 앞으로의 상태를 보장하지는 않아요'], go: c.rep ? 'check' : 'spec', src: '매물 등록 정보' };
  }],
  ['cost', '예상 구매비용은 얼마인가요?', c => c.v.price > 0, c => {
    const x = c.calc(); if (!x) return null;
    return { c: `총 예상 구매비용은 약 ${num(x.total)}만원이에요.`, r: [`차량 가격 ${num(c.v.price)}만원`, ...x.items.slice(0, 2).map(([n, a]) => `${n} ${num(a)}만원`), x.cash ? '현금 구매 기준' : `할부 시 월 약 ${num(x.pay)}만원 (연 ${x.rate}% 가정)`], w: [x.full ? '취득세는 지역·감면에 따라 달라질 수 있어요' : '취득세·등록비는 상담 때 정확히 알려 드려요'], go: 'cost', src: 'PARTNERS 계산 기준' };
  }],
  ['strong', '이 차량만의 장점은 무엇인가요?', c => strengths(c).length > 1, c => ({ c: '확인된 강점을 모았어요.', r: strengths(c).slice(0, 4), w: [], go: c.keys.includes('why') ? 'why' : 'opts', src: '매물 등록 정보' })],
  ['hist', '사고나 보험 이력은 어떤가요?', c => Object.keys(HISTORY).some(k => !unk(c.v.condition[k].v)), c => {
    const h = c.v.condition, bad = Object.keys(HISTORY).filter(k => h[k].v === 'yes'), none = Object.keys(HISTORY).filter(k => h[k].v === 'none'), un = Object.keys(HISTORY).filter(k => unk(h[k].v));
    return { c: bad.length ? `${bad.map(k => HISTORY[k]).join(', ')}이 있어요.` : h.accident.v === 'none' ? '사고 이력이 없는 차량이에요.' : '확인된 이력을 정리했어요.', r: [...bad.map(k => `${HISTORY[k]}: ${h[k].note || '있음'}`), none.length && `없음 확인: ${none.map(k => HISTORY[k].replace(' 이력', '')).join(', ')}`].filter(Boolean).slice(0, 4), w: un.length ? [`아직 미확인: ${un.map(k => HISTORY[k].replace(' 이력', '')).join(', ')}`] : [], go: 'hist', src: [c.v.legal?.histSrc, c.v.legal?.histAt && `${c.v.legal.histAt} 기준`].filter(Boolean).join(' · ') || '매물 등록 정보' };
  }],
  ['check', '구매 전 확인할 사항은 무엇인가요?', () => true, c => {
    const r = [], h = c.v.condition, it = c.rep?.items || {};
    Object.entries(it).filter(([, x]) => ['note', 'check'].includes(x.s)).slice(0, 2).forEach(([, x]) => x.note && r.push(x.note));
    if (c.rep?.cons) r.push(String(c.rep.cons).split(/\n+/)[0]);
    const un = Object.keys(HISTORY).filter(k => unk(h[k].v)); if (un.length) r.push(`미확인 이력: ${un.map(k => HISTORY[k].replace(' 이력', '')).join(', ')}`);
    if (c.v.ev?.soh == null && c.v.fuel === '전기') r.push('배터리 건강도는 실차에서 함께 확인해요');
    r.push('실차에서 외관·하부·충전 상태를 직접 보세요');
    return { c: '실제로 보기 전에 이것만 챙기세요.', r: r.slice(0, 4), w: [], go: 'visit', src: c.rep?.checkedAt ? `대표 점검 ${c.rep.checkedAt}` : '매물 등록 정보' };
  }],
  ['similar', '비슷한 가격의 다른 매물이 있나요?', c => c.v.price > 0, null],
];
function strengths(c) {
  const v = c.v, r = [], o = rankOptions(confirmedOptions(v)).filter(x => x.tier <= 2).map(x => x.name);
  if (o.length) r.push(`옵션: ${o.slice(0, 3).join(', ')}`);
  if (v.ev?.soh >= 90) r.push(`배터리 건강도 ${v.ev.soh}%`);
  if (v.condition.accident.v === 'none') r.push('무사고 확인');
  if (v.legal?.owners === 1) r.push('1인 소유');
  if (c.eval && ['great', 'good'].includes(c.eval.level)) r.push(c.eval.label);
  if (v.km != null && v.year && v.km / Math.max(1, new Date().getFullYear() - v.year + 1) < 12000) r.push(`연 평균 주행 적음 (${num(v.km)}km)`);
  return r;
}
export function questions(c) {
  const pub = (c.qa?.items || []).filter(x => x.q && x.c && c.qa.sig === factSig(c.v)).map((x, i) => ({ k: 'qa' + i, q: x.q, pre: x }));
  const base = QS.filter(([, , ok]) => ok(c)).map(([k, q]) => ({ k, q }));
  // 가격·배터리·장점을 먼저, 공개한 모델 질문은 그다음
  return [...base.slice(0, 3), ...pub, ...base.slice(3)];
}
// 질문 목록 오른쪽에 미리 보여 줄 짧은 값(등록·확인된 데이터만). 없으면 빈 값
export function peek(k, c) {
  const v = c.v, ev = v.ev || {};
  if (k === 'price') { const t = tierOf(c.eval); return t ? TIERS[t].en : ''; } // 시세 화면과 같은 이름(PREMIUM·BALANCED·SMART)
  if (k === 'battery') return ev.soh != null ? `SOH ${ev.soh}%` : ev.range > 0 ? `${num(ev.range)}km` : '';
  if (k === 'cost') { const x = v.price > 0 && c.calc?.(); return x?.total ? `약 ${num(x.total)}만원` : ''; }
  if (k === 'strong') { const n = Math.min(4, strengths(c).length); return n ? `${n}가지` : ''; }
  if (k === 'hist') return v.condition?.accident?.v === 'none' && !Object.keys(HISTORY).some(x => v.condition[x]?.v === 'yes') ? '무사고' : '';
  return '';
}
export function answer(k, c) {
  const x = QS.find(q => q[0] === k); return x?.[3] ? x[3](c) : null;
}
// 비슷한 가격(±15%)의 판매 중 차량
export function similar(v, list) {
  return (list || []).filter(x => x.id !== v.id && x.status === 'available' && x.price > 0 && Math.abs(x.price - v.price) / v.price <= .15).sort((a, b) => (a.model === v.model ? -1 : 0) - (b.model === v.model ? -1 : 0) || Math.abs(a.price - v.price) - Math.abs(b.price - v.price)).slice(0, 3).map(x => ({ id: x.id, name: fullName(x), price: x.price, km: x.km, year: x.year }));
}
// 자유 질문 정규화(같은 질문 재사용)
export const normQ = q => String(q || '').replace(/\s+/g, ' ').replace(/[?？!.~]+$/g, '').trim().slice(0, 200);
