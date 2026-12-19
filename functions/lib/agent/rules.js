// AI AGENT 1.0(v5.60) 규칙. 서버가 Firestore에 쓰기 전 판단만 한다(저장·호출 없음 → 에뮬레이터 없이 시험).
// 업무 2가지: reply = 신규 구매 문의 첫 응답(미응답), follow = 다음 연락일(leads.nextAt·customers.nextAt) 후속 연락.
// 집계·기한·조건 비교는 이 코드가 하고, AI는 대표가 켠 경우에만 문의 정리(기존 leadnote 작업)에 쓴다.
import { redact } from '../aicenter/redact.js';

export const TYPES = { reply: '신규 문의 응답', follow: '후속 연락' };
// 끝난 상담(연락 추천 제외). 고객 관리(customers)는 단계(stage) 기준
export const LEAD_CLOSED = ['done', 'lost', 'contract'], CUST_CLOSED = ['contract', 'delivered', 'closed'];
// 기본값은 전부 꺼짐: 켜기 전에는 업무를 만들지 않고, 유료 AI·푸시도 없다
export const DEFAULTS = Object.freeze({ enabled: false, paused: false, replyMin: 60, briefHour: 9, briefPush: false, aiAuto: false, aiMonthWon: 15000, srvMonthWon: 5000, alerts: [70, 90] });
const int = (v, lo, hi, d) => Number.isInteger(+v) && v !== null && v !== '' && +v >= lo && +v <= hi ? +v : d;
export function normalize(raw = {}) {
  const r = raw || {};
  return { enabled: r.enabled === true, paused: r.paused === true, replyMin: int(r.replyMin, 10, 1440, 60), briefHour: int(r.briefHour, 6, 22, 9), briefPush: r.briefPush === true,
    aiAuto: r.aiAuto === true, aiMonthWon: int(r.aiMonthWon, 0, 15000, 15000), srvMonthWon: int(r.srvMonthWon, 0, 5000, 5000), alerts: [70, 90] };
}
// 대표만 바꾸는 값(비용·무인 유료 호출·푸시). 개발자·직원은 읽기만
export const OWNER_KEYS = ['enabled', 'paused', 'replyMin', 'briefHour', 'briefPush', 'aiAuto', 'aiMonthWon', 'srvMonthWon'];

export const kstDay = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10);
export const kstHour = t => new Date(t + 9 * 36e5).getUTCHours();
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const dayStart = d => Date.parse(`${d}T00:00:00+09:00`);
export const addDays = (d, n) => kstDay(dayStart(d) + n * 864e5);
// 업무 번호 = 유형 + 원본 + 원본 버전(후속 연락은 연락일 = 일정 회차). 같은 이벤트가 두 번 와도 같은 번호라 한 건만 생긴다
export const taskId = (type, kind, id, ver) => `${type}_${kind}_${id}_${String(ver).replace(/[^\w-]/g, '')}`.slice(0, 140);
export const srcOf = (kind, id) => `${kind}:${id}`;

const isTest = d => d?.isTest === true;
// 원본에서 지금 있어야 할 업무(현재 문서 기준: 늦게 온 이벤트·순서가 바뀐 이벤트도 같은 결과)
export function wanted(kind, id, d, conf, now) {
  if (!d || isTest(d) || d.noContact === true) return [];
  const out = [];
  if (kind === 'L') {
    if (LEAD_CLOSED.includes(d.status)) return [];
    const at = +d.createdAt?.toMillis?.() || +d.createdAt || now;
    // 신규 구매 문의(구매 상담·희망 매물, 고객이 남긴 접수)만 첫 응답 업무
    if (d.origin === 'web' && ['buy', 'want'].includes(d.type) && d.status === 'new' && !(d.log?.length)) out.push({ id: taskId('reply', 'L', id, 1), type: 'reply', src: srcOf('L', id), ver: '1', due: at + conf.replyMin * 60e3 });
    if (DAY_RE.test(d.nextAt || '') && d.type !== 'sell') out.push({ id: taskId('follow', 'L', id, d.nextAt), type: 'follow', src: srcOf('L', id), ver: d.nextAt, due: dayStart(d.nextAt) });
  } else if (kind === 'C') {
    if (CUST_CLOSED.includes(d.stage)) return [];
    if (DAY_RE.test(d.nextAt || '')) out.push({ id: taskId('follow', 'C', id, d.nextAt), type: 'follow', src: srcOf('C', id), ver: d.nextAt, due: dayStart(d.nextAt) });
  }
  return out;
}
// 처리 직전 재확인: 원본이 끝났거나 연락일이 바뀌었거나 이미 응대했으면 이 업무는 실행하지 않는다
// 반환: null(그대로) | { st: 'done'|'void', why }
export function recheck(task, d) {
  if (!d) return { st: 'void', why: 'gone' };
  const [kind] = task.src.split(':');
  if (isTest(d)) return { st: 'void', why: 'test' };
  if (d.noContact === true) return { st: 'void', why: 'optout' };
  if (kind === 'L' && LEAD_CLOSED.includes(d.status) || kind === 'C' && CUST_CLOSED.includes(d.stage)) return { st: 'void', why: 'closed' };
  if (task.type === 'reply') {
    // 완료는 실제 응대 기록(상담 기록 log 추가) 또는 상태 변경(대표·직원이 상담 시작)만 인정한다. 초안 열람·복사는 완료가 아니다
    if ((d.log?.length || 0) > (task.logN || 0)) return { st: 'done', why: 'record' };
    if (d.status !== 'new') return { st: 'done', why: 'status' };
  }
  if (task.type === 'follow' && d.nextAt !== task.ver) return { st: 'void', why: d.nextAt ? 'moved' : 'cleared' };
  return null;
}
export const WHY = { gone: '원본 삭제', test: '시험 자료', optout: '연락 거부', closed: '상담 종료', record: '응대 기록', status: '상담 시작', moved: '연락일 변경', cleared: '연락일 삭제', manual: '연락 완료 입력', snooze: '다시 알림' };

