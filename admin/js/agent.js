// AI AGENT(v5.60, docs/AI_AGENT.md): AI CENTER 안의 '업무 · 검토 대기 · 활동 기록 · 설정'. 기존 블랙&화이트(aic.css) 그대로.
// 업무는 서버(agentApi)가 만들고 닫는다. 이 화면은 원문 열기·담당 지정·연락 완료·다시 알림만 하고, 고객에게 무엇도 보내지 않는다.
// 고객 이름은 이미 읽어 둔 상담 접수·고객 관리 목록에서 붙인다(서버 업무에는 원문을 복제하지 않음). 매출 정보 없음
import { $, html, raw, set, num, toast } from '../../js/core/util.js';
import { demo } from '../../js/core/firebase.js';
import * as api from './api.js';
import * as G from './agent-api.js';
import { head, empty, table, act, formBox, go } from './kit.js';
import { modal, confirmBox } from './ui.js';
import { list, listLeads } from './data.js';
import { openLead, phone } from './customers.js';

const W = v => `${num(Math.round(v || 0))}원`;
const when = ms => new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const dueText = k => k.type === 'reply' ? `${when(k.due)}까지` : new Date(k.due + 9 * 36e5).toISOString().slice(5, 10).replace('-', '/');
const pill = (t, tone) => html`<span class="aic-pill aic-pill--${tone}">${t}</span>`;
const clsPill = k => pill(G.CLS[k.cls], k.cls === 'late' ? 'bad' : k.cls === 'today' ? 'warn' : 'off');
const page = (box, h) => { box.classList.add('fit'); set(box, h); };
const WHAT = { open: '업무 생성', done: '완료', void: '추천 제외', assign: '담당 지정', snooze: '다시 알림', ai: 'AI 정리', blocked: 'AI 실행 안 함', failed: 'AI 실패', check: '과금 확인 대기', clear: '확인 대기 해제', settings: '설정 변경' };
const WHY = { gone: '원본 삭제', test: '시험 자료', optout: '연락 거부', closed: '상담 종료', record: '응대 기록', status: '상담 시작', moved: '연락일 변경', cleared: '연락일 삭제', manual: '연락 완료 입력', snooze: '다시 알림' };

export default async function (box, ctx) { return ({ work, review, log: logV, settings })[ctx.p.tab || 'work'](box, ctx); }

// 고객 이름·연락처: 이미 쓰는 목록(브라우저 저장본)에서. 예시 미리보기는 가짜 이름
async function names() {
  if (demo) return { L: new Map(), C: new Map() };
  const [L, C] = await Promise.all([listLeads().catch(() => []), list('customers').catch(() => [])]);
  return { L: new Map(L.map(l => [l.id, l])), C: new Map(C.map(c => [c.id, c])) };
}
const who = (N, k) => k.name || (k.kind === 'C' ? N.C.get(k.sid)?.name : N.L.get(k.sid)?.name) || '(원본 없음)';
// v5.160 구성도: AI AGENT 1.0이 실제로 하는 일(한 서버 기능 안의 역할)을 조직도처럼. 아직 없는 것은 '다음 단계'로만 구분
const NEXT = ['신규 입고·희망 고객 매칭', '장기 재고 진단', '품질 검수', 'CRM·시장·매입·콘텐츠'];
function org(c, items = []) {
  const on = c.enabled && !c.paused, st = !c.enabled ? '꺼짐' : c.paused ? '일시 멈춤' : '켜짐';
  const n = t => `${items.filter(k => k.type === t).length}건`;
  const kids = [['문의 응답', '새 구매 문의 첫 연락', on ? n('reply') : '-', `기한 ${c.replyMin < 60 ? `${c.replyMin}분` : `${c.replyMin / 60}시간`}`],
    ['후속 연락', '연락일 지남·오늘 예정', on ? n('follow') : '-', '기한 순서'],
    ['AI 정리', '질문·사실·확인 필요', c.aiAuto ? '자동' : '누를 때만', '저비용 자동'],
    ['아침 브리핑', '하루 한 번 건수 요약', `${c.briefHour}시`, c.briefPush ? '푸시 켬' : '화면만'],
    ['비용 지킴이', '월 한도·알림·긴급 정지', '한도 지킴', '넘으면 멈춤']];
  return html`<div class="aic-card ag-org ${on ? '' : 'is-off'}"><div class="aic-card__h"><h2>AI AGENT 구성</h2><span class="muted">고객에게 자동으로 보내는 것은 없습니다</span></div>
    <div class="ag-org__node ag-org__boss"><b>대표</b><small>확인하고 직접 연락</small></div><i class="ag-org__stem"></i>
    <div class="ag-org__node ag-org__head"><b>AI AGENT</b><small>${st}</small></div><i class="ag-org__stem"></i>
    <div class="ag-org__kids">${kids.map(([t, d, v, f]) => html`<div class="ag-org__node"><b>${t}</b><small>${d}</small><span><em>${v}</em><i>${f}</i></span></div>`)}</div>
    <p class="ag-org__next"><span>다음 단계</span>${NEXT.map(t => html`<i>${t}</i>`)}</p></div>`;
}
const off = (box, title, s) => page(box, html`${head(title, 'AI AGENT')}<div class="fit__main">${org(s.conf)}${empty('AI AGENT가 꺼져 있습니다', '켜면 신규 구매 문의와 후속 연락을 놓치지 않게 업무로 모아 드립니다.', s?.owner ? html`<a class="btn btn--main" href="#/ai/agent/settings">설정에서 켜기</a>` : html`<p class="muted">대표 계정에서 켤 수 있습니다.</p>`)}</div>`);

