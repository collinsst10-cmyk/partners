// AI AGENT 1.0(v5.60) 서버 동작: Firestore 변경 → (notifyLead·agentLead·agentCustomer) → 업무 저장, 매시 예약 작업(notifyCare) → 기한 재확인·하루 한 번 브리핑.
// 저장: agentTasks(업무), agentLog(활동 기록), agentBrief/{날짜}(브리핑), agentLedger/mYYYYMM(AI 비용 원장), appSettings/agent(설정). 브라우저는 모두 직접 읽고 쓰지 못한다(firestore.rules).
// 고객 발송·가격 변경·공개·예약 확정·결제·환불·SNS 게시 도구는 없다. 연락은 사람이 하고, 서버는 기록과 판단만 한다.
import * as R from './rules.js';
import * as B from '../ai/budget.js';
import { normalizeCenter } from '../aicenter/policy.js';
import { PRICES } from '../ai/budget.js';

export class AgentError extends Error { constructor(grpc, msg, code = '') { super(msg); this.grpc = grpc; this.code = code; } }
const deny = m => new AgentError('permission-denied', m || '권한이 없습니다.');
const bad = m => new AgentError('invalid-argument', m || '요청을 확인해 주세요.');
const ID = /^[\w-]{1,140}$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
// 저비용 기준: 이 금액(원) 이하 예상만 무인 실행. 넘으면 사람이 예상 비용을 보고 승인해야 한다
export const CHEAP_WON = 10;
// 일시 오류(과금 안 됨이 확실한 경우)만 다시 시도: 한 업무에 AI 호출 최대 3회, 2초·8초 간격
const TRANSIENT = e => e?.free === true && ['rate-limited', 'upstream'].includes(e.code), BACKOFF = [2000, 8000];
// 과금 여부를 알 수 없는 실패(응답 전 끊김·시간 초과): 자동 재호출 없이 확인 대기
const UNKNOWN_BILL = e => ['timeout', 'upstream'].includes(e?.code) && e?.free !== true;