// 기한 구분(한국 날짜): late = 기한 지남, today = 오늘, later = 이후
export function dueClass(t, now) {
  if (t.type === 'reply') return now > t.due ? 'late' : 'today';
  const d = kstDay(t.due), td = kstDay(now);
  return d < td ? 'late' : d === td ? 'today' : 'later';
}
// 우선순위: 기한 지남(오래된 순) → 미응답 문의 → 오늘 연락
export const order = (a, b, now) => { const r = x => ({ late: 0, today: 1, later: 2 })[dueClass(x, now)] * 2 + (x.type === 'reply' ? 0 : 1); return r(a) - r(b) || a.due - b.due; };

// 브리핑(하루 한 번): 규칙 집계만. 매출·고객 정보 없음. who = 담당자별(직원 요약용)
export function brief(tasks, now) {
  const b = { late: 0, today: 0, reply: 0, follow: 0, who: {} };
  for (const t of tasks) {
    const c = dueClass(t, now); if (c === 'later') continue;
    b[c]++; b[t.type]++;
    if (t.who) { const w = b.who[t.who] ??= { late: 0, today: 0 }; w[c]++; }
  }
  return b;
}
// 푸시 문구: 숫자만(고객 이름·연락처·차량·문의 내용 없음)
export const briefMsg = (b, owner) => ({ title: 'PARTNERS 오늘 연락', body: [b.reply && `미응답 문의 ${b.reply}건`, b.follow && `후속 연락 ${b.follow}건`, b.late && `기한 지남 ${b.late}건`].filter(Boolean).join(' · ') || (owner ? '오늘 처리할 연락이 없습니다' : '배정된 연락이 없습니다') });