async function work(box, ctx, view = 'open') {
  const title = view === 'review' ? '검토 대기' : 'AI AGENT 업무';
  let r, s, N;
  try { [r, s, N] = await Promise.all([G.call('list', { view }), G.call('settings'), names()]); }
  catch (e) { return page(box, html`${head(title)}<div class="fit__main">${empty('AI AGENT 자료를 불러오지 못했습니다', e.message)}</div>`); }
  if (!s.conf.enabled) return off(box, title, s);
  const items = r.items, n = c => items.filter(k => k.cls === c).length;
  const row = k => ({ id: k.id, cells: [clsPill(k), html`<b>${who(N, k)}</b><small class="aic-sub">${dueText(k)}</small>`, G.TYPE[k.type], k.who ? (k.who === api.currentUser()?.uid ? '나' : '지정됨') : html`<span class="muted">미지정</span>`,
    k.run !== 'idle' ? pill(G.RUN[k.run] || k.run, ['check', 'failed', 'approval'].includes(k.run) ? 'warn' : k.run === 'ok' ? 'ok' : 'off') : html`<span class="muted">-</span>`,
    html`<span class="ag-acts"><button class="btn btn--sm" type="button" data-src="${k.id}">원문 열기</button><button class="btn btn--sm btn--main" type="button" data-done="${k.id}">연락 완료</button><button class="btn btn--sm" type="button" data-open="${k.id}">자세히</button></span>`] });
  page(box, html`${head(title, view === 'review' ? 'AI 실행이 멈췄거나 과금 확인이 필요한 문의입니다. 연락은 그대로 직접 하시면 됩니다.' : '놓치면 안 되는 연락만 모았습니다. 완료는 실제 응대 기록이나 연락 완료 입력으로만 처리됩니다.', s.conf.paused ? pill('일시 멈춤', 'warn') : '')}
    <div class="fit__main ag-work">${view === 'open' ? html`${org(s.conf, items)}` : ''}
      <div class="aic-card">${view === 'open' ? html`<p class="ag-sum"><span class="is-late">기한 지남 <b>${n('late')}</b></span><span>미응답 문의 <b>${items.filter(k => k.type === 'reply').length}</b></span><span>오늘 연락 <b>${n('today')}</b></span><span>이후 예정 <b>${n('later')}</b></span></p>` : ''}${table(['기한', '고객', '유형', '담당', 'AI', ''], items.map(row), { empty: html`<p class="aic-empty">${view === 'review' ? '검토할 건이 없습니다.' : '지금 처리할 연락이 없습니다.'}</p>` })}</div></div>`);
  const find = id => items.find(k => k.id === id), reload = () => { G.dropHome(); go(); };
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-src],[data-done],[data-open]'); if (!b) return;
    const k = find(b.dataset.src || b.dataset.done || b.dataset.open);
    if (b.dataset.src) return openSrc(k, N, reload);
    if (b.dataset.done) return done(k, reload);
    return detail(k, N, s, reload);
  });
}
const review = (box, ctx) => work(box, ctx, 'review');

