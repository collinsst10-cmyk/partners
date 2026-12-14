// 운영관리 > 많이 묻는 질문(AI 계획 4번). 고객이 남긴 질문을 주제별로 세어 대표가 매물 정보·안내 글을 보강할 곳을 보여 준다.
// 읽기: 상담문의(앱 공용 저장본 재사용) + insights/faqAsk-YYYYMM(최근 월 1~3문서). AI 묶기는 대표가 누를 때만, 결과는 insights/faq에 저장해 다시 쓴다.
import { html, set, $, $$, num, toast, toMs } from '../../js/core/util.js';
import { collect, applyGroups, aiInput, sigOf } from '../../js/core/faq.js';
import * as api from '../../admin/js/api.js';
import * as AI from '../../admin/js/ai-service.js';
import { read, write } from '../../admin/js/suite.js';
import { listLeads } from '../../admin/js/data.js';
import { bar, ic, empty, busy, ago } from './ui.js';

const PERIOD = [[30, '30일'], [90, '90일'], [0, '전체']];
const months = n => Array.from({ length: n }, (_, i) => { const d = new Date(Date.now() + 9 * 3600e3); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); return d.toISOString().slice(0, 7).replace('-', ''); });
const asksOf = docs => docs.flatMap(d => Object.values(d?.qs || {})).map(x => ({ q: x.q, n: x.n, car: x.car, at: toMs(x.at) }));

// 운영관리 첫 화면 숫자(최근 90일). 상담문의 저장본만 써서 추가 읽기 없이
export async function faqCount() { return collect((await listLeads()).filter(l => l.type !== 'sell'), [], { days: 90 }).total; }

export default async function faqView(box, me, alive) {
  const [L, V, S, ...M] = await Promise.all([listLeads(), api.listVehicles().catch(() => []), AI.settings().catch(() => null), ...months(4).map(m => read('insights', `faqAsk-${m}`).catch(() => null))]);
  const saved = await read('insights', 'faq').catch(() => null);
  if (!alive()) return;
  const leads = L.filter(l => l.type !== 'sell'), asks = asksOf(M), cars = Object.fromEntries(V.map(v => [v.id, [v.year && `${String(v.year).slice(2)}년`, v.model, v.trim].filter(Boolean).join(' ')]));
  const st = { days: 90, ai: saved?.groups ? saved : null };
  const qrow = x => html`<li><span>${x.q}</span><small>${x.n > 1 ? `${x.n}번` : ago(x.at)}</small></li>`;
  const carRow = c => html`<a class="faq-car" href="#/car/${c.id}">${ic('cars')}<span>${c.name || '삭제된 매물'}</span><small>${c.n}건</small>${ic('chev')}</a>`;
  const draw = () => {
    const R = collect(leads, asks, { days: st.days, cars }), top = R.topics[0]?.n || 1, G = st.ai ? applyGroups(st.ai.groups, R.qs) : [];
    const period = PERIOD.find(p => p[0] === st.days)[1];
    set(box, html`${bar('많이 묻는 질문', { back: '#/ops' })}<section class="pad ops faq">
      <div class="segs segs--3 segs--sm" role="radiogroup" aria-label="기간">${PERIOD.map(([d, t]) => html`<label><input type="radio" name="fd" value="${d}" ${d === st.days ? 'checked' : ''}><span>${t}</span></label>`)}</div>
      <div class="ops-big"><small>${st.days ? `최근 ${period}` : '전체 기간'} 고객 질문</small><b>${num(R.total)}건</b><span class="muted">상담문의 ${num(R.nLead)}건${R.nAsk ? ` · ASK 자유 질문 ${num(R.nAsk)}건` : ''}${R.unique < R.total ? ` · 같은 질문 합쳐 ${num(R.unique)}개` : ''}</span></div>
      ${R.total ? html`
        <h2 class="ops-h">주제별 · 많이 물은 순서</h2>
        <ul class="dh-list faq-list">${R.topics.map(t => html`<li><details><summary><span>${t.name}<i class="ops-meter"><b style="width:${Math.max(4, Math.round(t.n / top * 100))}%"></b></i></span><small>${t.n}건</small>${ic('chev')}</summary>
          <div class="faq-b">${t.fix ? html`<p class="faq-fix">${ic('edit')}<span>${t.fix}</span></p>` : ''}
            <ul class="faq-qs">${t.qs.slice(0, 6).map(qrow)}</ul>${t.qs.length > 6 ? html`<p class="muted small">그 밖에 ${t.qs.length - 6}개</p>` : ''}
            ${t.cars.length ? html`<div class="faq-cars"><small class="muted">이 질문이 많은 매물</small>${t.cars.map(carRow)}</div>` : ''}</div></details></li>`)}</ul>
        ${G.length ? html`<h2 class="ops-h">AI가 같은 뜻끼리 묶은 질문</h2><ul class="dh-list faq-list">${G.map(g => html`<li><details><summary><span>${g.t}</span><small>${g.n}건</small>${ic('chev')}</summary><div class="faq-b">${g.fix ? html`<p class="faq-fix">${ic('edit')}<span>${g.fix}</span></p>` : ''}<ul class="faq-qs">${g.qs.slice(0, 8).map(qrow)}</ul></div></details></li>`)}</ul>
          <p class="muted small ops-foot">${ago(st.ai.at)} 묶음 · 그 뒤 들어온 질문은 위 주제별 목록에 먼저 보여요.</p>` : ''}
        ${R.unique >= 3 ? html`<button class="btn faq-ai" type="button" id="fai" ${S && AI.ready(S) ? '' : 'disabled'}>${ic('spark')}${G.length ? '새 질문까지 다시 묶기' : `질문 ${Math.min(R.unique, 80)}개 AI로 묶기`}</button>
          <p class="muted small ops-foot">${S && AI.ready(S) ? '누를 때만 관리자 AI 예산으로 한 번 부릅니다. 이름·연락처는 보내지 않아요.' : 'AI가 꺼져 있어요. 운영관리 > AI 설정에서 켜면 쓸 수 있어요.'}</p>` : ''}`
      : empty('아직 모인 질문이 없습니다', '고객이 차량 상세 ASK PARTNERS나 상담문의에 질문을 남기면 여기에 모여요.')}
      <p class="muted small ops-foot">질문 문장만 모으고 고객 이름·연락처는 보이지 않아요. 판매 견적 문의는 빼고 셉니다.</p>
    </section>`);
    $$('input[name=fd]', box).forEach(i => i.onchange = () => { st.days = +i.value; draw(); });
    const b = $('#fai', box); if (b) b.onclick = () => busy(b, 'AI가 묶는 중…', async () => {
      const list = aiInput(R.qs), sig = sigOf(list);
      if (st.ai?.sig === sig) return toast('새로 들어온 질문이 없어 이전 결과를 그대로 씁니다');
      try {
        const r = (await AI.call('run', { task: 'faq', data: { qs: list } })).text;
        if (!Array.isArray(r?.groups)) throw new Error('AI 응답 형식이 바르지 않습니다');
        st.ai = { sig, groups: r.groups, at: Date.now(), days: st.days };
        await write(['insights', 'faq'], { ...st.ai, at: new Date(st.ai.at) }).catch(e => console.warn('묶음 저장 실패', e));
        toast('묶었습니다. 질문 문장은 고객이 쓴 그대로예요', 'good'); draw();
      } catch (e) { toast(e.message || 'AI가 묶지 못했습니다', 'bad'); }
    });
  };
  if (st.ai) st.ai.at = toMs(st.ai.at);
  draw();
}
