// CONTENT STUDIO AUTO EDITOR 화면(v4.75 PHASE 08): 결과 검토 안의 'AI 점검·수정' 칸. 계산은 cs-edit.js.
// 흐름: 점검 → 말로 수정 요청 → 비용 확인 → 수정 전 상태를 버전으로 남김 → 고친 장면만 다시 만들기 → 비교·되돌리기.
import { $, $$, html, num, toast } from '../../js/core/util.js';
import { confirmBox } from './ui.js';
import * as D from './cs-data.js';
import { VIDEO, resources } from './cs-board.js';
import * as E from './cs-edit.js';
import { quality } from './cs-quality.js';

const won = n => `${num(Math.round(n || 0))}원`;
const LV = { bad: '확인 필요', warn: '개선', tip: '참고' };
const when = t => { const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export function editorBox(P, b, vid) {
  const checks = E.analyze(P, vid).filter(c => !c.bk || c.bk === b?.k), vers = [...(P.vers || [])].reverse();
  const q = quality(P, b?.k, vid), tag = { ai: 'AI 의견', part: '일부', none: '-' };
  return html`<div class="csv-say cse"><b>AI 점검·수정</b>
    ${q.max ? html`<details class="csv-aud cse-q"><summary>품질 점검 <b>${q.total}</b> / ${q.max}점<small>${q.max < 100 ? ` · ${q.skipped.length}개 항목은 평가 안 됨` : ''}</small></summary>
      <ul>${q.items.map(x => html`<li class="${x.score == null ? 'is-off' : ''}"><span>${x.label}${tag[x.basis] ? html`<em>${tag[x.basis]}</em>` : ''}</span><i style="--v:${x.score == null ? 0 : x.score / x.max * 100}%"></i><b>${x.score == null ? '-' : x.score}<small>/${x.max}</small></b>${x.notes.length ? html`<p>${x.notes.map(n => n.t).join(' · ')}</p>` : ''}</li>`)}</ul>
      <p class="muted small">규칙으로 확인한 내부 점검이에요. 조회수 예측이 아니에요.${q.human.length ? ` 직접 확인: ${q.human.join(' / ')}` : ''}</p></details>` : ''}
    ${checks.length ? html`<ul class="cse-list">${checks.slice(0, 5).map(c => html`<li class="is-${c.lv}"><i>${LV[c.lv]}</i><span>${c.t}</span>${c.fix ? html`<button type="button" data-fix="${c.fix}" title="수정 요청에 넣기">고치기</button>` : ''}</li>`)}</ul>${checks.length > 5 ? html`<p class="muted small">외 ${checks.length - 5}건</p>` : ''}` : html`<p class="muted small">자동 점검에서 걸린 것이 없어요. 내용과 사실은 직접 확인해 주세요.</p>`}
    <textarea class="cse-req" id="csereq" rows="2" maxlength="300" placeholder="예: 첫 장면을 질문으로 · 3번 장면 5초로 · 음악 빼줘"></textarea>
    <div class="csv-swapb"><button class="btn btn--main" type="button" data-e="go">수정하기</button></div>
    ${vers.length ? html`<details class="csv-aud cse-ver"><summary>이전 버전 ${vers.length}개</summary><ul>${vers.map(v => html`<li><span><b>${when(v.at)}</b><small>${v.note || ''}</small></span><span><button type="button" data-cmp="${v.id}">비교</button><button type="button" data-back="${v.id}">되돌리기</button></span><div class="cse-diff" data-diff="${v.id}" hidden></div></li>`)}</ul></details>` : ''}</div>`;
}

export function bindEditor(box, { P, b, cur, info, mest, again }) {
  const req = $('#csereq', box); if (!req) return;
  const vid = VIDEO(b.k);
  $$('[data-fix]', box).forEach(t => t.onclick = () => { req.value = req.value ? `${req.value}, ${t.dataset.fix}` : t.dataset.fix; req.focus(); });
  const remake = async () => { if (vid) await D.runMotion({ action: 'start', pid: P.id, board: b.k, approvedWon: mest.vid + mest.tts }); };
  $('[data-e="go"]', box).onclick = async e => {
    const ops = E.parseEdit(req.value, { b, cur });
    if (!ops.length) return toast('어떤 장면을 어떻게 바꿀지 적어 주세요', 'bad');
    const I = await info, sceneWon = I?.est ? I.est(2600, 900) : null, aiN = ops.filter(o => o.k === 'ai').length;
    if (aiN && sceneWon == null) return toast('AI가 꺼져 있어 문장을 새로 쓰는 수정은 할 수 없어요. 글자 바꾸기·길이·음악 수정은 그대로 쓸 수 있어요', 'bad');
    const cost = E.editCost(ops, { sceneWon: sceneWon || 0, ttsWon: mest.tts, renderWon: mest.render, video: vid });
    if (!await confirmBox('이렇게 고칠까요?', `${ops.map(o => E.opLabel(o, vid)).join(' / ')}. ${cost.ai + cost.tts ? `예상 최대 약 ${won(cost.total)} (${[cost.ai ? `AI 다시 쓰기 ${won(cost.ai)}` : '', cost.tts ? `음성 ${won(cost.tts)}` : '', cost.render ? `영상 처리 ${won(cost.render)}` : ''].filter(Boolean).join(' + ')})` : cost.render ? `AI 비용 없음 · 영상 다시 처리하는 서버 비용 약 ${won(cost.render)}` : '비용 없음'}. 고친 장면만 다시 만들고, 지금 상태는 이전 버전으로 남겨요.`, '수정')) return;
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = '수정 중';
    try {
      const vers = E.withVer(P, `수정 전 · ${req.value.slice(0, 40)}`), r = E.applyOps(P, b.k, ops); let spent = 0;
      for (const o of r.ai) { // 문장 새로 쓰기: 기존 장면 재기획 AI(cs_scene) 재사용
        const nb = r.plan.boards.find(z => z.k === b.k), L = vid ? nb.scenes : nb.pages, x = L[o.i]; if (!x) continue;
        const res = await D.runScene({ kind: vid ? 'scene' : 'page', index: o.i, item: x, prev: L[o.i - 1] || null, next: L[o.i + 1] || null, note: o.note, plan: { title: r.plan.title, message: r.plan.message, board: b.k }, style: P.style, type: P.type });
        E.applyAi(r.plan, b.k, o.i, res.text[vid ? 'scene' : 'page']); spent += res.cached ? 0 : (res.cost ?? 0);
        r.plan.log = [...(r.plan.log || []), { t: 'edit', won: res.cached ? 0 : (res.cost ?? 0), cached: !!res.cached, at: Date.now() }];
      }
      r.plan.res = resources(r.plan);
      const patch = { plan: r.plan, vers, stage: 'review', approved: null, ...(r.audioChanged ? { audio: r.audio } : {}), ...(spent ? { cost: { ...(P.cost || {}), actualWon: (P.cost?.actualWon || 0) + spent } } : {}) };
      await D.save(P.id, patch); Object.assign(P, patch);
      await remake().catch(err => toast(`영상: ${err.message}`, 'bad'));
      toast(vid ? '고쳤어요. 바뀐 장면만 다시 만들고 있어요' : '고쳤어요', 'good');
    } catch (err) { toast(err.message || '수정하지 못했어요', 'bad'); }
    again();
  };
  const ver = id => (P.vers || []).find(v => v.id === id);
  $$('[data-cmp]', box).forEach(t => t.onclick = () => {
    const v = ver(t.dataset.cmp), el = $(`[data-diff="${v?.id}"]`, box); if (!v || !el) return;
    const d = [...E.diff(v.plan, P.plan), ...E.audioDiff(v.audio, P.audio).map(x => `${x} 바뀜`)];
    el.hidden = !el.hidden; el.innerHTML = String(d.length ? html`<p class="muted small">그때 → 지금</p><ul>${d.slice(0, 12).map(x => html`<li>${x}</li>`)}</ul>` : html`<p class="muted small">지금과 같아요.</p>`);
  });
  $$('[data-back]', box).forEach(t => t.onclick = async () => {
    const v = ver(t.dataset.back); if (!v) return;
    if (!await confirmBox('이 버전으로 되돌릴까요?', `${when(v.at)} 상태로 돌아가요. 지금 상태도 이전 버전으로 남겨요.${vid ? ` 영상은 바뀐 장면만 다시 만들어요(최대 약 ${won(mest.render + mest.tts)}).` : ''}`, '되돌리기')) return;
    try {
      const vers = E.withVer(P, '되돌리기 전'), patch = { plan: v.plan, audio: v.audio || null, vers, stage: 'review', approved: null };
      await D.save(P.id, patch); Object.assign(P, patch); await remake().catch(err => toast(`영상: ${err.message}`, 'bad')); toast('되돌렸어요', 'good');
    } catch (err) { toast(err.message || '되돌리지 못했어요', 'bad'); }
    again();
  });
}