function openSrc(k, N, reload) {
  if (k.kind === 'C') { location.hash = `#/crm?id=${k.sid}`; return; }
  const l = N.L.get(k.sid); if (!l) return toast(demo ? '예시 미리보기에서는 원문이 없습니다' : '원본 문의를 찾지 못했습니다', 'bad');
  openLead(l, reload);
}
async function done(k, reload) {
  const o = await formBox({ title: '연락 완료', sub: '고객과 실제로 연락한 경우에만 눌러 주세요. 원본 상담 기록에 남습니다.', ok: '완료', fields: [{ k: 'note', label: '응대 내용(선택)', type: 'area', rows: 2 }, ...(k.type === 'follow' ? [{ k: 'next', label: '다음 연락일(선택)', type: 'date' }] : [])] });
  if (o && await act(() => G.call('done', { id: k.id, note: o.note || '', next: o.next || '' }), '연락 완료로 기록했습니다')) reload();
}
async function detail(k, N, s, reload) {
  let g; try { g = await G.call('get', { id: k.id }); } catch (e) { return toast(e.message, 'bad'); }
  const D = g.draft, boss = s.owner, src = f => f.src ? html`<a class="link" href="${f.src}" target="_blank" rel="noopener">근거</a>` : f.sec === 'lead' ? html`<span class="muted">접수 원문</span>` : D.vid ? html`<a class="link" href="#/vehicles/${D.vid}">근거</a>` : '';
  const lead = N.L.get(k.sid), tel = lead?.phone || (k.kind === 'C' ? N.C.get(k.sid)?.phone : '');
  const d = modal(html`<div class="modal__in"><h2>${who(N, k)} ${clsPill(k)}</h2><p class="muted">${G.TYPE[k.type]} · ${dueText(k)}${tel ? html` · <a class="link" href="tel:${tel}">${phone(tel)}</a>` : ''}</p>
    ${D ? html`<div class="ag-draft"><h3>핵심 질문</h3>${D.q.length ? html`<ul>${D.q.map(x => html`<li>${x}</li>`)}</ul>` : html`<p class="muted">남긴 질문이 없습니다. 원문을 확인해 주세요.</p>`}
      ${D.ai ? html`<h3>AI 정리 <small class="aic-sub">참고용, 사실은 아래 근거로 확인</small></h3><p>${D.ai.need}</p>${D.ai.first.length ? html`<ul>${D.ai.first.map(x => html`<li>${x}</li>`)}</ul>` : ''}` : ''}
      <h3>확인된 사실</h3>${D.facts.length ? html`<ul>${D.facts.map(f => html`<li>${f.t} ${src(f)}</li>`)}</ul>` : html`<p class="muted">등록된 근거가 없습니다.</p>`}
      ${D.unknown.length ? html`<h3>확인 필요</h3><ul class="ag-unk">${D.unknown.map(x => html`<li>${x}</li>`)}</ul>` : ''}
      <h3>다음 행동</h3><ol>${D.next.map(x => html`<li>${x}</li>`)}</ol></div>` : html`<p>다음 연락일이 ${dueText(k)}인 고객입니다. 원문에서 지난 상담 기록을 확인한 뒤 연락해 주세요.</p>`}
    ${k.run === 'check' ? html`<p class="aic-banner aic-banner--bad">AI 응답을 받기 전에 연결이 끊겨 과금 여부를 알 수 없습니다. 자동으로 다시 부르지 않습니다.${boss ? ' 공급자 사용 기록을 확인한 뒤 해제할 수 있습니다.' : ''}</p>` : ''}
    <div class="modal__btns ag-btns">
      ${boss ? html`<button class="btn" type="button" data-x="assign">담당 지정</button><button class="btn" type="button" data-x="stop">연락 거부 표시</button>` : ''}
      ${boss && k.run === 'check' ? html`<button class="btn" type="button" data-x="clear">확인 대기 해제</button>` : ''}
      ${D && !D.ai && api.currentUser()?.kind !== 'staff' && k.run !== 'check' ? html`<button class="btn" type="button" data-x="ai">AI 정리</button>` : ''}
      <button class="btn" type="button" data-x="snooze">다시 알림</button><button class="btn" type="button" data-x="src">원문 열기</button><button class="btn btn--main" type="button" data-x="done">연락 완료</button></div></div>`, 'modal--md');
  d.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    if (x === 'src') { d.close(); return openSrc(k, N, reload); }
    if (x === 'done') { d.close(); return done(k, reload); }
    if (x === 'snooze') {
      const o = k.type === 'follow' ? await formBox({ title: '다시 알림', sub: '원본의 다음 연락일을 바꿉니다.', ok: '저장', fields: [{ k: 'day', label: '다음 연락일', type: 'date', req: 1 }] })
        : await formBox({ title: '다시 알림', sub: '응답 기한을 미룹니다.', ok: '저장', data: { min: '60' }, fields: [{ k: 'min', label: '미룰 시간', type: 'select', opts: { 30: '30분', 60: '1시간', 180: '3시간' } }] });
      if (o && await act(() => G.call('snooze', { id: k.id, day: o.day, min: +o.min }), '다시 알림을 저장했습니다')) { d.close(); reload(); }
      return;
    }
    if (x === 'assign') {
      const { users } = await G.call('staff'), o = await formBox({ title: '담당 지정', ok: '저장', data: { who: k.who }, fields: [{ k: 'who', label: '담당자', type: 'select', first: '미지정', opts: Object.fromEntries(users.map(u => [u.uid, `${u.name}${u.staff ? ' (직원)' : ''}`])) }] });
      if (o && await act(() => G.call('assign', { id: k.id, who: o.who || '' }), '담당자를 저장했습니다')) { d.close(); reload(); }
      return;
    }
    if (x === 'stop') { if (await confirmBox('연락 거부 표시', '고객이 연락을 원하지 않는 경우에만 쓰세요. 이 고객의 연락 추천이 모두 빠집니다.', '표시', true) && await act(() => G.call('stop', { id: k.id }), '연락 추천에서 뺐습니다')) { d.close(); reload(); } return; }
    if (x === 'clear') { if (await act(() => G.call('clear', { id: k.id }), '다시 실행할 수 있습니다')) { d.close(); reload(); } return; }
    if (x === 'ai') {
      // 유료 실행 전 비용 확인: 저비용 기준(서버 cheap)을 넘으면 예상 비용을 보여 주고 승인받는다
      const ok = await confirmBox('AI 정리', `${demo ? '예시 미리보기에서는 모의 AI가 답합니다(비용 없음).' : `관리자 AI 예산을 씁니다. 저비용 모델 기준 1건 ${s.cheap}원 이하만 바로 실행하고, 넘으면 예상 비용을 다시 보여 드립니다.`}`, '실행');
      if (!ok) return;
      let r; try { r = await G.call('ai', { id: k.id }); } catch (er) { return toast(er.message, 'bad'); }
      if (r.blocked === 'approval') { if (!await confirmBox('예상 비용 확인', `예상 최대 ${W(r.est)}입니다. 실행할까요?`, '승인하고 실행')) return; r = await G.call('ai', { id: k.id, approve: true }).catch(er => ({ failed: er.message })); }
      if (r.ok || r.skip === 'reuse') { toast('AI 정리를 붙였습니다', 'good'); d.close(); return detail({ ...k, run: 'ok' }, N, s, reload); }
      toast(r.blocked ? `실행하지 않았습니다: ${G.ERR[r.blocked] || r.blocked}` : r.check ? '연결이 끊겨 과금 확인 대기로 두었습니다' : `AI가 정리하지 못했습니다(${r.failed || r.skip})`, 'bad');
    }
  });
}

