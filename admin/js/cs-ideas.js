// CONTENT STUDIO AI IDEA ENGINE(v4.69, PHASE 02+03). CREATE 첫 화면: 기획 방향 → (세부 설정) → 비용 확인 후 AI 아이디어 → 카드 선택 → 프로젝트.
// 유료 AI는 사람이 예상 비용을 보고 누를 때만 부른다. 결과는 contentIdeas에 저장해 다시 열어도 비용이 없다. 소재는 서버가 모은 실제 자료만 보여 준다.
import { load as loadPerf } from './cs-statsui.js';
import { perfBrief } from './cs-opt.js';
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { fullName, keyFacts } from '../../js/core/model.js';
import { confirmBox, busy } from './ui.js';
import { waitBar } from './cs-prog.js';
import * as api from './api.js';
import { sec, empty, act, formBox } from './kit.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';

const won = n => n == null ? '-' : `${num(Math.round(n))}원`;
const when = t => { const m = D.ms(t) || +t || 0; if (!m) return '-'; const d = new Date(m); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ago = t => { const m = +t || D.ms(t); if (!m) return ''; const h = (Date.now() - m) / 36e5; return h < 1 / 6 ? '방금' : h < 1 ? `${Math.floor(h * 60)}분 전` : h < 24 ? `${Math.floor(h)}시간 전` : `${Math.floor(h / 24)}일 전`; };
const total = i => C.SCORES.reduce((s, [k]) => s + (i.score?.[k] || 0), 0);
const outLabel = k => C.OUT[k]?.label || '';
const live = i => !['dismissed', 'used'].includes(i.state);

// 소재 한 줄(출처·시각·원문·상태 배지)
export const srcRow = s => html`<li class="csx-src" data-sid="${s.id}"><span class="csx-kind csx-kind--${s.kind}">${C.KINDS[s.kind] || ''}</span>
  <div><a href="${s.url}" target="_blank" rel="noopener">${s.t}</a><small>${[s.src, s.pubAt ? `게시 ${when(s.pubAt)}` : '', `수집 ${when(s.at)}`, s.views ? `조회 ${num(s.views)}` : '', s.traffic ? `검색 ${s.traffic}` : ''].filter(Boolean).join(' · ')}</small></div>
  <span class="csx-flags">${s.made ? html`<a class="csx-flag" href="#/cs/create?id=${s.made}">이미 다룬 주제</a>` : ''}${s.dup ? html`<span class="csx-flag">비슷한 소재 있음</span>` : ''}<button type="button" class="csx-flag ${s.verify === 'checked' ? 'is-on' : ''}" data-check="${s.id}" title="원문을 열어 사실을 확인했으면 누르세요">${s.verify === 'checked' ? '원문 확인함' : '원문 확인 전'}</button></span></li>`;

// HOME의 AI INSIGHTS: 저장된 결과만 읽는다(AI 호출 없음)
let homeS = [];
export const lastSources = () => homeS;
export async function insights() {
  const [B, S, st] = await Promise.all([D.ideaBatches().catch(() => []), D.sources().catch(() => []), D.collectState().catch(() => null)]); homeS = S;
  const all = B.flatMap(b => (b.ideas || []).map((i, k) => ({ ...i, bid: b.id, k })));
  const fresh = (B[0]?.ideas || []).map((i, k) => ({ ...i, bid: B[0].id, k })).filter(live).slice(0, 3);
  const saved = all.filter(i => i.state === 'saved').sort((a, b) => total(b) - total(a)).slice(0, 3);
  const news = S.filter(s => s.kind === 'news' && !s.dup && !s.made).slice(0, 3), trend = S.filter(s => ['trend', 'video'].includes(s.kind)).slice(0, 3);
  const card = i => html`<a class="csx-mini" href="#/cs/create?open=${i.bid}.${i.k}"><b>${i.title}</b><small>${C.dirOf(i.type)?.[1] || ''} · ${C.styleOf(i.style)?.[1] || ''}</small></a>`;
  const list = (t, L, f, e) => html`<div><h3>${t}</h3>${L.length ? f(L) : html`<p class="muted small">${e}</p>`}</div>`;
  return html`<div class="csx-ins">
    <div class="csx-ins__top"><span class="csx-ai">AI</span><p>${B[0] ? html`최근 AI 기획 ${when(B[0].at)} · ${C.dirOf(B[0].dir)?.[1] || ''} ${(B[0].ideas || []).length}개 · ${B[0].cost?.cached ? '저장된 결과 재사용' : `비용 ${won(B[0].cost?.actual)}`}` : '아직 AI 아이디어를 받지 않았습니다'}</p><span class="muted small">소재 수집 ${st?.at ? `${when(st.at)} (${ago(st.at)})` : '아직 없음'}</span><a class="btn" href="#/cs/create">아이디어 받기</a></div>
    <div class="csx-ins__cols">
      ${list('추천 아이디어', fresh, L => html`<div class="csx-minis">${L.map(card)}</div>`, 'CREATE에서 아이디어를 받으면 여기에 보입니다.')}
      ${list('아직 만들지 않은 유망 주제', saved, L => html`<div class="csx-minis">${L.map(card)}</div>`, '저장한 아이디어가 없습니다.')}
      ${list('주목할 만한 소재', news, L => html`<ul class="csx-srcs csx-srcs--mini">${L.map(srcRow)}</ul>`, '수집한 뉴스가 없습니다.')}
      ${list('최근 트렌드', trend, L => html`<ul class="csx-srcs csx-srcs--mini">${L.map(srcRow)}</ul>`, '자동차 관련 검색 트렌드·인기 영상이 아직 없습니다.')}
    </div></div>`;
}
export function bindChecks(root, getS, redraw) {
  const had = root._csChk; root._csChk = { getS, redraw }; if (had) return; // 다시 그려도 한 번만 붙인다
  root.addEventListener('click', async e => {
    ({ getS, redraw } = root._csChk);
    const b = e.target.closest('[data-check]'); if (!b) return; const s = getS().find(x => x.id === b.dataset.check); if (!s) return;
    if (await act(() => D.checkSource(s.id, s.verify !== 'checked'))) { s.verify = s.verify === 'checked' ? 'link' : 'checked'; redraw?.(); }
  });
}

// CREATE 첫 화면
export async function ideaScreen(box, ctx, nav) {
  const [S0, B0, st0, L, vs, set_] = await Promise.all([D.sources().catch(() => []), D.ideaBatches().catch(() => []), D.collectState().catch(() => null), D.list().catch(() => []), api.listVehicles().catch(() => []), D.settings()]);
  let S = S0, B = B0, st = st0, info = null, cur = B[0]?.id || null, kind = 'all', showSrc = false, showOpt = false, showAdv = false, focus = ctx.q.get('open');
  const o = { dir: 'auto', cats: [], n: 6, aud: 'all', dedupe: true };
  // 실제 성과가 충분히 쌓였으면(v4.78) 아이디어 기획에 함께 넘긴다. 없으면 null
  const perf = L.some(p => p.stage === 'published') ? await loadPerf(L).then(x => perfBrief(x.R, { type: k => C.TYPES[k]?.label || k, style: k => C.styleOf(k)?.[1] || k })).catch(() => null) : null;
  const open = ctx.q.get('open'); if (open) { const [bid] = open.split('.'); if (B.some(b => b.id === bid)) cur = bid; }
  const cars = vs.filter(v => !v.deletedAt && !v.isTest && v.published === true && ['available', 'contract'].includes(v.status));

  // AI에 보낼 자료: 방향에 맞는 실제 소재만, 토큰을 아끼려 개수를 줄인다
  const pickSources = () => {
    const ok = S.filter(s => !s.dup && (!o.cats.length || o.cats.includes(s.cat)));
    const by = k => ok.filter(s => s.kind === k);
    const pick = { trending: [...by('trend'), ...by('video'), ...by('news')].slice(0, 30), viral: [...by('video'), ...by('trend'), ...by('news')].slice(0, 20), partners: [...by('listing'), ...by('news')].slice(0, 16),
      interesting: by('news').slice(0, 8), knowledge: by('news').slice(0, 12), evergreen: by('news').slice(0, 6) }[o.dir] || [...by('news').slice(0, 18), ...by('trend').slice(0, 6), ...by('video').slice(0, 6)];
    return pick.filter(s => s.kind !== 'listing' || o.dir === 'partners');
  };
  const payload = (mode = 'new', base = null) => {
    const src = pickSources(), all = B.flatMap(b => b.ideas || []);
    const data = { dir: o.dir, mode, n: mode === 'new' ? o.n : 3, aud: o.aud, cats: o.cats,
      sources: src.map(s => ({ t: s.t, sum: s.sum, src: s.src, at: s.pubAt ? new Date(s.pubAt).toISOString().slice(0, 10) : '', kind: s.kind })),
      made: o.dedupe ? L.filter(p => p.stage !== 'archived').map(p => p.title).filter(Boolean).slice(0, 40) : [],
      avoid: o.dedupe ? [...all.filter(i => i.state === 'dismissed'), ...all.filter(i => i.state !== 'dismissed')].map(i => i.title).slice(0, 30) : [],
      ...(o.dir === 'partners' ? { cars: cars.slice(0, 6).map(v => ({ name: [v.year && `${v.year}년식`, fullName(v)].filter(Boolean).join(' '), price: '', facts: keyFacts(v).map(f => f[0]).filter(Boolean) })) } : {}),
      ...(base ? { base: { title: base.title, core: base.core, hook: base.hook } } : {}), ...(perf ? { perf } : {}) };
    return { data, src };
  };
  const estOf = p => info?.est(JSON.stringify(p.data).length + 2200);

  async function generate(mode = 'new', base = null) {
    info ||= await D.aiInfo();
    if (!info.ok) return toast(info.err || 'AI 설정(모델·단가·환율)을 먼저 확인해 주세요', 'bad');
    const p = payload(mode, base), est = estOf(p);
    const what = mode === 'similar' ? '비슷한 아이디어 3개' : mode === 'reframe' ? '다른 관점 아이디어 3개' : `${C.dirOf(o.dir)[1]} 아이디어 ${o.n}개`;
    if (!await confirmBox(`AI로 ${what}를 받을까요?`, `최대 약 ${won(est)} (실제 비용은 보통 더 적어요). 관리자 AI 예산에서 차감되고, 같은 조건은 6시간 동안 저장된 결과를 다시 써요. 이미지·영상은 만들지 않아요.`, '받기')) return;
    const btn = $('#csgo', box), wb = waitBar($('#csstat', box), [['소재 정리', 8], ['아이디어 기획', 88], ['결과 정리', 100]], 35); setTimeout(() => wb.step(1), 600);
    // 결과 자리에 '만드는 중' 카드를 먼저 보여 준다(무엇이 몇 개 오는지 눈에 보이게)
    const n = mode === 'new' ? o.n : 3, ph = document.createElement('section'); ph.className = 'csx-res csx-wait'; ph.setAttribute('aria-hidden', 'true');
    ph.innerHTML = `<div class="csx-res__h"><h2>아이디어 ${n}개 만드는 중</h2></div><div class="csx-cards">${Array.from({ length: n }, (_, i) => `<div class="csx-skel" style="--d:${i * 0.12}s"><i></i><i></i><i></i><span>${i + 1}</span></div>`).join('')}</div>`;
    $('.csx-hero', box)?.after(ph);
    await busy(btn, '기획 중', async () => {
      try {
        const r = await D.runIdeas(p.data), ideas = (r.text?.ideas || []).map((i, k) => ({ ...i, id: `${Date.now().toString(36)}${k}`, state: 'new', src: i.src.map(n => p.src[n]).filter(Boolean).map(s => ({ id: s.id, t: s.t, url: s.url, src: s.src, at: s.pubAt || s.at || null, kind: s.kind })) }));
        const b = { dir: o.dir, mode, opts: { cats: o.cats, n: o.n, aud: o.aud, dedupe: o.dedupe }, ...(base ? { base: { title: base.title } } : {}), ideas, cost: { est, actual: r.cached ? 0 : (r.cost ?? null), cached: !!r.cached } };
        wb.step(2); cur = await D.saveBatch(b); B = await D.ideaBatches(); wb.done(); info = null;
        toast(r.cached ? '같은 조건의 저장된 결과를 다시 보여 줘요(비용 없음)' : `아이디어 ${ideas.length}개 · 비용 ${won(r.cost)}`, 'good'); draw();
      } catch (e) { wb.done(); ph.remove(); toast(e.message || 'AI 아이디어를 받지 못했습니다', 'bad'); }
    });
  }
  const status = t => { const el = $('#csstat', box); if (el) { el.textContent = t; el.hidden = !t; } };
  const batch = () => B.find(b => b.id === cur) || B[0];
  const saveIdea = async (b, k, patch) => { b.ideas[k] = { ...b.ideas[k], ...patch }; await D.setIdeas(b.id, b.ideas); };

  async function make(b, k) {
    const i = b.ideas[k];
    // 기본(원클릭): AI가 형식·스타일·장면 출처까지 정하고 비용 확인 한 번으로 만든다. 수동 모드만 단계 화면으로
    if (set_.mode !== 'manual') {
      // v5.70: 바로 시작하지 않고 제작 스타일·예산 카드에서 고른다(장면별 멀티 AI 포함)
      const [{ createFrom }, { pickPlan }] = await Promise.all([import('./cs-visual.js'), import('./cs-pick.js')]); let id;
      const r = { type: C.TYPE_OF_CAT[i.cat] || 'guide', title: i.title, idea: { ...i, bid: b.id, k } }, p = await pickPlan(r, set_, await D.aiInfo().catch(() => null));
      if (!p) return;
      if (await act(async () => { id = await createFrom(r, set_, p.tier || ''); if (p.capWon) await D.save(id, { studio: { mode: p.mode, capWon: p.capWon, hq: p.hq } }); })) location.hash = p.studio ? `#/cs/studio?id=${id}` : `#/cs/create?id=${id}&go=1`;
      else draw();
      return;
    }
    const ok = await act(async () => {
      const id = await D.create({ title: i.title, topic: i.core, cat: i.cat, style: i.style, outs: i.outs, stage: 'planning', step: 'format', budget: { tier: set_.tier },
        idea: { core: i.core, type: i.type, why: i.why, interest: i.interest, aud: i.aud, hook: i.hook, flow: i.flow, diff: i.diff, styleHow: i.styleHow, len: i.len, level: i.level, basis: i.basis, sources: i.src, checks: i.checks, score: i.score, from: `${b.id}.${i.id}` } });
      await saveIdea(b, k, { state: 'used', projectId: id }); location.hash = `#/cs/create?id=${id}&step=format`;
    });
    if (!ok) draw();
  }
  async function edit(b, k) {
    const i = b.ideas[k], v = await formBox({ title: '아이디어 직접 수정', fields: [{ k: 'title', label: '제목', req: 1, w: 1, max: 60 }, { k: 'core', label: '핵심 아이디어', type: 'area', rows: 2 }, { k: 'hook', label: '오프닝 Hook', type: 'area', rows: 2 }, { k: 'len', label: '길이', max: 20 }], data: i });
    if (!v || v === 'delete') return; await act(() => saveIdea(b, k, { ...v, edited: true }), '수정했습니다'); draw();
  }

  const scoreBar = s => html`<div class="csx-score">${C.SCORES.map(([k, l]) => html`<div><span>${l}</span><i style="--v:${(s?.[k] || 0) * 20}%"></i><b>${s?.[k] || '-'}</b></div>`)}<p class="muted small">AI의 기획 의견(1~5)이며 조회수 예측이 아닙니다.</p></div>`;
  const ideaCard = (b, i, k) => html`<article class="csx-card ${i.state === 'saved' ? 'is-saved' : ''}" data-k="${k}" id="idea-${b.id}-${k}">
    <header><span class="csx-ai">AI</span><span class="csx-type">${C.dirOf(i.type)?.[1] || ''}</span><span class="csx-basis ${i.basis === 'source' ? 'is-src' : ''}">${i.basis === 'source' ? '수집 자료 기반' : '일반 지식 · 사실 확인 필요'}</span>${i.edited ? html`<span class="csx-basis">직접 수정</span>` : ''}${i.state === 'used' ? html`<a class="csx-basis is-src" href="#/cs/create?id=${i.projectId}">제작 중인 프로젝트</a>` : ''}</header>
    <h3>${i.title}</h3><p class="csx-core">${i.core}</p><p class="csx-why">${i.why}</p>
    <p class="csx-meta"><b>${C.styleOf(i.style)?.[1] || ''}</b>${(i.outs || []).map(o => html`<span>${outLabel(o)}</span>`)}<span>${i.len}</span></p>
    <details class="csx-more"><summary>상세 보기</summary>
      <dl class="csx-dl"><div><dt>오프닝 Hook</dt><dd>“${i.hook}”</dd></div><div><dt>예상 시청자</dt><dd>${i.aud}</dd></div><div><dt>관심 가질 이유</dt><dd>${i.interest}</dd></div>
        <div><dt>전개</dt><dd><ol>${(i.flow || []).map(f => html`<li>${f}</li>`)}</ol></dd></div><div><dt>차별화</dt><dd>${i.diff}</dd></div>
        <div><dt>연출 방향</dt><dd>${C.styleOf(i.style)?.[1]} · ${(i.styleHow || []).join(' · ')}</dd></div><div><dt>난이도</dt><dd>${i.level}</dd></div>
        <div><dt>참고 자료</dt><dd>${i.src?.length ? html`<ul class="csx-ref">${i.src.map(s => html`<li><a href="${s.url}" target="_blank" rel="noopener">${s.t}</a> <small>${s.src} · ${when(s.at)}</small></li>`)}</ul>` : html`<span class="muted">수집 자료 없이 일반 지식으로 기획</span>`}</dd></div>
        ${i.checks?.length ? html`<div><dt>사실 확인 필요</dt><dd><ul class="csx-ref">${i.checks.map(c => html`<li>${c}</li>`)}</ul></dd></div>` : ''}</dl>
      ${scoreBar(i.score)}</details>
    <footer>${i.state === 'used' ? '' : html`<button class="btn btn--main" type="button" data-a="make">이 아이디어로 제작</button><button class="btn" type="button" data-a="save">${i.state === 'saved' ? '저장됨' : '저장'}</button>`}
      <span class="csx-sub"><button class="btn btn--text" type="button" data-a="similar" title="유료 AI">유사 아이디어</button><button class="btn btn--text" type="button" data-a="reframe" title="유료 AI">다른 관점</button><button class="btn btn--text" type="button" data-a="edit">직접 수정</button>${i.state !== 'used' ? html`<button class="btn btn--text" type="button" data-a="no">관심 없음</button>` : ''}</span></footer></article>`;

  function srcPanel() {
    const L = S.filter(s => kind === 'all' || s.kind === kind), n = k => S.filter(s => s.kind === k).length;
    return html`<section class="sec csx-srcbox"><div class="sec__h"><h2>수집한 소재 ${S.length}개</h2><div class="seg" role="group" aria-label="소재 종류">${[['all', '전체', S.length], ...Object.entries(C.KINDS).map(([k, l]) => [k, l, n(k)])].map(([k, l, c]) => html`<button type="button" data-kind="${k}" aria-pressed="${kind === k}">${l} ${c}</button>`)}</div></div>
      ${st ? html`<p class="muted small">마지막 수집 ${when(st.at)} · 새 소재 ${st.added || 0}개${Object.keys(st.err || {}).length ? html` · <span title="${Object.entries(st.err).map(([k, v]) => `${C.FEEDS[k] || k}: ${v}`).join('\n')}">못 가져온 출처 ${Object.keys(st.err).length}곳(${Object.keys(st.err).map(k => C.FEEDS[k] || k).join(', ')})</span>` : ''}</p>` : ''}
      ${L.length ? html`<ul class="csx-srcs">${L.slice(0, 60).map(srcRow)}</ul>` : empty('수집한 소재가 없습니다', '매일 오전 8시 20분에 자동으로 모으고, 위의 \'새로 모으기\'로 바로 모을 수 있어요(무료).')}</section>`;
  }

  function draw() {
    const b = batch(), I = b ? (b.ideas || []).map((i, k) => [i, k]).filter(([i]) => i.state !== 'dismissed') : [];
    const saved = B.filter(x => x !== b).flatMap(x => (x.ideas || []).map((i, k) => [x, i, k])).filter(([, i]) => i.state === 'saved');
    set(box, html`<div class="csx-page">${nav('create', html`<a class="btn csx-custom" href="#/cs/create?custom=1">직접 주제 입력 <i aria-hidden="true">→</i></a>`)}
      <section class="csx-hero"><h2>어떤 콘텐츠를 기획할까요?</h2>
        <div class="cs-pick csx-dirs" role="group" aria-label="기획 방향">${C.DIRS.filter(([k]) => k !== 'custom').map(([k, l, d]) => html`<button type="button" data-dir="${k}" aria-pressed="${o.dir === k}"><b>${l}</b><small>${k === 'auto' ? '종합 추천' : d}</small></button>`)}</div>
        ${showOpt ? html`<div class="csx-opt">
          <div class="csx-opt__in"><div><h4>관심 분야</h4><div class="csx-chips">${C.CATS.map(([k, l]) => html`<button type="button" data-cat="${k}" aria-pressed="${o.cats.includes(k)}">${l}</button>`)}</div></div>
            <div class="csx-opt__row"><div><h4>추천 개수</h4><div class="seg">${[5, 6, 7, 8].map(n => html`<button type="button" data-n="${n}" aria-pressed="${o.n === n}">${n}개</button>`)}</div></div>
              <div><h4>대상 시청자</h4><div class="seg">${C.AUD.map(([k, l]) => html`<button type="button" data-aud="${k}" aria-pressed="${o.aud === k}">${l}</button>`)}</div></div>
              <label class="chk"><input type="checkbox" id="csdedupe" ${o.dedupe ? 'checked' : ''}> 기존 콘텐츠·받은 아이디어와 겹치지 않게</label></div></div></div>` : ''}
        <div class="csx-go"><button class="btn btn--main csx-gobtn" type="button" id="csgo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2L12 19.5l-2.2-6.3L3.5 11l6.3-2.2z" fill="currentColor"/><path d="M19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>${B.length ? '새 아이디어 받기' : 'AI 아이디어 받기'}</button><span class="muted small" id="csest">예상 비용 확인 중</span>
          <span class="csx-gap"></span>${showAdv || !S.length ? html`<span class="muted small">${S.length ? `AI가 참고하는 최신 글 ${S.length}개 · ${st?.at ? ago(st.at) : ''} 자동 수집` : '참고할 최신 글이 아직 없어요'}</span>${S.length ? html`<button class="btn btn--text" type="button" id="cssrc">${showSrc ? '글 목록 닫기' : '글 목록 보기'}</button><button class="btn btn--text" type="button" id="csopt">${showOpt ? '조건 닫기' : '조건 바꾸기'}</button>` : ''}<button class="btn" type="button" id="cscol">${S.length ? '지금 다시 모으기' : '지금 모으기'}</button>` : ''}${S.length ? html`<button class="btn btn--text csx-adv" type="button" id="csadv">${showAdv ? '닫기' : '고급 옵션'}</button>` : ''}</div>
        <p class="csx-stat" id="csstat" role="status" hidden></p></section>
      ${showSrc ? srcPanel() : ''}
      ${b ? html`<section class="csx-res"><div class="csx-res__h"><h2>${C.dirOf(b.dir)?.[1] || ''} ${b.mode === 'similar' ? '· 유사 아이디어' : b.mode === 'reframe' ? '· 다른 관점' : ''}</h2><span class="muted small">${when(b.at)} · ${(b.ideas || []).length}개 · ${b.cost?.cached ? '저장된 결과 재사용(비용 없음)' : `비용 ${won(b.cost?.actual)}`}</span>
          ${B.length > 1 ? html`<select id="csbatch" aria-label="이전 결과">${B.map(x => html`<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${when(x.at)} · ${C.dirOf(x.dir)?.[1] || ''} ${(x.ideas || []).length}개</option>`)}</select>` : ''}</div>
        ${I.length ? html`<div class="csx-cards" data-b="${b.id}">${I.map(([i, k]) => ideaCard(b, i, k))}</div>` : empty('남은 아이디어가 없습니다', '새 아이디어를 받아 보세요.')}</section>`
      : html`<section class="csx-empty">${empty('아직 받은 아이디어가 없습니다', '방향을 고르고 \'AI 아이디어 받기\'를 누르면 비용을 확인한 뒤 AI가 기획합니다.')}</section>`}
      ${saved.length ? sec(`저장한 아이디어 ${saved.length}개`, html`<div class="csx-cards csx-cards--saved">${saved.map(([x, i, k]) => html`<div data-b="${x.id}">${ideaCard(x, i, k)}</div>`)}</div>`) : ''}</div>`);
    bind(); est();
    if (focus) { const [bid, k] = focus.split('.'); focus = null; const el = $(`#idea-${bid}-${k}`, box); if (el) { el.classList.add('is-focus'); $('details', el).open = true; requestAnimationFrame(() => el.scrollIntoView({ block: 'center' })); } }
  }
  async function est() {
    const el = $('#csest', box); if (!el) return;
    try { info ||= await D.aiInfo(); } catch { info = { ok: false }; }
    if (!$('#csest', box)) return;
    if (!info.ok) { set(el, html`AI 설정 필요 · <a href="#/settings/ai">AI 서비스 설정</a>`); return; }
    const q = info.quota; el.textContent = `최대 약 ${won(estOf(payload()))}${q ? ` · 오늘 ${q.dayCount || 0}/${q.dayLimit}회` : ''}`;
  }
  function bind() {
    $$('[data-dir]', box).forEach(b => b.onclick = () => { if (b.dataset.dir === 'custom') { location.hash = '#/cs/create?custom=1'; return; } o.dir = b.dataset.dir; $$('[data-dir]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); est(); });
    $$('[data-cat]', box).forEach(b => b.onclick = () => { const k = b.dataset.cat; o.cats = o.cats.includes(k) ? o.cats.filter(x => x !== k) : [...o.cats, k]; b.setAttribute('aria-pressed', o.cats.includes(k)); sum(); est(); });
    $$('[data-n]', box).forEach(b => b.onclick = () => { o.n = +b.dataset.n; $$('[data-n]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); sum(); est(); });
    $$('[data-aud]', box).forEach(b => b.onclick = () => { o.aud = b.dataset.aud; $$('[data-aud]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); sum(); });
    const dd = $('#csdedupe', box); if (dd) dd.onchange = () => { o.dedupe = dd.checked; sum(); est(); };
    $('#csgo', box).onclick = () => generate('new');
    $('#cssrc', box)?.addEventListener('click', () => { showSrc = !showSrc; draw(); });
    $('#csopt', box)?.addEventListener('click', () => { showOpt = !showOpt; draw(); });
    $('#csadv', box)?.addEventListener('click', () => { showAdv = !showAdv; if (!showAdv) showSrc = showOpt = false; draw(); });
    $('#cscol', box)?.addEventListener('click', e => busy(e.currentTarget, '모으는 중', async () => {
      try { const r = await D.collectNow(); [S, st] = await Promise.all([D.sources(), D.collectState()]); toast(`새 글 ${r.added}개${Object.keys(r.err || {}).length ? ` · 못 가져온 출처 ${Object.keys(r.err).length}곳` : ''}`, 'good'); showSrc = true; draw(); }
      catch (x) { toast(x.message, 'bad'); }
    }));
    $$('[data-kind]', box).forEach(b => b.onclick = () => { kind = b.dataset.kind; draw(); });
    const bs = $('#csbatch', box); if (bs) bs.onchange = () => { cur = bs.value; draw(); };
    $$('.csx-card footer', box).forEach(f => f.onclick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      const bid = f.closest('[data-b]').dataset.b, b = B.find(x => x.id === bid), k = +f.closest('[data-k]').dataset.k, i = b.ideas[k];
      if (a === 'make') return make(b, k);
      if (a === 'save') { await act(() => saveIdea(b, k, { state: i.state === 'saved' ? 'new' : 'saved' }), i.state === 'saved' ? '' : '저장했습니다'); return draw(); }
      if (a === 'no') { await act(() => saveIdea(b, k, { state: 'dismissed' })); return draw(); }
      if (a === 'edit') return edit(b, k);
      if (a === 'similar' || a === 'reframe') { o.dir = i.type in Object.fromEntries(C.DIRS) ? i.type : o.dir; return generate(a, i); }
    });
  }
  const sum = () => { const s = $('.csx-opt summary span', box); if (s) s.textContent = [o.cats.length ? `관심 분야 ${o.cats.length}개` : '관심 분야 전체', `${o.n}개`, C.AUD.find(a => a[0] === o.aud)[1], o.dedupe ? '중복 제외' : '중복 포함'].join(' · '); };
  bindChecks(box, () => S, () => draw());
  draw();
  // CREATE의 'AI 아이디어 받기'로 들어오면 바로 비용 확인 창을 연다(한 번만, 확인 없이 실행하지 않는다)
  if (ctx.q.get('auto')) { history.replaceState(null, '', location.href.replace(/[?&]auto=1/, '')); generate('new'); }
}
