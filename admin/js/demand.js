// 수요분석. 외부 조사(출처 필수), 자체 데이터(자동 집계), 가설·전략을 구분해 보여준다
// 조사 자료는 서버의 관리자 전용 저장소(insights)에만 두고 공개 파일에는 넣지 않는다
import { $, html, set, safeUrl, toast } from '../../js/core/util.js';
import { list, save, remove, listLeads, listEvents, loadBiz, count, pct } from './data.js';
import * as api from './api.js';
import { head, empty, formBox, act, sec, hbars, kpis, table, confirmBox } from './kit.js';
import { busy } from './ui.js';
import { findStats } from './demandcalc.js';

const SECTIONS = { segments: '고객층', psychology: '구매 심리', models: '모델별 수요', funnel: '구매 전환', strategy: '마케팅 전략' };
const KIND = { external: '외부 조사', hypothesis: '가설·전략' };
const tag = k => html`<span class="tag ${k === 'external' ? 'tag--ext' : 'tag--hyp'}">${KIND[k]}</span>`;
const own = html`<span class="tag tag--own">자체 데이터</span>`;
// "30대:37.7, 40대:37.3" 형식을 그래프로
const parse = s => String(s || '').split(/[\n,]+/).map(x => x.split(':').map(y => y.trim())).filter(x => x.length === 2 && x[1] !== '' && Number.isFinite(+x[1])).map(([k, v]) => [k, +v]);

