// ASK PARTNERS 검토 답변(PARTNERS REPORT 화면 아래): 모델 질문을 고르고 AI 초안 → 대표가 고치고 → 공개
// 차량 사실(가격·주행거리·배터리·이력·옵션)이 바뀌면 고객 화면에서 자동으로 숨는다(factSig). 데이터로 바로 답하는 기본 질문은 여기서 만들지 않는다
import { $, $$, html, set, toast } from '../../js/core/util.js';
import { MODEL_QS, factSig } from '../../js/core/askp.js';
import * as S from './suite.js';
import * as AI from './ai-service.js';
import { act, busy } from './kit.js';
import { opts } from './ui.js';

const GO = { none: '연결 없음', why: '대표가 고른 이유', opts: '주요 옵션', check: '대표 점검', hist: '과거이력', docs: '증빙자료', spec: '상세정보', cost: '구매비용', visit: '방문예약', buy: '바로구매', consult: '상담' };
export async function qaPanel(box, v, id) {
  const cur = await S.read('vehicles', id, 'report', 'qa').catch(() => null), sig = factSig(v);
  let items = (cur?.items || []).map(x => ({ ...x })), pub = cur?.published === true;
  const cand = [...(MODEL_QS[v.model] || []), ...MODEL_QS.common];
  const draw = () => set(box, html`<section class="sec"><div class="sec__h"><h2>ASK PARTNERS 검토 답변</h2><label class="sw"><input type="checkbox" id="qpub" ${pub ? html`checked` : ''}><i></i><span>고객 공개</span></label></div>
    <p class="muted">가격·배터리·비용·이력·확인할 사항 질문은 고객 화면이 등록 데이터로 바로 답합니다(비용 없음). 여기서는 모델 비교·유지비처럼 일반 지식이 필요한 질문만 AI 초안 → 검토 → 공개합니다. ${cur && cur.sig !== sig ? '차량 정보가 바뀌어 지금 공개 답은 고객 화면에서 숨겨져 있습니다. 다시 확인 후 저장해 주세요.' : ''}</p>
    <div class="chips">${cand.map(q => html`<label class="sw"><input type="checkbox" data-cq value="${q}" ${items.some(x => x.q === q) ? html`checked` : ''}><i></i><span>${q}</span></label>`)}</div>
    <p class="ph__btns"><button class="btn" type="button" id="qgen">고른 질문 AI 초안 만들기</button><button class="btn btn--main" type="button" id="qsv">저장</button></p>
    ${items.map((x, i) => html`<div class="flawr" data-qi="${i}"><b>${x.q}</b><label class="f f--w"><span>결론 (한 문장)</span><input data-qf="c" value="${x.c}" maxlength="120"></label><label class="f f--w"><span>근거 (한 줄에 하나, 2~4개)</span><textarea data-qf="r" rows="3">${(x.r || []).join('\n')}</textarea></label><label class="f f--w"><span>고려할 점 (선택)</span><textarea data-qf="w" rows="2">${(x.w || []).join('\n')}</textarea></label><label class="f"><span>연결 화면</span><select data-qf="go">${opts(GO, x.go || 'none')}</select></label><label class="f"><span>출처 표시</span><input data-qf="src" value="${x.src || ''}" maxlength="60"></label><button class="btn btn--bad" type="button" data-qx>삭제</button></div>`)}</section>`);
  draw();
  const sync = () => $$('[data-qi]', box).forEach(el => { const x = items[+el.dataset.qi]; $$('[data-qf]', el).forEach(f => { const k = f.dataset.qf; x[k] = ['r', 'w'].includes(k) ? f.value.split(/\n+/).map(s => s.trim()).filter(Boolean).slice(0, 4) : f.value.trim(); }); });
  box.onclick = e => {
    if (e.target.closest('[data-qx]')) { sync(); items.splice(+e.target.closest('[data-qi]').dataset.qi, 1); return draw(); }
    if (e.target.closest('#qgen')) return busy(e.target.closest('#qgen'), 'AI 작성 중', async () => {
      sync(); const qs = $$('[data-cq]:checked', box).map(x => x.value).filter(q => !items.some(y => y.q === q)); if (!qs.length) return toast('새로 만들 질문을 골라 주세요', 'bad');
      try { const r = await AI.call('run', { task: 'qa', data: { id, qs } }); items.push(...(r.text?.items || []).map(x => ({ q: x.q, c: x.c, r: x.r, w: x.w, go: x.go, src: x.src }))); draw(); toast('초안을 만들었습니다. 사실인지 확인한 뒤 저장해 주세요', 'good'); }
      catch (x) { toast(x.message || 'AI 초안을 만들지 못했습니다', 'bad'); }
    });
    if (e.target.closest('#qsv')) return busy(e.target.closest('#qsv'), '저장 중', async () => {
      sync(); pub = $('#qpub', box).checked; const ok = items.filter(x => x.q && x.c);
      await act(() => S.write(['vehicles', id, 'report', 'qa'], { published: pub, items: ok.slice(0, 6), sig }), pub ? '저장했습니다. 고객 화면에 반영됩니다' : '비공개로 저장했습니다');
    });
  };
}
