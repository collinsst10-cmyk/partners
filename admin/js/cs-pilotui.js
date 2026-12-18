// CONTENT STUDIO AUTO PILOT 화면(v4.79 PHASE 12): HOME의 '자동 운영' 칸(오늘 만들 콘텐츠)과 설정의 운영 방향. 서버는 functions/lib/content-pilot.js.
// 자동으로 하는 일은 예약까지다. 제작은 대표가 한 번 눌러 시작하고(비용 확인), 게시는 검수·승인 뒤에만 한다.
import { $, $$, html, num, toast } from '../../js/core/util.js';
import { confirmBox, busy } from './ui.js';
import * as api from './api.js';
import { sec, act } from './kit.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';
import { createFrom } from './cs-visual.js';

import { TOPICS, DAYS, norm, nextDay } from './cs-pilot.js';
const PLAT = [['yt_shorts', 'YouTube Shorts'], ['ig_reels', 'Instagram Reels'], ['ig_carousel', 'Instagram 카드'], ['ig_feed', 'Instagram 피드']];
const won = n => `${num(Math.round(n || 0))}원`;
const dayOf = d => `${+d.slice(4, 6)}.${+d.slice(6, 8)}`;

/* ---------- HOME: 자동 운영 상태 + 오늘 만들 콘텐츠 ---------- */
export async function pilotHome() {
  const s = norm(await D.pilot().catch(() => null)); if (!s.on) return { html: '', bind() {} };
  const [T, st] = await Promise.all([D.pilotTasks().catch(() => []), D.pilotState().catch(() => null)]);
  const open = T.filter(t => t.state === 'proposed').sort((a, b) => b.day.localeCompare(a.day)), made = st?.made ?? T.filter(t => t.state === 'made').length;
  const line = s.paused ? '일시 중지 중이에요. 설정에서 다시 시작할 수 있어요.' : `이번 달 ${made}/${s.monthGoal}개 · 예산 ${won(st?.spent || 0)} / ${won(s.monthWon)} · 다음 제작일 ${nextDay(s) || '없음'}`;
  const h = sec('자동 운영', html`<p class="muted small csa-line">${line} <a href="#/cs/settings">운영 방향</a></p>
    ${open.length ? html`<ul class="csa-list">${open.slice(0, 3).map(t => html`<li><div class="csa-task"><b>${t.title}</b><small>${dayOf(t.day)} 예약 · ${TOPICS[t.topic] || ''} · ${t.why}${t.capWon ? ` · 한도 ${won(t.capWon)}` : ''}</small><span>${t.needIdea ? html`<a class="btn btn--main" href="#/cs/create?ideas=1">AI 아이디어 받기</a>` : html`<button class="btn btn--main" type="button" data-pt="${t.day}">제작</button>`}<button class="btn btn--text" type="button" data-px="${t.day}">건너뛰기</button></span></div></li>`)}</ul>` : s.paused ? '' : html`<p class="muted small">지금 기다리는 작업이 없어요. 제작일 아침에 오늘 만들 콘텐츠가 올라와요.</p>`}`);
  return { html: h, bind(box, { set_, reload }) {
    $$('[data-px]', box).forEach(b => b.onclick = async () => { await act(() => D.runPilot({ action: 'dismiss', day: b.dataset.px }), '건너뛰었어요'); reload(); });
    $$('[data-pt]', box).forEach(b => b.onclick = () => busy(b, '준비 중', async () => {
      const t = open.find(x => x.day === b.dataset.pt); let r = null;
      if (t.vid) { const v = (await api.listVehicles().catch(() => [])).find(x => x.id === t.vid); if (!v) return toast('매물을 찾지 못했어요. 건너뛰어 주세요', 'bad'); r = { type: t.type, vid: v.id, v, title: t.title }; }
      else if (t.idea) { const B = await D.ideaBatches().catch(() => []), bt = B.find(x => x.id === t.idea.bid), k = bt?.ideas?.findIndex(i => i.id === t.idea.id) ?? -1; if (k < 0) return toast('아이디어를 찾지 못했어요. 건너뛰어 주세요', 'bad'); r = { type: t.type, idea: { ...bt.ideas[k], bid: bt.id, k }, title: t.title }; }
      else r = { type: t.type, title: t.title, text: t.src ? `${t.src.t}. 원문(${t.src.url})의 내용을 확인한 사실만 다룬다.` : t.title };
      let id; if (!await act(async () => { id = await createFrom(r, set_); const outs = (t.outs || []).filter(o => C.OUT[o] && (C.TYPES[t.type]?.outs || []).includes(o)); await D.save(id, { pilot: t.day, ...(outs.length ? { outs } : {}) }); await D.runPilot({ action: 'made', day: t.day, projectId: id }); })) return;
      location.hash = `#/cs/create?id=${id}&go=1`; // 제작 화면에서 비용을 한 번 확인한 뒤 시작한다
    }));
  } };
}