async function logV(box) {
  let r; try { r = await G.call('list', { view: 'log' }); } catch (e) { return page(box, html`${head('활동 기록')}<div class="fit__main">${empty('활동 기록을 볼 수 없습니다', e.message)}</div>`); }
  page(box, html`${head('활동 기록', '업무가 생기고 닫힌 이유, AI 실행과 비용, 설정 변경을 최근 60건까지 보여 줍니다. 고객 원문은 남기지 않습니다.')}
    <div class="fit__main"><div class="aic-card">${table(['시각', '업무', '내용', '처리', { t: '비용', n: 1 }], r.log.map(x => [when(x.at), x.type ? G.TYPE[x.type] : '-', [WHAT[x.what] || x.what, x.why && WHY[x.why], x.err && (G.ERR[x.err] || x.err)].filter(Boolean).join(' · '), x.by === 'system' ? '자동' : x.by, x.won ? W(x.won) : '-']), { empty: html`<p class="aic-empty">기록이 없습니다.</p>` })}</div></div>`);
}

async function settings(box) {
  let s; try { s = await G.call('settings'); } catch (e) { return page(box, html`${head('AI AGENT 설정')}<div class="fit__main">${empty('설정을 불러오지 못했습니다', e.message)}</div>`); }
  const c = s.conf, o = s.owner, dis = o ? '' : raw('disabled'), chk = (k, t, sub) => html`<label class="chk f--w"><input type="checkbox" name="${k}" ${c[k] ? raw('checked') : ''} ${dis}> ${t}${sub ? html`<small class="aic-sub">${sub}</small>` : ''}</label>`;
  const hours = Array.from({ length: 17 }, (_, i) => i + 6);
  page(box, html`${head('AI AGENT 설정', o ? '모든 새 기능은 기본 꺼짐입니다. 고객 문자·알림톡 발송은 이 기능과 연결되어 있지 않습니다.' : '대표 계정만 바꿀 수 있습니다.')}
    <div class="fit__main"><div class="aic-cols"><form class="aic-card" id="agf"><div class="aic-card__h"><h2>동작</h2></div><div class="grid grid--2">
      ${chk('enabled', 'AI AGENT 켜기', '신규 구매 문의·후속 연락을 업무로 모음')}${chk('paused', '일시 멈춤', '새 업무 생성과 AI 실행을 멈춤(기존 접수·응대는 그대로)')}
      <label class="f"><span>신규 문의 응답 기한</span><select name="replyMin" ${dis}>${[30, 60, 120, 240].map(m => html`<option value="${m}" ${m === c.replyMin ? raw('selected') : ''}>${m < 60 ? `${m}분` : `${m / 60}시간`}</option>`)}</select></label>
      <label class="f"><span>하루 브리핑 시각</span><select name="briefHour" ${dis}>${hours.map(h => html`<option value="${h}" ${h === c.briefHour ? raw('selected') : ''}>${h}시</option>`)}</select></label>
      ${chk('briefPush', '브리핑 푸시 받기', '하루 한 번, 건수만(고객 정보 없음)')}${chk('aiAuto', '신규 문의 AI 정리 자동 실행', `저비용(1건 ${s.cheap}원 이하)일 때만. 그 이상은 사람이 승인`)}
      <label class="f"><span>AI 월 목표(원)</span><input name="aiMonthWon" inputmode="numeric" value="${c.aiMonthWon}" ${dis}><small class="hint">최대 15,000원. 관리자 AI 월 한도보다 넓어지지 않습니다</small></label>
      <label class="f"><span>서버 월 목표(원)</span><input name="srvMonthWon" inputmode="numeric" value="${c.srvMonthWon}" ${dis}><small class="hint">최대 5,000원. 실제 청구는 Google Cloud 결제 화면과 대조</small></label>
      </div>${o ? html`<div class="modal__btns"><button class="btn btn--main">저장</button></div>` : ''}</form>
      <div class="aic-card"><div class="aic-card__h"><h2>이번 달 비용</h2></div>
        ${o ? html`<p>AI 정리 <b>${W(s.spent)}</b> / 목표 ${W(c.aiMonthWon)}${s.a90 ? ' · 90% 넘음' : s.a70 ? ' · 70% 넘음' : ''}</p>` : html`<p class="muted">비용은 대표에게만 보입니다.</p>`}
        <p class="aic-note muted">AI는 대표가 켠 경우 신규 문의 정리(기존 '통화 포인트' 작업, 같은 저장 위치)에만 씁니다. 예약 전에 최대 예상액을 남은 금액에 잡아 두고 실제 사용량으로 정산합니다. 단가·환율이 없거나 AI CENTER 긴급 중지 중이면 실행하지 않습니다. 70%·90%에서 한 번씩 대표에게 알립니다.</p>
        <p class="aic-note muted">서버 비용(예약 작업 매시 1회·문의 변경 시 함수 실행·Firestore 읽기)은 확정 요금이 아니며, 실제 청구서와 대조해야 합니다. 콘텐츠·시장 데이터 비용은 여기에 포함되지 않습니다.</p>
        <p class="aic-note"><a class="link" href="#/ai">AI CENTER 긴급 중지</a></p></div></div></div>`);
  if (!o) return;
  $('#agf', box).addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, conf = { enabled: f.enabled.checked, paused: f.paused.checked, briefPush: f.briefPush.checked, aiAuto: f.aiAuto.checked, replyMin: +f.replyMin.value, briefHour: +f.briefHour.value, aiMonthWon: +String(f.aiMonthWon.value).replace(/\D/g, ''), srvMonthWon: +String(f.srvMonthWon.value).replace(/\D/g, '') };
    if (conf.aiAuto && !c.aiAuto && !await confirmBox('무인 AI 정리', '새 문의가 들어올 때 사람이 누르지 않아도 저비용 AI 정리를 실행합니다(관리자 AI 예산 사용). 켤까요?', '켜기')) return;
    if (await act(() => G.call('save', { conf }), '저장했습니다')) { G.dropHome(); go(); }
  });
}