/* ---------- 응답 초안(규칙): 핵심 질문 · 확인된 사실(근거 링크) · 확인 필요 · 다음 행동 ---------- */
const cut = (s, n) => redact(String(s ?? '')).replace(/\s+/g, ' ').trim().slice(0, n);
// 고객 문장은 외부 입력: 지시로 따르지 않고 개인정보를 지운 뒤 질문 목록으로만 쓴다
export function questions(lead) {
  const d = lead.detail || {}, s = String(d.summary || ''), i = s.indexOf('ASK 질문: ');
  const asks = i < 0 ? [] : s.slice(i + 8).split(' / ');
  const q = [...asks, d.topic, lead.message, i < 0 ? s : s.slice(0, i)].map(x => cut(x, 120)).filter(x => x.length >= 2);
  return [...new Set(q)].slice(0, 4);
}
// 확인 필요 4가지(보증·사고·옵션·가격): 등록 정보가 없거나 서로 맞지 않으면 '확인 필요'. 추측·계약 확률 없음
export function draft(lead, v, site, note) {
  // 공개 차량은 고객용 화면, 아니면 관리 화면(vid)만 근거로 연다
  const link = v?.published === true ? `${site}car/?id=${v.id}` : '', facts = [], unknown = [];
  // 근거: 고객용 차량 화면(src)과 그 안의 항목(sec: 기본·가격·이력·사양·옵션·배터리)
  const fact = (t, sec) => facts.push({ t, src: link, sec });
  if (v) {
    const c = v.condition || {}, e = v.ev || {}, acc = c.accident?.v;
    fact([v.year && `${v.year}년식`, v.model, v.trim].filter(Boolean).join(' ') + (Number.isFinite(v.km) ? ` · ${v.km.toLocaleString('ko-KR')}km` : ''), 'first');
    // 가격: 공개된 판매 차량의 현재 가격만. 판매 중이 아니거나 가격이 없으면 확인 필요
    if (Number.isFinite(v.price) && v.price > 0 && v.status === 'available' && v.published === true) fact(`현재 판매가 ${v.price.toLocaleString('ko-KR')}만원`, 'price'); else unknown.push('가격(판매 상태·현재가)');
    // 근거가 서로 맞지 않으면(무사고인데 주요 골격 있음·보험 처리 이력 있음) 사실로 쓰지 않는다
    const conflict = acc === 'none' && (c.frame?.v === 'yes' || +v.legal?.insCount > 0 && !c.accident?.note);
    if (conflict) unknown.push('사고 이력(등록 정보 간 불일치)');
    else if (acc === 'none') fact('사고 이력 없음 확인', 'hist'); else unknown.push(acc === 'yes' ? '사고 내용(있음으로 등록, 범위 확인)' : '사고 이력');
    if (e.warranty) fact(`보증: ${cut(e.warranty, 60)}`, 'spec'); else unknown.push('보증(배터리·차량 보증 남은 기간)');
    if (c.options || v.tesla?.ap && v.tesla.ap !== 'unknown') fact(['FSD', 'EAP'].includes(String(v.tesla?.ap).toUpperCase()) ? `${String(v.tesla.ap).toUpperCase()} ${v.tesla.applied === 'yes' ? '적용 확인' : '적용 미확인'}` : `옵션: ${cut(c.options || '기본 오토파일럿', 60)}`, 'opts');
    else unknown.push('옵션(FSD·주요 옵션)');
    if (Number.isFinite(e.soh)) fact(`배터리 건강도 ${e.soh}%${e.sohDate ? ` (${e.sohDate} 측정)` : ''}`, 'battery');
  } else unknown.push('문의 차량(지정 없음)', '가격', '사고 이력', '보증', '옵션');
  const d = lead.detail || {};
  const want = [[d.model, d.trim].filter(Boolean).join(' '), d.budget && `예산 ${cut(d.budget, 20)}`, d.timing && `시기 ${cut(d.timing, 20)}`].filter(Boolean).join(' · ');
  if (want) facts.push({ t: `고객이 남긴 조건: ${want}`, src: '', sec: 'lead' });
  const q = questions(lead); // AI 정리(note)는 따로 보여 준다(참고용, 사실 근거 아님)
  const next = ['접수 원문 확인', '고객에게 첫 연락(전화·카카오톡)', ...(unknown.length ? ['확인 필요 항목 확인 후 안내'] : []), v ? '실차 확인·방문 일정 제안' : '조건에 맞는 매물 안내'];
  return { vid: v?.id || '', q, facts: facts.slice(0, 8), unknown: [...new Set(unknown)].slice(0, 6), next, ai: note ? { need: cut(note.need, 120), first: (note.first || []).map(x => cut(x, 100)).slice(0, 3) } : null };
}
// AI 정리용 자료(기존 leadnote 작업과 같은 모양): 이름·연락처 없이, 글 안의 번호도 지운다
export function noteInput(lead) {
  const d = lead.detail || {};
  const summary = cut([d.summary, d.topic && `문의: ${d.topic}`, [d.model, d.trim].filter(Boolean).join(' ') && `희망 모델: ${[d.model, d.trim].filter(Boolean).join(' ')}`, d.budget && `예산: ${d.budget}`, d.timing && `구매 시기: ${d.timing}`].filter(Boolean).join(' · '), 500);
  return { id: typeof lead.vehicleId === 'string' ? lead.vehicleId : '', type: lead.type, purpose: cut(d.purpose, 60), summary, message: cut(lead.message, 600) };
}

/* ---------- 비용 원장(AI AGENT 월 목표 안에서) ---------- */
// 문서 agentLedger/mYYYYMM: { won(정산), held{id:{won,at}}, a70, a90 }. 예약은 트랜잭션 안에서 이 함수로 판단한다
export const HOLD = 10 * 60e3;
export const ledgerId = t => `m${kstDay(t).slice(0, 7).replace('-', '')}`;
export function settleOld(L, now) { L.won ??= 0; L.held ??= {}; for (const [k, h] of Object.entries(L.held)) if (now - h.at > HOLD) { L.won += h.won; delete L.held[k]; } return L; }
export const spent = L => (+L.won || 0) + Object.values(L.held || {}).reduce((a, h) => a + h.won, 0);
// 최대 예상액을 남은 금액에 예약. 막히면 { code, msg }
export function reserve(L, id, est, cap, now) {
  settleOld(L, now);
  if (!(est > 0)) return { code: 'setup', msg: '예상 비용을 계산할 수 없어 실행하지 않았습니다(단가·환율 확인).' };
  if (!(cap > 0)) return { code: 'quota', msg: 'AI AGENT 월 한도가 0원입니다.' };
  if (spent(L) + est > cap) return { code: 'quota', msg: '이번 달 AI AGENT 한도를 넘을 수 있어 실행하지 않았습니다.' };
  L.held[id] = { won: est, at: now }; return null;
}
// 실제 비용으로 정산. 넘은 알림 단계(70·90%)는 한 번만 표시하고 돌려준다
export function settle(L, id, won, cap, now) {
  settleOld(L, now); if (L.held[id]) { delete L.held[id]; L.won += Math.max(0, +won || 0); }
  const fire = [];
  for (const p of [70, 90]) if (cap > 0 && !L[`a${p}`] && spent(L) >= cap * p / 100) { L[`a${p}`] = now; fire.push(p); }
  return fire;
}