/* ---------- 설정: 운영 방향(대표만 저장) ---------- */
export async function pilotSettings(boss) {
  const s = norm(await D.pilot().catch(() => null)), st = await D.pilotState().catch(() => null), dis = boss ? '' : 'disabled';
  const sum = Object.values(s.topics).reduce((a, b) => a + (+b || 0), 0);
  const h = sec('자동 운영 (AUTO PILOT)', html`<form id="cspilot"><label class="cs-check"><input type="checkbox" name="on" ${s.on ? 'checked' : ''} ${dis}><span><b>자동 운영 켜기</b><small>제작 요일 아침마다 주제 비중에 맞춰 오늘 만들 콘텐츠를 HOME에 올려요. 제작은 대표가 눌러야 시작하고(비용 확인), 게시는 검토를 마친 뒤에만 해요.</small></span></label>
      <label class="cs-check"><input type="checkbox" name="paused" ${s.paused ? 'checked' : ''} ${dis}><span><b>일시 중지</b><small>설정은 그대로 두고 새 작업 예약만 멈춰요.</small></span></label>
      <label class="f"><span>콘텐츠 운영 방향</span><textarea name="direction" rows="2" maxlength="300" placeholder="예: 테슬라를 처음 사는 사람이 궁금해하는 내용을 쉽게" ${dis}>${s.direction}</textarea></label>
      <div class="cs-grid3"><label class="f"><span>한 달 제작 목표</span><input name="monthGoal" inputmode="numeric" value="${s.monthGoal}" ${dis}><small class="hint">개</small></label><label class="f"><span>한 달 예산</span><input name="monthWon" inputmode="numeric" value="${s.monthWon}" ${dis}><small class="hint">원 · AI 이미지·영상·음성 합계</small></label><label class="f"><span>콘텐츠 1개 한도</span><input name="perWon" inputmode="numeric" value="${s.perWon}" ${dis}><small class="hint">원</small></label></div>
      <div class="f"><span>제작 요일</span><div class="csa-chips">${DAYS.map((d, i) => html`<label><input type="checkbox" name="day" value="${i}" ${s.days.includes(i) ? 'checked' : ''} ${dis}><i>${d}</i></label>`)}</div></div>
      <div class="f"><span>만들 형식</span><div class="csa-chips csa-chips--w">${PLAT.map(([k, l]) => html`<label><input type="checkbox" name="plat" value="${k}" ${s.platforms.includes(k) ? 'checked' : ''} ${dis}><i>${l}</i></label>`)}</div></div>
      <div class="f"><span>주제 비중 <small class="muted">합계 ${sum} · 비율로 계산해요</small></span><div class="csa-topics">${Object.entries(TOPICS).map(([k, l]) => html`<label><span>${l}</span><input name="t_${k}" inputmode="numeric" value="${s.topics[k]}" ${dis}></label>`)}</div></div>
      ${boss ? html`<div class="modal__btns"><button class="btn" type="button" id="csprun">지금 한 번 실행</button><button class="btn btn--main">저장</button></div>` : ''}</form>
    <p class="muted small">${st?.at ? `마지막 실행 ${new Date(D.ms(st.at)).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · 이번 달 ${st.made || 0}개 제작` : '아직 실행한 적이 없어요. 매일 아침 8시 20분 소재 수집 뒤에 함께 실행돼요.'} · AI 아이디어 자동 생성과 대표 확인 없는 자동 제작은 아직 연결하지 않았어요(유료 호출 없음).</p>
    ${st?.log?.length ? html`<details class="csa-log"><summary>작업 기록 ${st.log.length}건</summary><ul>${[...st.log].reverse().slice(0, 20).map(l => html`<li><small>${new Date(l.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>${l.t}</li>`)}</ul></details>` : ''}`);
  return { html: h, bind(box, reload) {
    const f = $('#cspilot', box); if (!f || !boss) return;
    const read = () => { const n = k => +String(f.elements[k].value).replace(/[^0-9]/g, '') || 0; return { on: f.elements.on.checked, paused: f.elements.paused.checked, direction: f.elements.direction.value.trim().slice(0, 300), monthGoal: Math.min(60, n('monthGoal')), monthWon: n('monthWon'), perWon: Math.min(15000, n('perWon')), days: $$('[name=day]:checked', f).map(x => +x.value), platforms: $$('[name=plat]:checked', f).map(x => x.value), topics: Object.fromEntries(Object.keys(TOPICS).map(k => [k, Math.min(100, n(`t_${k}`))])) }; };
    f.onsubmit = async e => {
      e.preventDefault(); const v = read();
      if (v.on && (!v.days.length || !v.platforms.length || !Object.values(v.topics).some(x => x > 0))) return toast('제작 요일·형식·주제 비중을 하나 이상 골라 주세요', 'bad');
      if (v.on && !s.on && !await confirmBox('자동 운영을 켤까요?', `제작 요일 아침마다 오늘 만들 콘텐츠를 HOME에 올려요. 한 달 ${v.monthGoal}개, 예산 ${won(v.monthWon)} 안에서만 예약해요. 제작과 게시는 대표가 확인해야 진행돼요.`, '켜기')) return;
      await busy($('.btn--main', f), '저장 중', () => act(() => D.savePilot(v), '저장했습니다')); reload();
    };
    $('#csprun', box).onclick = e => busy(e.currentTarget, '실행 중', async () => { try { const r = await D.runPilot({ action: 'run' }); toast(r.task ? `오늘 작업을 예약했어요: ${r.task.title}` : `예약하지 않았어요${r.why ? ` (${r.why})` : ''}`, 'good'); } catch (err) { toast(err.message, 'bad'); } reload(); });
  } };
}