export function createAgent({ db, FieldValue, ai, site = '', push = async () => 0, now = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)), log = () => {} }) {
  const T = id => db.doc(`agentTasks/${id}`), SRC = s => { const [k, id] = s.split(':'); return db.doc(`${k === 'C' ? 'customers' : 'leads'}/${id}`); };
  let cc = null, ccAt = 0;
  const conf = async (fresh = false) => { if (fresh || !cc || now() - ccAt > 30e3) { cc = R.normalize((await db.doc('appSettings/agent').get()).data()); ccAt = now(); } return cc; };
  const logOnce = (t, id, x) => t.set(db.doc(`agentLog/${id}`.slice(0, 1400)), { ...x, at: now() }); // 같은 사건은 같은 번호(중복 기록 없음)

  /* ---------- 원본 → 업무 (트랜잭션: 실행권·중복 방지·재확인을 한 번에) ---------- */
  async function sync(kind, id, c) {
    c ??= await conf(); if (!c.enabled || c.paused || !/^[\w-]{1,60}$/.test(id)) return { made: [] };
    return db.runTransaction(async t => {
      const sref = db.doc(`${kind === 'C' ? 'customers' : 'leads'}/${id}`), src = R.srcOf(kind, id), at = now();
      const snap = await t.get(sref), d = snap.exists ? snap.data() : null;
      const open = (await t.get(db.collection('agentTasks').where('src', '==', src).limit(20))).docs.filter(x => x.data().st === 'open');
      const W = R.wanted(kind, id, d, c, at), have = await Promise.all(W.map(w => t.get(T(w.id))));
      const made = [];
      for (const o of open) {
        const r = R.recheck({ id: o.id, ...o.data() }, d); if (!r) continue;
        t.update(o.ref, { st: r.st, why: r.why, openDue: FieldValue.delete(), upd: at, end: at });
        logOnce(t, `${o.id}_${r.st}`, { task: o.id, type: o.data().type, what: r.st, why: r.why, by: 'system' });
      }
      W.forEach((w, i) => {
        if (have[i].exists) return; // 같은 유형·원본·버전 업무가 이미 있으면(끝난 것 포함) 다시 만들지 않는다
        t.create(T(w.id), { type: w.type, src, ver: w.ver, due: w.due, openDue: w.due, st: 'open', who: '', tries: 0, run: { st: 'idle' }, est: 0, won: 0, err: '', logN: d?.log?.length || 0, at, upd: at });
        logOnce(t, `${w.id}_open`, { task: w.id, type: w.type, what: 'open', by: 'system' });
        made.push(w);
      });
      return { made };
    });
  }

  // 새 문의 접수(notifyLead와 같은 이벤트, 푸시는 기존 함수가 이미 보냄): 업무 1건 + (대표가 켠 경우) 저비용 AI 정리
  async function onLead(id) {
    const c = await conf(); if (!c.enabled || c.paused) return { made: [] };
    const r = await sync('L', id, c);
    // 같은 이벤트가 겹쳐 와서 다른 실행이 업무를 만들었어도 AI 정리는 여기서 시도한다(실행권 트랜잭션이 한 번만 부르게 막는다)
    if (c.aiAuto) await runAi(R.taskId('reply', 'L', id, 1), { role: 'admin', uid: 'agent', email: 'agent', who: 'agent', system: true }, {}).catch(e => log('agent ai 실패', { code: e?.code }));
    return r;
  }

  /* ---------- AI 정리(기존 leadnote 작업 = 업무앱 '통화 포인트'와 같은 작업·같은 저장 위치 leads.aiNote) ---------- */
  // 예상 최대 비용: 지금 설정된 모델 단가(자동 선택이면 가장 비싼 후보 단가)로. 단가·환율이 없으면 0 → 실행 안 함
  async function estimate() {
    const st = await ai.run('status', {}, { role: 'admin', who: 'agent' }).catch(() => null); if (!st?.priced) return { est: 0, s: st };
    const center = normalizeCenter(await ai.center?.().catch(() => ({})) || {}), s = st.settings, auto = center.route.assist?.mode && center.route.assist.mode !== 'manual';
    const models = auto ? Object.keys(PRICES) : [s.model];
    const est = Math.max(...models.map(m => B.estimate(B.forModel(s, m), 3400, 0, 350 + (/opus/.test(m) ? 2000 : 0))));
    return { est: Math.ceil(est * 100) / 100, s: st, stop: center.stop };
  }
  async function runAi(id, me, { approve = false } = {}) {
    const c = await conf(true);
    if (!c.enabled || c.paused) throw new AgentError('failed-precondition', 'AI AGENT가 꺼져 있거나 멈춰 있습니다.', 'off');
    // 1) 실행권: 열린 업무·응답 업무만, 이미 정리됐거나 실행 중·확인 대기·3회 시도면 실행하지 않는다
    const claim = await db.runTransaction(async t => {
      const s = await t.get(T(id)); if (!s.exists) return { skip: 'none' }; // 응답 업무가 없는 문의(판매 상담 등)
      const k = s.data(), at = now(); if (k.type !== 'reply' || k.st !== 'open') return { skip: 'closed' };
      const ls = await t.get(SRC(k.src)), L = ls.exists ? ls.data() : null, rc = R.recheck({ id, ...k }, L);
      if (rc) { t.update(T(id), { st: rc.st, why: rc.why, openDue: FieldValue.delete(), upd: at, end: at }); logOnce(t, `${id}_${rc.st}`, { task: id, type: k.type, what: rc.st, why: rc.why, by: 'system' }); return { skip: 'recheck' }; }
      if (L.aiNote?.need) { if (k.run?.st !== 'ok') t.update(T(id), { run: { st: 'ok', reuse: true }, upd: at }); return { skip: 'reuse' }; } // 이미 만든 정리(업무앱에서 연 경우 포함)는 다시 부르지 않는다
      if (k.run?.st === 'running' && k.run.exp > at) return { skip: 'busy' };
      if (k.run?.st === 'check') return { skip: 'check' };
      if ((k.tries || 0) >= 3) return { skip: 'tries' };
      t.update(T(id), { run: { st: 'running', exp: at + 150e3 }, upd: at });
      return { lead: L, src: k.src, tries: k.tries || 0 };
    });
    if (claim.skip) return { skip: claim.skip };
    const end = (patch, what, extra = {}) => db.runTransaction(async t => { t.update(T(id), { ...patch, upd: now() }); logOnce(t, `${id}_ai_${now()}`, { task: id, type: 'reply', what, by: me.system ? 'system' : me.email || 'admin', ...extra }); });
    let tries = claim.tries;
    for (;;) {
      // 2) 비용: 예상 최대액 계산(단가·환율 불명이면 차단) → 저비용이 아니면 사람 승인 필요 → 긴급 중지 확인 → 월 원장에 원자적 예약
      const { est, s, stop } = await estimate();
      const block = !est ? 'setup' : stop ? 'stopped' : est > CHEAP_WON && !(approve && !me.system) ? 'approval' : '';
      if (block) { await end({ run: { st: block === 'approval' ? 'approval' : 'blocked', est }, err: block, est }, 'blocked', { err: block, est }); return { blocked: block, est }; }
      const lid = `${id}_${tries}`, cap = Math.min(c.aiMonthWon, +s.settings?.admin?.monthWon || 0); // 기존 관리자 월 한도보다 넓게 잡지 않는다
      let fire = [];
      try { await db.runTransaction(async t => { const r = db.doc(`agentLedger/${R.ledgerId(now())}`), cs = await t.get(db.doc('appSettings/aiCenter')); if (cs.data()?.stop === true) throw new AgentError('failed-precondition', 'AI 긴급 중지 중입니다.', 'stopped'); const L = (await t.get(r)).data() || {}; const g = R.reserve(L, lid, est, cap, now()); if (g) throw new AgentError('resource-exhausted', g.msg, g.code); t.set(r, L); }); }
      catch (e) { await end({ run: { st: 'blocked', est }, err: e.code || 'quota', est }, 'blocked', { err: e.code || 'quota', est }); return { blocked: e.code || 'quota', est }; }
      tries++; await db.runTransaction(async t => t.update(T(id), { tries: FieldValue.increment(1), est: FieldValue.increment(est), upd: now() }));
      const settle = won => db.runTransaction(async t => { const r = db.doc(`agentLedger/${R.ledgerId(now())}`), L = (await t.get(r)).data() || {}; fire = R.settle(L, lid, won, cap, now()); t.set(r, L); });
      try {
        // 3) 호출: 기존 ai 서비스(공급자 어댑터·관리자 예산 예약·정산·기록·라우터·긴급 중지)를 그대로 쓴다. 모델에는 쓰기 권한이 없고 결과는 서버 검사(check)를 통과한 형식만 온다
        const r = await ai.exec({ task: 'leadnote', data: R.noteInput(claim.lead) }, { role: 'admin', uid: me.uid, email: me.system ? 'agent' : me.email, who: me.system ? 'agent' : me.who || `a:${me.uid}` }, { once: true }); // once: 공급자 호출을 여기서만 센다(총 3회)
        const note = { need: r.text.need, first: r.text.first || [], at: now(), by: 'agent' }, won = +r.cost || 0;
        await settle(won);
        await db.runTransaction(async t => { const ls = await t.get(SRC(claim.src)); if (ls.exists && !ls.data().aiNote) t.update(ls.ref, { aiNote: note }); }); // 업무앱 통화 포인트와 같은 자리: 업무앱이 다시 만들지 않는다
        await end({ run: { st: 'ok' }, won: FieldValue.increment(won), err: '' }, 'ai', { won, cached: !!r.cached });
        await alert(fire, cap);
        return { ok: true, won };
      } catch (e) {
        if (TRANSIENT(e) && tries < 3) { await settle(0); await sleep(BACKOFF[tries - 1] || 8000); continue; }
        const unknown = UNKNOWN_BILL(e), won = unknown || e.code === 'format' ? est : 0; // 응답을 받았거나(형식 오류) 받았는지 모르면 최대 예상액으로 정산
        await settle(won);
        await end({ run: { st: unknown ? 'check' : 'failed', est }, won: FieldValue.increment(won), err: e.code || 'error' }, unknown ? 'check' : 'failed', { err: e.code || 'error', won });
        await alert(fire, cap);
        return { failed: e.code || 'error', check: unknown };
      }
    }
  }
  // 70·90% 알림은 단계마다 한 번(원장에 표시), 대표 기기에만, 숫자만
  async function alert(fire, cap) { for (const p of fire) await push('owner', { title: `AI AGENT 비용 ${p}%`, body: `이번 달 목표 ${cap.toLocaleString('ko-KR')}원의 ${p}%를 썼습니다.`, path: '#/ops' }).catch(() => {}); }

  /* ---------- 예약 작업(매시): 기한 도래 건만 색인 조회 → 재확인, 설정 시각에 하루 한 번 브리핑 ---------- */
  async function sweep() {
    const c = await conf(true); if (!c.enabled || c.paused) return { off: true };
    const at = now(), today = R.kstDay(at), endToday = R.dayStart(R.addDays(today, 1)) - 1, out = { checked: 0, brief: false };
    const due = await db.collection('agentTasks').where('openDue', '<=', endToday).orderBy('openDue').limit(300).get();
    const srcs = [...new Set(due.docs.map(x => x.data().src))];
    for (const s of srcs) { const [k, id] = s.split(':'); await sync(k, id, c).catch(e => log('agent sync 실패', { code: e?.code })); out.checked++; } // 원본이 끝났거나 연락일이 바뀐 업무를 닫는다
    if (R.kstHour(at) !== c.briefHour) return out;
    if ((await db.doc(`agentBrief/${today}`).get()).exists) return out;
    // 켜기 전에 생긴 건을 한 번 채운다(기한 창 안의 것만 색인 조회: 다음 연락일 지난 14일~오늘, 신규 문의)
    const from = R.addDays(today, -14);
    const [ql, qc, qn] = await Promise.all([db.collection('leads').where('nextAt', '>=', from).where('nextAt', '<=', today).limit(200).get(), db.collection('customers').where('nextAt', '>=', from).where('nextAt', '<=', today).limit(200).get(), db.collection('leads').where('status', '==', 'new').limit(100).get()]);
    for (const x of [...ql.docs, ...qn.docs]) await sync('L', x.id, c).catch(() => {});
    for (const x of qc.docs) await sync('C', x.id, c).catch(() => {});
    const open = (await db.collection('agentTasks').where('openDue', '<=', endToday).limit(500).get()).docs.map(x => ({ id: x.id, ...x.data() }));
    const b = R.brief(open, at);
    const made = await db.runTransaction(async t => { const r = db.doc(`agentBrief/${today}`); if ((await t.get(r)).exists) return false; t.create(r, { ...b, at }); return true; });
    if (made && c.briefPush) {
      await push('owner', { ...R.briefMsg(b, true), path: '#/' }).catch(() => {});
      for (const [uid, w] of Object.entries(b.who)) await push(uid, { title: 'PARTNERS 오늘 연락', body: `배정된 연락 ${w.late + w.today}건${w.late ? ` · 기한 지남 ${w.late}건` : ''}`, path: '#/' }).catch(() => {});
    }
    return { ...out, brief: made };
  }

  /* ---------- 화면 요청(callable agent): 요청마다 서버가 현재 권한을 다시 읽는다(index.js의 who) ---------- */
  const view = (k, at) => ({ id: k.id, type: k.type, kind: k.src.split(':')[0], sid: k.src.split(':')[1], due: k.due, cls: R.dueClass(k, at), who: k.who || '', run: k.run?.st || 'idle', est: k.est || 0, won: k.won || 0, err: k.err || '' });
  const canSee = (me, k) => me.role !== 'staff' || k.who === me.uid || !k.who && me.talk;
  async function openTasks(me) {
    const at = now(), q = await db.collection('agentTasks').where('openDue', '>', 0).orderBy('openDue').limit(300).get();
    return q.docs.map(x => ({ id: x.id, ...x.data() })).filter(k => canSee(me, k)).sort((a, b) => R.order(a, b, at)).map(k => view(k, at));
  }
  const mine = async (id, me) => { if (!ID.test(id || '')) throw bad(); const s = await T(id).get(); if (!s.exists || !canSee(me, s.data())) throw deny('이 업무를 볼 수 없습니다.'); return { id, ...s.data() }; };
  const actor = me => me.email || me.uid;
  // 원본에 사람이 한 응대를 남긴다(실제 응대 기록). 문의는 상담 기록(log), 고객 관리는 log(kind talk)
  const logEntry = (me, text) => ({ at: now(), by: actor(me), text: `[AI AGENT] ${text}`.slice(0, 300) });

  const A = {
    async home(_, me) {
      const c = await conf(); if (!c.enabled) return { on: false };
      const L = await openTasks(me), b = { late: 0, today: 0, reply: 0, follow: 0 };
      for (const k of L) if (k.cls !== 'later') { b[k.cls]++; b[k.type]++; }
      return { on: true, paused: c.paused, ...b, top: L.filter(k => k.cls !== 'later').slice(0, 5) };
    },
    async list({ view: v = 'open' }, me) {
      if (v === 'log') { if (me.role === 'staff') throw deny(); return { log: (await db.collection('agentLog').orderBy('at', 'desc').limit(60).get()).docs.map(x => { const d = x.data(); return { at: d.at, task: d.task, type: d.type, what: d.what, why: d.why || '', by: d.by, won: d.won || 0, err: d.err || '' }; }) }; }
      const L = await openTasks(me);
      return { items: v === 'review' ? L.filter(k => ['check', 'approval', 'failed', 'blocked'].includes(k.run)) : L };
    },
    // 업무 열기: 초안은 저장하지 않고 원본·차량에서 그때 만든다(원문 복제 최소화). 이름·연락처는 관리 화면이 원본에서 직접 보여 준다
    async get({ id }, me) {
      const k = await mine(id, me), s = await SRC(k.src).get(), d = s.exists ? s.data() : null;
      let draft = null;
      if (k.type === 'reply' && d) { const v = typeof d.vehicleId === 'string' && /^[\w-]{1,40}$/.test(d.vehicleId) ? await db.doc(`vehicles/${d.vehicleId}`).get() : null; draft = R.draft(d, v?.exists ? { id: v.id, ...v.data() } : null, site, d.aiNote); }
      return { task: view(k, now()), draft, gone: !d };
    },
    async assign({ id, who }, me) {
      if (me.role !== 'owner') throw deny('담당 지정은 대표만 할 수 있습니다.');
      if (who) { const u = (await db.doc(`users/${String(who).slice(0, 60)}`).get()).data(); if (u?.role !== 'admin' || u.active !== true) throw bad('담당자를 확인해 주세요.'); }
      await mine(id, me);
      await db.runTransaction(async t => { const s = await t.get(T(id)); if (s.data().st !== 'open') throw bad('이미 끝난 업무입니다.'); t.update(T(id), { who: who || '', upd: now() }); logOnce(t, `${id}_who_${now()}`, { task: id, type: s.data().type, what: 'assign', by: actor(me) }); });
      return {};
    },
    // 연락 완료: 담당자가 명시적으로 누른 경우만. 원본에 응대 기록을 남기고(문의는 신규 → 상담 중), 다음 연락일을 새로 정할 수 있다
    async done({ id, note, next }, me) {
      const k = await mine(id, me); if (next && (!DAY.test(next) || next <= R.kstDay(now()))) throw bad('다음 연락일은 내일 이후로 골라 주세요.');
      await db.runTransaction(async t => {
        const s = await t.get(T(id)), x = s.data(); if (x.st !== 'open') throw bad('이미 끝난 업무입니다.');
        const sr = SRC(x.src), d = (await t.get(sr)).data(); if (!d) throw bad('원본이 없습니다.');
        const up = { log: FieldValue.arrayUnion({ ...logEntry(me, `연락 완료${note ? `: ${String(note).slice(0, 200)}` : ''}`), ...(x.src.startsWith('C:') ? { kind: 'talk' } : {}) }), updatedAt: FieldValue.serverTimestamp() };
        if (x.type === 'reply' && d.status === 'new') up.status = 'talk';
        if (x.type === 'follow' || next) up.nextAt = next || '';
        t.update(sr, up); t.update(T(id), { st: 'done', why: 'manual', openDue: FieldValue.delete(), upd: now(), end: now() });
        logOnce(t, `${id}_done`, { task: id, type: x.type, what: 'done', why: 'manual', by: actor(me) });
      });
      await sync(k.src[0], k.src.slice(2)).catch(() => {});
      return {};
    },
    // 다시 알림: 후속 연락은 원본의 다음 연락일을 바꾼다(새 회차 업무가 생김), 응답 업무는 기한만 미룬다
    async snooze({ id, day, min }, me) {
      const k = await mine(id, me);
      if (k.type === 'follow') {
        if (!DAY.test(day || '') || day <= R.kstDay(now())) throw bad('내일 이후 날짜를 골라 주세요.');
        await db.runTransaction(async t => { const s = await t.get(T(id)); if (s.data().st !== 'open') throw bad('이미 끝난 업무입니다.'); t.update(SRC(k.src), { nextAt: day, updatedAt: FieldValue.serverTimestamp() }); t.update(T(id), { st: 'void', why: 'snooze', openDue: FieldValue.delete(), upd: now(), end: now() }); logOnce(t, `${id}_snooze`, { task: id, type: 'follow', what: 'snooze', by: actor(me) }); });
        await sync(k.src[0], k.src.slice(2)).catch(() => {});
      } else {
        const m = [30, 60, 180].includes(+min) ? +min : 60;
        await db.runTransaction(async t => { const s = await t.get(T(id)); if (s.data().st !== 'open') throw bad('이미 끝난 업무입니다.'); const due = now() + m * 60e3; t.update(T(id), { due, openDue: due, upd: now() }); logOnce(t, `${id}_snooze_${now()}`, { task: id, type: 'reply', what: 'snooze', by: actor(me) }); });
      }
      return {};
    },
    // 연락 거부(고객이 원하지 않음): 원본에 표시하고 이 원본의 연락 추천을 모두 뺀다. 대표만
    async stop({ id }, me) {
      if (me.role !== 'owner') throw deny('대표만 할 수 있습니다.');
      const k = await mine(id, me); await db.runTransaction(async t => { t.update(SRC(k.src), { noContact: true, updatedAt: FieldValue.serverTimestamp() }); });
      await sync(k.src[0], k.src.slice(2)).catch(() => {}); return {};
    },
    // AI 정리: 대표·개발자만(직원은 비용을 쓰는 실행 불가). 저비용이 아니면 예상 비용을 본 뒤 approve로 다시 요청
    async ai({ id, approve }, me) { if (me.role === 'staff') throw deny('AI 실행은 대표·관리자만 할 수 있습니다.'); await mine(id, me); return runAi(id, me, { approve: approve === true }); },
    // 과금 확인 대기 해제(대표가 공급자 사용 기록을 확인한 뒤): 다시 실행 가능 상태로
    async clear({ id }, me) { if (me.role !== 'owner') throw deny(); await mine(id, me); await db.runTransaction(async t => { t.update(T(id), { run: { st: 'idle' }, err: '', upd: now() }); logOnce(t, `${id}_clear_${now()}`, { task: id, type: 'reply', what: 'clear', by: actor(me) }); }); return {}; },
    async settings(_, me) {
      const c = await conf(true), L = me.role === 'owner' ? (await db.doc(`agentLedger/${R.ledgerId(now())}`).get()).data() || {} : null;
      return { conf: c, owner: me.role === 'owner', ...(L ? { spent: Math.round(R.spent(R.settleOld(L, now()))), a70: !!L.a70, a90: !!L.a90 } : {}), cheap: CHEAP_WON };
    },
    async save({ conf: x }, me) {
      if (me.role !== 'owner') throw deny('AI AGENT 설정은 대표만 바꿀 수 있습니다.');
      const cur = R.normalize((await db.doc('appSettings/agent').get()).data()), next = R.normalize({ ...cur, ...Object.fromEntries(R.OWNER_KEYS.filter(k => x && k in x).map(k => [k, x[k]])) });
      await db.doc('appSettings/agent').set({ ...next, by: actor(me), at: now() }); cc = null;
      await db.collection('agentLog').add({ what: 'settings', by: actor(me), at: now(), task: '', type: '' });
      return { conf: next };
    },
    async staff(_, me) { if (me.role !== 'owner') throw deny(); return { users: (await db.collection('users').where('role', '==', 'admin').get()).docs.filter(u => u.data().active === true).map(u => ({ uid: u.id, name: u.data().name || u.data().loginId || '관리자', staff: u.data().kind === 'staff' })) }; },
  };
  return {
    sync, onLead, sweep, runAi, conf,
    async run(action, args, me) {
      if (!me || !['owner', 'admin', 'staff'].includes(me.role)) throw deny('관리자만 사용할 수 있습니다.');
      if (me.role === 'staff' && !me.talk) throw deny('상담 권한이 없습니다.');
      if (!Object.hasOwn(A, action)) throw bad('지원하지 않는 요청입니다.');
      return A[action](args || {}, me);
    },
  };
}