export default async function (box, { p, label, alive }) {
  const tab = p.tab; let I = [], leads = [], ev = [], biz, home;
  const load = async () => { [I, leads, ev, biz, home] = await Promise.all([list('insights'), listLeads(), listEvents(90), loadBiz(), api.getHome()]); I.sort((a, b) => (a.order ?? 99) - (b.order ?? 99)); };
  await load();
  const reload = async () => { await load(); if (alive()) draw(); };
  async function edit(x = {}) {
    const sectionDef = SECTIONS[tab] ? tab : 'segments';
    const ext = v => v === 'external';
    const o = await formBox({ title: x.id ? '자료 수정' : '자료 추가', sub: '외부 조사는 조사 기간, 대상, 출처, 기준일을 모두 적어야 저장됩니다.', del: !!x.id, data: { section: sectionDef, kind: 'external', unit: '%', ...x }, fields: [{ k: 'section', label: '위치', type: 'select', opts: SECTIONS }, { k: 'kind', label: '구분', type: 'select', opts: KIND }, { k: 'title', label: '제목', req: 1, w: 1 }, { k: 'body', label: '내용', type: 'area' }, { k: 'series', label: '그래프 값', w: 1, ph: '30대:37.7, 40대:37.3', hint: '항목:숫자를 쉼표로 구분. 비워 두면 글만 표시합니다.' }, { k: 'unit', label: '단위' }, { k: 'order', label: '순서', type: 'num' }, { k: 'period', label: '조사 기간' }, { k: 'sample', label: '조사 대상' }, { k: 'source', label: '출처' }, { k: 'asOf', label: '기준일(발표일)', type: 'date' }, { k: 'url', label: '출처 링크', w: 1, check: v => !v || safeUrl(v) ? '' : '링크는 https:// 로 시작해야 합니다.' }] });
    if (!o) return;
    if (o !== 'delete' && ext(o.kind) && !(o.period && o.sample && o.source && o.asOf)) return toast('외부 조사는 조사 기간, 조사 대상, 출처, 기준일이 모두 필요합니다', 'bad');
    if (await act(() => o === 'delete' ? remove('insights', x.id) : save('insights', x.id, o), o === 'delete' ? '삭제했습니다' : '저장했습니다')) reload();
  }
  const item = x => html`<article class="ins"><div class="ins__h">${tag(x.kind)}<b>${x.title}</b><button class="btn" type="button" data-e="${x.id}">수정</button></div>${x.body ? html`${String(x.body).split('\n').map(t => html`<p>${t}</p>`)}` : ''}${parse(x.series).length ? hbars(parse(x.series), { fmt: v => `${v.toLocaleString()}${x.unit || ''}`, max: x.unit === '%' ? 100 : 0 }) : ''}
    ${x.kind === 'external' ? html`<p class="ins__src">조사 기간 ${x.period}, 대상 ${x.sample}, 출처 ${safeUrl(x.url) ? html`<a href="${safeUrl(x.url)}" target="_blank" rel="noopener noreferrer">${x.source}</a>` : x.source}, 기준일 ${x.asOf}</p>` : ''}</article>`;
  const listOf = s => { const L = I.filter(x => x.section === s); return L.length ? html`${L.map(item)}` : empty('등록된 자료가 없습니다', '조사 자료를 추가하거나 파일로 불러오세요.', html`<button class="btn" type="button" data-imp>파일 불러오기</button>`); };
  const btns = html`<button class="btn" type="button" data-imp>파일 불러오기</button><button class="btn btn--main" type="button" data-add>자료 추가</button><input type="file" accept="application/json,.json" id="impf" class="sr">`;
  const off = home => home.analytics === true ? empty('데이터 수집 전', '고객이 홈페이지를 이용하면 쌓입니다.') : empty('데이터 수집 전', '이용 통계 수집이 꺼져 있습니다.', html`<a class="btn" href="#/settings/data">데이터 연동 설정</a>`);
  const uniq = t => new Set(ev.filter(e => e.t === t).map(e => e.sid)).size;
  const funnel = () => {
    const visit = uniq('visit'), view = uniq('view'), click = new Set(ev.filter(e => ['tel', 'kakao'].includes(e.t)).map(e => e.sid)).size;
    const c90 = Date.now() - 90 * 864e5, L = leads.filter(l => ['buy', 'visit', 'want'].includes(l.type) && (l.createdAt?.seconds || 0) * 1000 >= c90), web = L.filter(l => l.origin === 'web'), con = L.filter(l => ['contract', 'done'].includes(l.status)), done = L.filter(l => l.status === 'done' && l.type !== 'visit');
    return { visit, view, click, web: web.length, webS: new Set(web.map(l => l.sid)).size, L: L.length, con: con.length, done: done.length };
  };
  const wantTbl = (key, title) => { const W = count(leads.filter(l => l.type === 'want'), l => l.detail?.[key]), S = count(ev.filter(e => e.t === 'search'), e => e.q?.[key === 'budget' ? 'price' : key]); return sec(title, W.length || S.length ? html`${W.length ? html`<p class="muted">희망 매물 등록</p>${hbars(W.slice(0, 6), { fmt: v => `${v}건` })}` : ''}${S.length ? html`<p class="muted" style="margin-top:10px">최근 90일 검색</p>${hbars(S.slice(0, 6), { fmt: v => `${v}회` })}` : ''}` : off(home), own); };
  // 찾기(추천) 응답: 고객이 직접 고른 구매 조건(명시적 희망). 조회·검색 같은 관심 행동과 따로 본다
  const fs90 = () => findStats(ev, leads, biz.vehicles || []);
  const byBars = r => r.length ? hbars(r.map(x => [x.label, x.ppl, `요청 ${x.req}건`]), { fmt: v => `${v}명` }) : empty('응답 없음', '');
  const findSec = F => sec('찾기에서 고른 구매 조건 (명시적 희망)', !F.req ? empty('찾기 응답 전', home.analytics === true ? '고객이 ‘나에게 맞는 테슬라 찾기’를 마치면 쌓입니다.' : '이용 통계 수집이 꺼져 있습니다.') : html`<p class="muted">요청 ${F.req}건 · 고객 ${F.ppl}명 · 맞는 재고 없음 ${F.none}건. 막대는 고객 수(같은 사람 반복은 한 번)입니다.</p>
    <div class="cols cols--3">${[['model', '희망 모델'], ['budget', '예산'], ['purpose', '용도'], ['timing', '구매 시기'], ['prio', '중요 조건']].map(([k, t]) => sec(t, byBars(F.by[k])))}</div>`, own);
  const gapSec = F => sec('희망 조건과 현재 재고', F.gaps.length ? table(['희망 조건', { t: '고객', n: 1 }, { t: '요청', n: 1 }, { t: '재고 없음 경험', n: 1 }, { t: '3개월 내 구매', n: 1 }, { t: '판매 중 재고', n: 1 }, '판단'], F.gaps.map(g => [g.label, g.ppl, g.req, g.none, g.hot, g.stock, g.buy ? html`<b class="warn">매입 검토</b>` : '충족'])) : empty('비교할 응답이 없습니다', ''), html`${own}${aiOn ? html`<button class="btn" type="button" data-ai>AI 전략 분석</button>` : ''}`);
  let aiOn = false, aiText = '';
  import('./ai-service.js').then(async m => { aiOn = m.ready(await m.settings()); if (aiOn && alive() && ['models', 'funnel'].includes(tab)) draw(); }).catch(() => {});
  const V = {
    overview() {
      const n = k => I.filter(x => x.kind === k).length, f = funnel();
      return html`${head(label, '외부 조사와 자체 데이터를 나눠서 봅니다. 자체 데이터가 쌓이면 전략을 조정하세요.', btns)}
        ${kpis([['외부 조사', `${n('external')}건`], ['가설·전략', `${n('hypothesis')}건`], ['누적 상담', `${leads.length}건`], ['희망 매물', `${leads.filter(l => l.type === 'want').length}건`, '#/customers/want'], ['최근 90일 방문', home.analytics ? f.visit : '-', '#/demand/funnel', home.analytics ? '' : '수집 꺼짐']])}
        <div class="cols dx-grid">${Object.entries(SECTIONS).filter(([k]) => k !== 'strategy').map(([k, l]) => sec(l, I.some(x => x.section === k) ? html`${I.filter(x => x.section === k).slice(0, 2).map(item)}` : empty('등록된 자료가 없습니다', '', html`<button class="btn" type="button" data-imp>파일 불러오기</button>`), html`<a class="link muted" href="#/demand/${k}">자세히</a>`))}</div>`;
    },
    segments: () => html`${head(label, '핵심 고객층 가정: 30~40대. 자체 고객 데이터가 확보되면 조정합니다.', btns)}${sec('조사 자료와 페르소나', listOf('segments'))}${sec('자체 고객', empty('데이터 수집 전', '상담에서 연령과 성별을 수집하지 않습니다. 필요하면 동의 항목을 추가한 뒤 집계할 수 있습니다.'), own)}`,
    psychology: () => html`${head(label, '', btns)}${sec('구매 동기와 망설임', listOf('psychology'))}`,
    models() {
      const F = fs90(), none = count(ev.filter(e => e.t === 'empty'), e => Object.values(e.q || {}).join(', ')), views = count(ev.filter(e => e.t === 'view'), e => e.v).slice(0, 8), name = id => { const v = biz.vehicles.find(x => x.id === id); return v ? `${v.model} ${v.trim}` : '삭제된 차량'; };
      return html`${head(label, '자체 데이터는 최근 90일 검색·조회와 누적 희망 매물 기준입니다.', btns)}
        <p class="muted">아래는 관심 행동(조회·검색·희망 매물)입니다. 찾기에서 직접 고른 구매 조건은 그 아래에 따로 봅니다.</p><div class="cols cols--3">${wantTbl('model', '모델별 관심')}${wantTbl('budget', '가격대별 관심')}${wantTbl('year', '연식별 관심')}${wantTbl('trim', '등급별 관심')}
        ${sec('HOME 모델 선택', (m => m.length ? hbars(m, { fmt: v => `${v}회` }) : off(home))(count(ev.filter(e => e.t === 'model'), e => e.q?.model)), own)}${sec('검색했지만 없던 매물', none.length ? hbars(none.slice(0, 8), { fmt: v => `${v}회` }) : off(home), own)}${sec('많이 본 차량', views.length ? hbars(views.map(([id, n]) => [name(id), n]), { fmt: v => `${v}회` }) : off(home), own)}</div>${findSec(F)}${gapSec(F)}${aiText ? sec('AI 전략 분석 (가설)', html`${aiText.split('\n').filter(Boolean).map(t => html`<p>${t}</p>`)}<p class="muted">집계 숫자만 보내 만든 제안입니다. 확인 후 필요하면 전략 자료로 저장하세요.</p><button class="btn" type="button" data-aisave>전략 자료로 저장</button>`) : ''}${sec('조사 자료', listOf('models'))}`;
    },
    funnel() {
      const f = funnel(), B = (l, v, s) => html`<div><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
      return html`${head(label, '최근 90일. 버튼 클릭은 상담 성립과 다르며 따로 셉니다.', btns)}
        ${sec('HOME 반응', home.analytics !== true ? off(home) : html`<div class="funnel">${[['HOME 방문', 'home'], ['판매 차량 보기', 'cta'], ['모델 선택', 'model'], ['영상 속 차량 보기', 'vcar'], ['상담 버튼 누름', 'consult']].map(([l, t]) => B(l, uniq(t), t === 'home' ? '세션' : `HOME 방문 대비 ${pct(uniq(t), uniq('home'))}`))}</div>`, own)}
        ${sec('구매 전환 단계', home.analytics !== true && !f.L ? off(home) : html`<div class="funnel">${B('방문', f.visit, '세션')}${B('차량 조회', f.view, `방문 대비 ${pct(f.view, f.visit)}`)}${B('상담 버튼 클릭', f.click, `조회 대비 ${pct(f.click, f.view)}`)}${B('온라인 접수', f.web, `접수 세션 ${f.webS}, 조회 대비 ${pct(f.webS, f.view)}`)}${B('전체 상담', f.L, '직접 등록 포함')}${B('계약', f.con, `상담 대비 ${pct(f.con, f.L)}`)}${B('출고', f.done, `계약 대비 ${pct(f.done, f.con)}`)}</div>`, own)}${(r => sec('추천 이용 전환 (세션)', !r.start ? empty('찾기 이용 전', '') : html`<div class="funnel">${B('방문', r.visit, '세션')}${B('찾기 시작', r.start, `방문 대비 ${pct(r.start, r.visit)}`)}${B('결과 확인', r.done, `시작 대비 ${pct(r.done, r.start)}`)}${B('상담', r.talk, `결과 대비 ${pct(r.talk, r.done)}`)}${B('계약', r.deal, `상담 대비 ${pct(r.deal, r.talk)}`)}</div><p class="muted">상담은 찾기를 마친 같은 세션의 전화·카카오·상담 버튼·온라인 접수, 계약은 그 세션 접수 건의 계약·출고입니다.</p>`, own))(fs90().funnel)}${sec('조사 자료', listOf('funnel'))}`;
    },
    strategy: () => html`${head(label, '고객층과 성과 자료를 바탕으로 한 실행 계획을 기록합니다.', btns)}${sec('전략', listOf('strategy'))}`,
  };
  const draw = () => {
    set(box, V[tab]());
    const f = $('#impf', box);
    f.onchange = async () => {
      const file = f.files[0]; f.value = ''; if (!file) return;
      let rows; try { rows = JSON.parse(await file.text()); } catch { return toast('읽을 수 없는 파일입니다', 'bad'); }
      const good = (Array.isArray(rows) ? rows : rows.items || []).filter(r => r.title && SECTIONS[r.section] && KIND[r.kind] && (r.kind !== 'external' || (r.period && r.sample && r.source && r.asOf)));
      const fresh = good.filter(r => !I.some(x => x.title === r.title && x.section === r.section));
      if (!fresh.length) return toast(good.length ? '이미 등록된 자료입니다' : '불러올 수 있는 자료가 없습니다');
      if (!await confirmBox('자료 불러오기', `${fresh.length}건을 추가합니다. 이미 있는 제목은 건너뜁니다.`, '추가')) return;
      const KEYS = ['section', 'kind', 'title', 'body', 'series', 'unit', 'order', 'period', 'sample', 'source', 'asOf', 'url'];
      if (await act(async () => { for (const r of fresh) await save('insights', null, Object.fromEntries(KEYS.filter(k => r[k] != null).map(k => [k, r[k]]))); }, `${fresh.length}건을 추가했습니다`)) reload();
    };
  };
  box.addEventListener('click', async e => {
    const ab = e.target.closest('[data-ai]'); if (ab) { const F = fs90(); const m = await import('./ai-service.js'); return busy(ab, '분석 중…', async () => { try { aiText = await m.ask({ task: 'demand', data: { total: { req: F.req, ppl: F.ppl, none: F.none, intent: F.intent }, funnel: F.funnel, by: F.by, gaps: F.gaps } }); draw(); } catch (err) { toast(err.message, 'bad'); } }); }
    if (e.target.closest('[data-aisave]')) { if (await act(() => save('insights', null, { section: 'strategy', kind: 'hypothesis', title: `AI 전략 분석 ${new Date().toLocaleDateString('ko-KR')}`, body: aiText }), '전략 자료로 저장했습니다')) { aiText = ''; reload(); } return; }
    if (e.target.closest('[data-add]')) edit(); if (e.target.closest('[data-imp]')) $('#impf', box).click(); const x = e.target.closest('[data-e]'); if (x) edit(I.find(y => y.id === x.dataset.e)); });
  draw();
}
