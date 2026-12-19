// CONTENT STUDIO 2.0(v5.70): 장면별 멀티 AI 제작(#/cs/studio?id=) + AI 설정(#/cs/ai). 서버: functions/lib/cs2/*, 계획·현황: docs/CONTENT_STUDIO_2.md
// 화면 원칙: 영상 미리보기를 가장 크게, 한 화면 한 과업, 기본은 간단하게(고급 연출은 '연출 자세히'), 기술 용어 최소화.
// 유료 호출은 언제나 '예상 최대 비용'을 보여 주고 확인을 받은 뒤에만. 검증 자료가 없는 모델은 '미검증'으로 보인다(임의 점수 없음).
import { $, $$, html, raw, set, num, toast } from '../../js/core/util.js';
import { confirmBox, busy, modal } from './ui.js';
import * as api from './api.js';
import * as D from './cs-data.js';
import { call, isDemo, demoBoard } from './cs2-api.js';

const W = n => n == null ? '-' : `${num(Math.round(n))}원`;
const err = e => toast(api.errText ? api.errText(e) : e.message, 'bad');
const KIND = { video: '영상', image: '이미지', voice: '음성', text: '글·기획', sfx: '효과음', music: '음악', stt: '받아쓰기' };
const GEN = { ai_video: 'AI 영상', real: '실촬영', image: '이미지', motion: '그래픽' };
const STEPS = ['콘텐츠 선택', '제작 스타일·예산', '스토리보드·음성', '장면 생성·비교', '최종 검수·저장'];
const tag = (t, tone = '') => html`<span class="s2-tag ${tone ? `s2-tag--${tone}` : ''}">${t}</span>`;
const priceText = m => !m.price ? '단가 미확인' : m.price.unit === 'sec' ? Object.entries(m.price.usd).map(([r, u]) => `${r} $${u}/초`).join(' · ') : m.price.unit === 'kchar' ? `$${m.price.usd.any}/1천 자` : m.price.unit === 'min' ? `$${m.price.usd.any}/분` : m.price.unit === 'mtok' ? `$${m.price.usd.in}/$${m.price.usd.out} 100만 토큰` : `$${m.price.usd.any}/장`;
const page = (box, h) => { box.classList.add('fit', 's2'); set(box, h); };

/* ======================= AI 설정 ======================= */
const TABS = [['providers', '공급자 연결'], ['models', '모델 관리'], ['auto', 'AI 자동 조합'], ['voice', '음성 설정'], ['budget', '예산 관리'], ['radar', '최신 모델·테스트']];
export async function aiSettings(box, ctx, { nav }) {
  const t = TABS.some(x => x[0] === ctx.q.get('t')) ? ctx.q.get('t') : 'providers';
  let S; try { S = await call('state'); } catch (e) { return page(box, html`${nav('ai')}<div class="nodata"><b>AI 설정을 불러오지 못했습니다</b><p>${e.message}</p></div>`); }
  const body = { providers, models, auto, voice, budget, radar }[t](S);
  page(box, html`${nav('ai')}<div class="s2-head"><h1>AI 설정</h1><nav class="csp-tabs s2-tabs" role="tablist">${TABS.map(([k, l]) => html`<a role="tab" href="#/cs/ai?t=${k}" aria-selected="${k === t}">${l}</a>`)}</nav></div><div class="fit__main s2-scroll s3-snap">${body.html}</div>`);
  import('./cs3.js').then(m => m.snapPages($('.s3-snap', box)));
  body.bind?.(box, S);
}
const reload = () => dispatchEvent(new HashChangeEvent('hashchange'));
const run = async (b, label, fn, ok) => busy(b, label, async () => { try { await fn(); if (ok) toast(ok, 'good'); reload(); } catch (e) { err(e); } });

function providers(S) {
  return { html: html`<p class="s2-note">API 키는 서버 비밀 저장소에만 보관합니다. 이 화면은 등록 여부만 보여 줍니다. 키 등록·삭제는 대표 계정만 할 수 있어요.</p>
    <table class="tbl s2-tbl"><thead><tr><th>공급자</th><th>연결</th><th>공식 문서 확인</th><th></th></tr></thead><tbody>${S.providers.map(p => html`<tr>
      <td><b>${p.name}</b>${p.existing ? html` <small class="muted">기존 연결</small>` : ''}</td>
      <td>${!p.secret ? tag(p.id === 'mock' ? '시험용' : '키 불필요(서버 계정)', 'mid') : p.has ? tag('키 등록됨', 'ok') : tag('미등록', 'off')}</td>
      <td>${p.doc ? html`<a href="${p.doc}" target="_blank" rel="noopener">${p.checked} 확인</a>` : '-'}</td>
      <td class="s2-act">${p.secret ? html`${p.signup ? html`<a class="btn btn--text" href="${p.signup}" target="_blank" rel="noopener">키 발급</a>` : ''}<button class="btn" type="button" data-key="${p.id}" data-form="${p.keyForm}" ${S.owner ? '' : 'disabled'}>${p.has ? '키 바꾸기' : '키 등록'}</button>${p.has ? html`<button class="btn btn--text" type="button" data-rm="${p.id}" ${S.owner ? '' : 'disabled'}>삭제</button>` : ''}` : ''}</td></tr>`)}</tbody></table>
    <p class="s2-note">새 공급자는 키를 등록해도 모델이 바로 켜지지 않아요. '모델 관리'에서 대표가 직접 켜야 쓰입니다.</p>`,
  bind(box) {
    $$('[data-key]', box).forEach(b => b.onclick = () => {
      const d = modal(html`<div class="modal__in"><h2>${S.providers.find(p => p.id === b.dataset.key).name} 키 등록</h2><p>${b.dataset.form === 'id:secret' ? 'Higgsfield는 "키 ID:비밀" 모양으로 넣어 주세요.' : '발급받은 API 키를 붙여 넣어 주세요.'} 서버 비밀 저장소로 바로 보내고 화면·데이터베이스에는 남기지 않아요.</p><input class="inp" id="s2k" type="password" autocomplete="off" aria-label="API 키"><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" id="s2ks">등록</button></div></div>`);
      $('#s2ks', d).onclick = () => run($('#s2ks', d), '등록 중', async () => { await call('key', { provider: b.dataset.key, key: $('#s2k', d).value }); d.close(); }, '키를 등록했습니다');
    });
    $$('[data-rm]', box).forEach(b => b.onclick = async () => { if (await confirmBox('키 삭제', '이 공급자의 키를 지웁니다. 이 공급자 모델은 쓸 수 없게 됩니다.', '삭제', true)) run(b, '삭제 중', () => call('removeKey', { provider: b.dataset.rm }), '삭제했습니다'); });
  } };
}
function models(S) {
  const kinds = [...new Set(S.models.map(m => m.kind))];
  const sup = m => [m.res?.length ? m.res.join('·') : '', m.secs ? `${m.secs.min}~${m.secs.max}초` : '', m.refs?.images ? `참고 ${m.refs.images}장` : '', m.frames?.start ? '시작 프레임' : '', m.frames?.end ? '끝 프레임' : '', m.frames?.last ? '마지막 프레임 받기' : '', m.audio ? '소리' : ''].filter(Boolean).join(' · ') || '-';
  const ev = m => { const a = m.stats?.all; return a?.n ? `평가 ${a.n} · 채택 ${Math.round(a.adopt / a.n * 100)}%` : a?.ok || a?.fail ? `생성 ${a.ok}/${a.ok + a.fail}` : ''; };
  return { html: html`<div id="s3off"></div><p class="s2-note">공식 문서로 확인한 모델만 올렸어요. 모든 모델은 꺼진 채로 시작하고, 활성·테스트로 켜기는 대표만 할 수 있어요. 실제 호출 기록이 없으면 '미검증'이에요.</p>
    ${kinds.map(k => html`<section class="s2-sec"><h2>${KIND[k] || k}</h2><table class="tbl s2-tbl s2-models"><thead><tr><th>모델</th><th>지원</th><th>단가</th><th>상업 이용</th><th>상태</th><th>쓸 수 있나</th></tr></thead><tbody>
      ${S.models.filter(m => m.kind === k).map(m => html`<tr><td><b>${m.label}</b><small class="muted s2-api">${S.providers.find(p => p.id === m.provider)?.name || m.provider} · ${m.api || 'API ID 미확인'}</small>${m.note ? html`<small class="muted">${m.note}</small>` : ''}</td>
        <td class="s2-sup">${sup(m)}</td><td>${m.priceSrc && /^https/.test(m.priceSrc) ? html`<a href="${m.priceSrc}" target="_blank" rel="noopener">${priceText(m)}</a>` : priceText(m)}</td>
        <td>${m.mock ? '-' : html`<select class="inp s2-sel" data-com="${m.key}" aria-label="상업 이용">${Object.entries(S.commercial).map(([v, l]) => html`<option value="${v}" ${m.commercial === v ? 'selected' : ''}>${l}</option>`)}</select>`}</td>
        <td>${m.mock || m.candidate ? tag(m.mock ? '시험' : '후보', 'mid') : html`<select class="inp s2-sel" data-st="${m.key}" aria-label="상태">${Object.entries(S.states).map(([v, l]) => html`<option value="${v}" ${m.state === v ? 'selected' : ''} ${['active', 'test'].includes(v) && !S.owner ? 'disabled' : ''}>${l}</option>`)}</select>`}</td>
        <td>${m.usable ? tag(m.verified ? '사용 가능 · 검증됨' : '사용 가능 · 미검증', m.verified ? 'ok' : 'warn') : html`<span class="s2-why">${m.why}</span>`}${ev(m) ? html`<small class="muted">${ev(m)}</small>` : ''}</td></tr>`)}</tbody></table></section>`)}`,
  bind(box) {
    $$('[data-st]', box).forEach(s => s.onchange = () => run(s, '', async () => (await import('./cs3.js')).setState(s.dataset.st, s.value), '상태를 바꿨습니다'));
    import('./cs3.js').then(m => m.offersBox($('#s3off', box))); // v5.140 공급자별 비용 비교
    $$('[data-com]', box).forEach(s => s.onchange = () => run(s, '', () => call('model', { key: s.dataset.com, commercial: s.value }), '기록했습니다'));
  } };
}
function auto(S) {
  const st = S.settings, pool = { standard: '기존 콘텐츠 예산', premium: '프리미엄 영상 예산' };
  const opts = k => S.models.filter(m => m.kind === k && m.usable);
  return { html: html`<p class="s2-note">새 콘텐츠의 기본 제작 모드예요. 장면마다 AI가 지원 조건과 실제 평가 기록을 보고 고르고, 기록이 없으면 '미검증'으로 알려 줘요. 품질 모드에서는 낮은 화질로 몰래 바꾸지 않아요.</p>
    <div class="s2-modes" role="radiogroup" aria-label="기본 제작 모드">${Object.entries(S.modes).map(([k, m]) => html`<button type="button" role="radio" aria-checked="${st.mode === k}" data-mode="${k}"><b>${m.label}</b><small>${m.hint}</small>${m.pool ? html`<i>${pool[m.pool]}</i>` : html`<i>종류별 자동</i>`}</button>`)}</div>
    <section class="s2-sec"><h2>직접 지정(직접 지정 모드에서 쓰는 모델)</h2><div class="s2-fixed">${['video', 'image', 'voice'].map(k => html`<label><span>${KIND[k]}</span><select class="inp" data-fix="${k}"><option value="">고르지 않음</option>${opts(k).map(m => html`<option value="${m.key}" ${st.fixed?.[k] === m.key ? 'selected' : ''}>${m.label}${m.verified ? '' : ' (미검증)'}</option>`)}</select></label>`)}</div></section>`,
  bind(box) {
    $$('[data-mode]', box).forEach(b => b.onclick = () => run(b, '', () => call('settings', { mode: b.dataset.mode }), '기본 모드를 바꿨습니다'));
    $$('[data-fix]', box).forEach(s => s.onchange = () => run(s, '', () => call('settings', { fixed: { ...st.fixed, [s.dataset.fix]: s.value } }), '저장했습니다'));
  } };
}
function voice(S) {
  const st = S.settings, vm = S.models.filter(m => m.kind === 'voice'), KINDS = { guide: '가이드·설명', news: '뉴스', battle: '배틀·애니메이션', brand: '브랜드 필름', listing: '매물 소개' };
  return { html: html`<div class="s2-cols"><section class="s2-sec"><h2>테슬라 용어 발음 사전</h2><p class="s2-note">음성으로 읽을 때만 바꿔요. 화면 자막은 원래 글자 그대로예요.</p>
      <ul class="s2-dict" id="s2dict">${st.dict.map(([a, b]) => html`<li><input class="inp" value="${a}" aria-label="원래 글자"><span>→</span><input class="inp" value="${b}" aria-label="읽는 소리"><button class="btn btn--text" type="button" data-del>삭제</button></li>`)}</ul>
      <div class="s2-row"><button class="btn" type="button" id="s2add">+ 단어 추가</button><button class="btn btn--main" type="button" id="s2dsave">사전 저장</button></div></section>
    <section class="s2-sec"><h2>콘텐츠별 성우</h2><p class="s2-note">고품질 모드에서는 Google 기본 음성으로 대신하지 않아요. 목소리 복제는 만들지 않아요(동의 없는 복제 금지).</p>
      ${Object.entries(KINDS).map(([k, l]) => { const p = st.presets?.[k] || {}; return html`<div class="s2-preset" data-kind="${k}"><b>${l}</b><select class="inp" data-pm aria-label="음성 모델"><option value="">자동</option>${vm.map(m => html`<option value="${m.key}" ${p.model === m.key ? 'selected' : ''} ${m.usable ? '' : 'disabled'}>${m.label}${m.usable ? '' : ` · ${m.why}`}</option>`)}</select><input class="inp" data-pv value="${p.voice || ''}" placeholder="목소리 ID" aria-label="목소리 ID"><label class="s2-speed">속도 <input type="range" min="0.8" max="1.2" step="0.05" value="${p.speed || 1}" data-ps aria-label="말 빠르기"><output>${(p.speed || 1).toFixed(2)}</output></label></div>`; })}
      <div class="s2-row"><button class="btn btn--main" type="button" id="s2psave">성우 저장</button></div></section></div>`,
  bind(box) {
    $('#s2add', box).onclick = () => { const li = document.createElement('li'); li.innerHTML = '<input class="inp" aria-label="원래 글자"><span>→</span><input class="inp" aria-label="읽는 소리"><button class="btn btn--text" type="button" data-del>삭제</button>'; $('#s2dict', box).append(li); li.querySelector('input').focus(); };
    $('#s2dict', box).onclick = e => e.target.closest('[data-del]')?.closest('li').remove();
    $('#s2dsave', box).onclick = e => run(e.currentTarget, '저장 중', () => call('settings', { dict: $$('#s2dict li', box).map(li => $$('input', li).map(i => i.value.trim())).filter(([a, b]) => a && b) }), '발음 사전을 저장했습니다');
    $$('[data-ps]', box).forEach(r => r.oninput = () => { r.nextElementSibling.textContent = (+r.value).toFixed(2); });
    $('#s2psave', box).onclick = e => run(e.currentTarget, '저장 중', () => call('settings', { presets: Object.fromEntries($$('.s2-preset', box).map(d => [d.dataset.kind, { model: $('[data-pm]', d).value, voice: $('[data-pv]', d).value.trim(), speed: +$('[data-ps]', d).value }])) }), '성우를 저장했습니다');
  } };
}
function budget(S) {
  const p = S.settings.premium, dis = S.owner ? '' : 'disabled';
  return { html: html`<div class="s2-cols"><section class="s2-sec"><h2>기존 콘텐츠 예산</h2><p class="s2-note">이미지·음성·기본 영상은 지금처럼 하루 3,000원·한 달 30,000원(CONTENT STUDIO 설정 값) 안에서만 만들어요. 여기서는 바꾸지 않아요.</p><a class="btn" href="#/cs/settings">CONTENT STUDIO 설정 보기</a></section>
    <section class="s2-sec"><h2>프리미엄 영상 예산</h2><p class="s2-note">시네마틱·시그니처·직접 지정 모드의 AI 영상은 이 예산으로만 만들어요. 기본은 꺼짐이고, 한도를 넘으면 서버가 막아요. 대표만 바꿀 수 있어요.</p>
      <label class="s2-switch"><input type="checkbox" id="s2pon" ${p.on ? 'checked' : ''} ${dis}><span>프리미엄 영상 예산 사용</span></label>
      <div class="s2-caps">${[['monthWon', '한 달 한도'], ['projectWon', '콘텐츠 1개 한도'], ['sceneWon', '장면 1개 한도']].map(([k, l]) => html`<label><span>${l}</span><input class="inp" type="number" min="0" step="1000" data-cap="${k}" value="${p[k] || 0}" ${dis}><i>원</i></label>`)}</div>
      <p class="s2-meta">이번 달 프리미엄 사용 ${W(S.premiumMonth)}${p.monthWon ? ` / ${W(p.monthWon)}` : ''}</p>
      <button class="btn btn--main" type="button" id="s2bsave" ${dis}>예산 저장</button></section></div>`,
  bind(box) {
    $('#s2bsave', box).onclick = async e => {
      const btn = e.currentTarget;
      const next = { ...p, on: $('#s2pon', box).checked, ...Object.fromEntries($$('[data-cap]', box).map(i => [i.dataset.cap, Math.max(0, Math.round(+i.value || 0))])) };
      if (next.on && !(await confirmBox('프리미엄 예산 저장', `한 달 ${W(next.monthWon)}, 콘텐츠 1개 ${W(next.projectWon)}, 장면 1개 ${W(next.sceneWon)}까지 쓸 수 있게 됩니다. 실제 생성은 장면마다 비용을 확인한 뒤에만 해요.`, '저장'))) return;
      run(btn, '저장 중', () => call('settings', { premium: next }), '예산을 저장했습니다');
    };
  } };
}
function radar(S) {
  return { html: html`<div class="s2-cols"><section class="s2-sec"><h2>새 모델·가격·종료 알림</h2><p class="s2-note">공식 모델 목록을 주는 공급자만 자동으로 확인해요(지금은 ElevenLabs). 새 모델은 알림만 하고 자동으로 켜거나 유료 테스트를 하지 않아요.</p>
      ${S.radar.length ? html`<ul class="s2-list">${S.radar.map(r => html`<li>${tag(r.kind === 'new' ? '새 모델' : r.kind === 'gone' ? '목록에서 사라짐' : '확인 실패', r.kind === 'new' ? 'ok' : 'warn')}<b>${r.name}</b><small class="muted">${r.provider} · ${r.api || ''}</small></li>`)}</ul>` : html`<p class="muted">알림이 없어요.</p>`}
      <div class="s2-row"><button class="btn" type="button" id="s2radar">지금 확인</button><small class="muted">${S.settings.radarAt ? `마지막 확인 ${new Date(S.settings.radarAt).toLocaleString('ko-KR')}` : '아직 확인 전'}</small></div></section>
    <section class="s2-sec"><h2>시험 모드</h2><p class="s2-note">시험 모델(Mock)로 비교·평가 흐름을 미리 써 볼 수 있어요. 외부 호출·비용 없이 가짜 결과만 나오고, 평가 기록에는 남지 않아요.</p>
      <label class="s2-switch"><input type="checkbox" id="s2mock" ${S.settings.mock ? 'checked' : ''}><span>시험 모델 보이기</span></label></section></div><div id="s3radar"></div>`,
  bind(box) {
    $('#s2radar', box).onclick = e => run(e.currentTarget, '확인 중', () => call('radar'), '확인했습니다');
    $('#s2mock', box).onchange = e => run(e.currentTarget, '', () => call('settings', { mock: e.currentTarget.checked }), '저장했습니다');
    import('./cs3.js').then(m => m.radarBox($('#s3radar', box), S)); // v5.140 레지스트리 변경·수동 등록·테스트 A~E
  } };
}

/* ======================= 장면 스튜디오(AI CREATE 2~5단계) ======================= */
export async function studio(box, ctx, { nav }) {
  const id = ctx.q.get('id'), P = id ? await D.get(id).catch(() => null) : null;
  if (!P) return page(box, html`${nav('studio')}<div class="nodata"><b>먼저 만들 콘텐츠를 골라 주세요</b><p>AI CREATE에서 주제를 정하면 여기서 장면별로 만들 수 있어요.</p><a class="btn btn--main" href="#/cs/create">AI CREATE</a></div>`);
  let S; try { S = await call('state'); } catch (e) { return page(box, html`${nav('studio')}<div class="nodata"><b>불러오지 못했습니다</b><p>${e.message}</p></div>`); }
  const B = () => (isDemo ? demoBoard(id) : null) || P.studio || null;
  const st = { step: +ctx.q.get('step') || (B()?.scenes ? 3 : 2), sel: ctx.q.get('s') || '', arena: null };
  const listing = !!P.vid || ['listing_new', 'price_drop', 'long_stock', 'review'].includes(P.type);
  const draw = () => {
    const b = B(), sc = b?.scenes || [], cur = sc.find(s => s.id === st.sel) || sc[0] || null; if (cur) st.sel = cur.id;
    const maxStep = b?.scenes ? 5 : 2;
    page(box, html`${nav('studio')}
      <ol class="s2-steps" aria-label="제작 단계">${STEPS.map((l, i) => html`<li class="${i + 1 < st.step ? 'is-done' : i + 1 === st.step ? 'is-on' : ''}"><button type="button" data-step="${i + 1}" ${i + 1 > maxStep ? 'disabled' : ''}><span>${i + 1 < st.step ? '✓' : i + 1}</span><b>${l}</b></button></li>`)}</ol>
      <div class="fit__main s2-work">
        <section class="s2-stage" aria-label="미리보기">${st.step === 4 && st.arena?.jobs ? arenaStage(st.arena, b) : preview(b, cur)}${sc.length ? strip(sc, cur) : ''}</section>
        <aside class="s2-panel">${st.step <= 2 ? stepStyle(P, b, S, listing) : st.step === 3 ? stepBoard(b, cur, S) : st.step === 4 ? stepMake(b, cur, S, st) : html`<div id="s2qc"><p class="muted">검수 결과를 불러오는 중…</p></div><div id="s3gate"></div>`}</aside>
      </div>`);
    bind();
    if (st.step === 5) loadQc().then(() => import('./cs3.js')).then(m => m.gateBox($('#s3gate', box), id)); // v5.140 QUALITY GATE(기술 항목을 네 묶음으로)·채널별 내보내기
  };
  const preview = (b, cur) => {
    const ratio = (b?.ratio || '9:16').replace(':', '/');
    if (!cur) return html`<div class="s2-pv" style="aspect-ratio:${ratio}"><div class="s2-pv__empty"><b>${P.plan?.title || P.title || '새 콘텐츠'}</b><small>스토리보드를 만들면 장면이 여기에 보여요</small></div></div>`;
    const take = cur.take, mock = take && /mock/.test(cur.model);
    return html`<div class="s2-pv ${mock ? 's2-pv--mock' : ''}" style="aspect-ratio:${ratio}">${take && !mock ? html`<video class="s2-vid" data-file="${take}" controls playsinline></video>` : html`<div class="s2-pv__empty">${take ? html`<span class="s2-pv__mock">시험 결과(가짜)</span>` : ''}<b>${cur.title}</b><small>${GEN[cur.gen]} · ${cur.secs}초${cur.say ? ` · “${cur.say}”` : ''}</small></div>`}</div>`;
  };
  const strip = (sc, cur) => html`<ol class="s2-strip">${sc.map((s, i) => html`<li><button type="button" data-sel="${s.id}" aria-current="${s.id === cur?.id}" class="${s.take ? 'is-take' : ''}" title="${s.title}" aria-label="${i + 1}. ${s.title}"><i>${i + 1} · ${s.secs}초${s.take ? ' ✓' : ''}</i><b>${s.title || '-'}</b><small>${GEN[s.gen]}${s.lock ? ' · 잠금' : ''}</small></button></li>`)}<li class="s2-strip__sum"><small>합계</small><b>${sc.reduce((a, s) => a + (+s.secs || 0), 0)}초</b></li></ol>`;
  const bind = () => {
    $$('[data-step]', box).forEach(b => b.onclick = () => { st.step = +b.dataset.step; if (st.step === 1) { location.hash = '#/cs/create'; return; } draw(); });
    $$('[data-sel]', box).forEach(b => b.onclick = () => { st.sel = b.dataset.sel; st.arena = null; st.pre = ''; draw(); });
    $$('video[data-file]', box).forEach(async v => { try { v.src = await D.fileUrl(v.dataset.file); } catch { /* 결과 파일 없음 */ } });
    const h = { 2: bindStyle, 3: bindBoard, 4: bindMake }[st.step]; h?.();
  };
  // ── 2. 제작 스타일·예산 ──
  const stepStyle = (P, b, S, listing) => html`<h2>제작 스타일</h2>
    ${listing ? html`<p class="s2-warn">실제 매물 콘텐츠예요. AI 영상·이미지는 만들지 않고 실촬영·그래픽 장면만 써요.</p>` : ''}
    <div class="s2-modes s2-modes--panel" role="radiogroup" aria-label="제작 모드">${Object.entries(S.modes).filter(([k]) => k !== 'CUSTOM').map(([k, m]) => html`<button type="button" role="radio" aria-checked="${(b?.mode || S.settings.mode) === k}" data-m="${k}"><b>${m.label}</b><small>${m.hint}</small></button>`)}</div>
    <div class="s2-opts"><label><span>길이</span><select class="inp" id="s2secs">${[15, 30, 45, 60, 90].map(s => html`<option value="${s}" ${s === 30 ? 'selected' : ''}>${s}초</option>`)}</select></label><label><span>화면</span><select class="inp" id="s2ratio"><option value="9:16">세로 9:16</option><option value="16:9">가로 16:9</option><option value="1:1">정사각 1:1</option></select></label></div>
    ${b?.capWon ? html`<p class="s2-meta"><b>이 영상 상한 ${W(b.capWon)}</b> · 고품질 전용 예산으로 만들어요.</p>` : ''}
    <p class="s2-meta">${S.settings.premium.on ? `프리미엄 예산 한 달 ${W(S.settings.premium.monthWon)} 중 ${W(S.premiumMonth)} 사용` : '시네마틱·시그니처의 AI 영상은 프리미엄 예산(지금 꺼짐)이 켜져야 만들 수 있어요.'}</p>
    <button class="btn btn--main s2-go" type="button" id="s2dir">${b?.scenes ? '스토리보드 다시 만들기' : '스토리보드 만들기'}</button><small class="muted s2-sub"><span class="sl">글 기획 AI 1번(관리자 AI 예산)이에요.</span><span class="sl">영상은 아직 만들지 않아요.</span></small>`;
  const bindStyle = () => {
    let mode = B()?.mode || S.settings.mode;
    $$('[data-m]', box).forEach(b => b.onclick = () => { mode = b.dataset.m; $$('[data-m]', box).forEach(x => x.setAttribute('aria-checked', x === b)); });
    $('#s2dir', box).onclick = async e => {
      const btn = e.currentTarget;
      if (!(await confirmBox('스토리보드 만들기', `AI 감독이 장면별 연출과 장면마다 쓸 AI를 정리해요. 글 기획 AI를 1번 부르고(관리자 AI 예산), 영상은 만들지 않아요.`, '만들기'))) return;
      busy(btn, 'AI 감독이 장면을 짜는 중', async () => { try { await call('direct', { pid: id, brief: { topic: P.plan?.title || P.title || '', kind: P.type === 'battle' ? 'battle' : 'guide', mode, seriesNote: P.studio?.seriesNote || '', preset: P.studio?.preset || '', tierP: P.studio?.tier || ({ pro1: 'PRO', pro2: 'PRO' })[P.studio?.hq] || (/^(mas|ult)/.test(P.studio?.hq || '') ? 'ULTRA' : P.studio?.capWon ? 'PRO' : 'LITE'), secs: +$('#s2secs', box).value, ratio: $('#s2ratio', box).value } }); Object.assign(P, await D.get(id).catch(() => P)); st.step = 3; st.sel = ''; draw(); } catch (x) { err(x); } });
    };
  };
  // ── 3. 스토리보드·음성 ──
  const FIELDS = [['emotion', '감정'], ['cam', '샷'], ['move', '카메라 움직임'], ['lens', '렌즈'], ['light', '조명'], ['color', '색감'], ['composition', '구도'], ['motion', '물체 움직임'], ['physics', '물리 반응'], ['transition', '전환'], ['sound', '소리'], ['prompt', '생성 묘사(영문)']];
  const stepBoard = (b, cur, S) => !cur ? html`<p class="muted">장면이 없어요.</p>` : html`<div class="s2-concept"><small>콘셉트</small><b>${b.concept}</b><small>Hook</small><p>${b.hook}</p></div>
    <div class="s2-scene"><div class="s2-scene__h"><h2>${cur.title}</h2><button class="btn btn--text" type="button" id="s2lock">${cur.lock ? '잠금 풀기' : '이 장면 잠그기'}</button></div>
      <div class="s2-ai">${cur.gen === 'ai_video' || cur.gen === 'image' ? html`<span>추천 AI</span><b>${S.models.find(m => m.key === cur.model)?.label || '쓸 수 있는 모델 없음'}</b>${cur.unverified && cur.model ? tag('미검증', 'warn') : ''}<small>${cur.why}</small>` : html`<span>제작 방식</span><b>${GEN[cur.gen]}</b><small>${cur.why || ''}</small>`}</div>
      <label class="s2-f"><span>대사</span><textarea class="inp" id="s2say" rows="2" ${cur.lock ? 'disabled' : ''}>${cur.say || ''}</textarea></label>
      <div class="s2-opts"><label><span>길이(초)</span><input class="inp" type="number" min="1" max="30" id="s2s" value="${cur.secs}" ${cur.lock ? 'disabled' : ''}></label><label><span>제작 방식</span><select class="inp" id="s2gen" ${cur.lock ? 'disabled' : ''}>${Object.entries(GEN).filter(([k]) => !listing || k !== 'ai_video').map(([k, l]) => html`<option value="${k}" ${cur.gen === k ? 'selected' : ''}>${l}</option>`)}</select></label></div>
      <details class="s2-more"><summary>연출 자세히</summary>${FIELDS.map(([k, l]) => html`<label class="s2-f"><span>${l}</span><input class="inp" data-f="${k}" value="${cur[k] || ''}" ${cur.lock ? 'disabled' : ''}></label>`)}</details>
      <div class="s2-row"><button class="btn btn--main" type="button" id="s2save" ${cur.lock ? 'disabled' : ''}>장면 저장</button><button class="btn" type="button" id="s2next">장면 만들기로</button></div></div><div id="s3dir"></div>`;
  const bindBoard = () => {
    const cur = B()?.scenes.find(s => s.id === st.sel); if (!cur) return;
    $('#s2lock', box).onclick = e => busy(e.currentTarget, '', async () => { try { await call('edit', { pid: id, id: cur.id, op: 'lock' }); await refresh(); } catch (x) { err(x); } });
    $('#s2save', box).onclick = e => busy(e.currentTarget, '저장 중', async () => { try { await call('edit', { pid: id, id: cur.id, patch: { say: $('#s2say', box).value, secs: +$('#s2s', box).value, gen: $('#s2gen', box).value, ...Object.fromEntries($$('[data-f]', box).map(i => [i.dataset.f, i.value])) } }); if (!isDemo) await call('route', { pid: id }); await refresh(); toast('저장했습니다', 'good'); } catch (x) { err(x); } });
    $('#s2next', box).onclick = () => { st.step = 4; draw(); };
    import('./cs3.js').then(m => m.boardBox($('#s3dir', box), id, cur.id)); // v5.140 등급 과정·감독 점검·음성 길이
  };
  const refresh = async () => { if (!isDemo) Object.assign(P, await D.get(id)); draw(); };
  // ── 4. 장면 생성·비교(MODEL ARENA) ──
  const stepMake = (b, cur, S, st) => {
    if (!cur) return html`<p class="muted">장면이 없어요.</p>`;
    if (!['ai_video'].includes(cur.gen)) return html`<h2>${cur.title}</h2><p class="s2-note">${GEN[cur.gen]} 장면이에요. AI 영상을 만들지 않아요. ${cur.gen === 'real' ? '촬영한 영상을 영상 편집에서 넣어 주세요.' : '기존 제작 엔진이 그래픽으로 만들어요.'}</p>`;
    if (st.arena) return arenaView(st.arena, cur);
    const vids = S.models.filter(m => m.kind === 'video'), rec = vids.filter(m => m.usable).sort((x, y) => (y.key === cur.model) - (x.key === cur.model)), pre = st.pre || cur.model;
    return html`<h2>${cur.title}</h2><p class="s2-note">같은 장면을 여러 AI로 같은 조건에서 만들어 비교해요. 만들기 전에 합계 비용을 먼저 보여 드려요.</p>
      <ul class="s2-pick">${rec.map(m => html`<li><label><input type="checkbox" value="${m.key}" ${m.key === pre ? 'checked' : ''}><b>${m.label}</b>${m.key === cur.model ? tag('추천') : ''}${m.verified || m.stats?.all?.n ? '' : tag('미검증', 'warn')}<small>${(m.res || []).join('·')} · ${priceText(m)}</small></label></li>`)}</ul>
      ${vids.some(m => !m.usable) ? html`<details class="s2-more"><summary>지금 쓸 수 없는 모델 ${vids.filter(m => !m.usable).length}개</summary><ul class="s2-list">${vids.filter(m => !m.usable).map(m => html`<li><b>${m.label}</b><small class="muted">${m.why}</small></li>`)}</ul></details>` : ''}
      <div class="s2-opts"><label><span>해상도</span><select class="inp" id="s2res">${['720p', '1080p', '4k'].map(r => html`<option value="${r}" ${r === '1080p' ? 'selected' : ''}>${r}</option>`)}</select></label></div>
      <button class="btn btn--main s2-go" type="button" id="s2quote" ${cur.lock ? 'disabled' : ''}>비교 견적 보기</button>${cur.lock ? html`<small class="muted s2-sub">잠긴 장면이에요.</small>` : ''}`;
  };
  // 비교 결과는 왼쪽 큰 칸에 나란히(같이 재생), 오른쪽은 모델별 평가·결정
  const mlabel = k => S.models.find(x => x.key === k)?.label || k;
  const arenaStage = (A, b) => html`<div class="s2-big"><div class="s2-big__bar"><b>같은 장면 · ${A.jobs.length}개 AI 비교</b><button class="btn" type="button" id="s2sync">나란히 같이 재생</button></div>
    <ul class="s2-big__grid" style="--n:${A.jobs.length};--r:${(b?.ratio || '9:16').replace(':', '/')}">${A.jobs.map(j => html`<li><div class="s2-take ${j.mock ? 's2-take--mock' : ''}">${j.state === 'done' ? (j.file ? html`<video data-file="${j.file}" muted playsinline loop></video>` : html`<span>${j.mock ? '시험 결과(가짜)' : '완료'}</span>`) : html`<span class="s2-run">${j.state === 'failed' ? `실패: ${j.err}` : '만드는 중…'}</span>`}</div>
      <p><b>${mlabel(j.model)}</b><small>${j.ms ? `${Math.round(j.ms / 1000)}초 걸림 · ` : ''}${A.q.items.find(i => i.key === j.model)?.res || ''} · ${j.won != null ? W(j.won) : `예상 ${W(j.est)}`}${j.noRetry ? ' · 과금 확인 필요(자동 재시도 안 함)' : ''}</small></p></li>`)}</ul></div>`;
  const arenaView = (A, cur) => html`<h2>${cur.title} · ${A.jobs ? '평가' : '비교 견적'}</h2>
    ${A.jobs ? html`<p class="s2-note">점수는 이 장면 종류의 모델 기록으로 쌓여 다음 추천의 근거가 돼요.</p>
      <ul class="s2-arena">${A.jobs.map(j => html`<li data-job="${j.id}"><b>${mlabel(j.model)}</b>
        ${j.state === 'done' ? html`<div class="s2-rate">${Object.entries({ look: '외형 유지', motion: '움직임', direction: '연출', real: '사실성' }).map(([k, l]) => html`<label><span>${l}</span><select class="inp" data-sc="${k}"><option value="">-</option>${[5, 4, 3, 2, 1].map(v => html`<option>${v}</option>`)}</select></label>`)}</div>
          <div class="s2-verd">${[['adopt', '채택'], ['lock', '채택·잠금'], ['regen', '다시 만들기'], ['discard', '폐기']].map(([v, l]) => html`<button class="btn ${v === 'adopt' ? 'btn--main' : v === 'discard' ? 'btn--text' : ''}" type="button" data-v="${v}" ${j.verdict ? 'disabled' : ''}>${j.verdict === v ? `✓ ${l}` : l}</button>`)}</div>` : html`<small class="muted">${j.state === 'failed' ? j.err : '만드는 중…'}</small>`}</li>`)}</ul>
      <div class="s2-row"><button class="btn btn--text" type="button" id="s2back">다른 모델로 다시 비교</button></div>`
    : html`<table class="tbl s2-tbl"><thead><tr><th>모델</th><th>해상도</th><th>예상 최대</th></tr></thead><tbody>${A.q.items.map(i => html`<tr><td>${i.label}${i.unverified ? tag('미검증', 'warn') : ''}${i.mock ? tag('시험') : ''}</td><td>${i.res}</td><td>${i.mock ? html`0원<small class="muted">실제라면 ${W(i.sim)}</small>` : W(i.est)}</td></tr>`)}</tbody></table>
      ${A.q.skipped.length ? html`<details class="s2-more"><summary>빠진 모델 ${A.q.skipped.length}개</summary><ul class="s2-list">${A.q.skipped.map(s => html`<li><b>${S.models.find(m => m.key === s.key)?.label || s.key}</b><small class="muted">${s.why}</small></li>`)}</ul></details>` : ''}
      <p class="s2-total"><span>합계(예상 최대)</span><b>${W(A.q.total)}</b>${A.q.regenMax ? html`<small>1개씩 다시 만들면 최대 ${W(A.q.regenMax)} 더</small>` : ''}</p>
      <p class="s2-meta">${A.q.pool === 'premium' ? '프리미엄 영상 예산에서 나가요. 대표 승인이 필요해요.' : A.q.pool === 'mock' ? '시험 모델이라 비용이 들지 않아요.' : '기존 콘텐츠 예산(하루·한 달 한도)에서 나가요.'}</p>
      <div class="s2-row"><button class="btn btn--main" type="button" id="s2ok" ${A.q.items.length ? '' : 'disabled'}>${A.q.total ? `${W(A.q.total)} 승인하고 만들기` : '시험으로 만들기'}</button><button class="btn btn--text" type="button" id="s2back">취소</button></div>`}`;
  const bindMake = () => {
    const cur = B()?.scenes.find(s => s.id === st.sel);
    $('#s2quote', box)?.addEventListener('click', e => busy(e.currentTarget, '견적 중', async () => { try { const keys = $$('.s2-pick input:checked', box).map(i => i.value); if (!keys.length) return toast('비교할 모델을 골라 주세요', 'bad'); st.arena = { q: await call('quote', { pid: id, scene: cur.id, models: keys, res: $('#s2res', box).value }) }; draw(); } catch (x) { err(x); } }));
    $('#s2back', box)?.addEventListener('click', () => { st.arena = null; draw(); });
    $('#s2ok', box)?.addEventListener('click', async e => {
      const btn = e.currentTarget, q = st.arena.q; if (!(await confirmBox('비교 영상 만들기', q.total ? `${q.items.length}개 모델로 같은 장면을 만들어요. 예상 최대 ${W(q.total)}이고, 실제 비용은 결과에 맞춰 정산해요.` : '시험 모델로 가짜 결과를 만들어요. 외부 호출과 비용이 없어요.', q.total ? `${W(q.total)} 승인` : '만들기'))) return;
      busy(btn, '요청 중', async () => { try { const r = await call('approve', { id: q.id, token: q.token, approvedWon: q.total }); st.arena.jobs = r.jobs.map(j => ({ ...j, id: j.id || `${q.id}_${j.model.replace(/[:/]/g, '~')}` })); draw(); pollArena(); } catch (x) { err(x); } });
    });
    $('#s2sync', box)?.addEventListener('click', () => { const vs = $$('.s2-big video', box); vs.forEach(v => { v.currentTime = 0; }); vs.forEach(v => v.play().catch(() => {})); });
    $$('.s2-arena [data-v]', box).forEach(b => b.onclick = () => { const li = b.closest('[data-job]'); busy(b, '', async () => { try { await call('rate', { job: li.dataset.job, verdict: b.dataset.v, scores: Object.fromEntries($$('[data-sc]', li).filter(s => s.value).map(s => [s.dataset.sc, +s.value])) }); const j = st.arena.jobs.find(x => x.id === li.dataset.job); j.verdict = b.dataset.v; if (b.dataset.v === 'regen') { st.pre = j.model; st.arena = null; } if (!isDemo) Object.assign(P, await D.get(id)); toast(b.dataset.v === 'discard' ? '폐기했습니다' : b.dataset.v === 'regen' ? '다시 만들기로 표시했습니다' : '이 장면에 채택했습니다', 'good'); draw(); } catch (x) { err(x); } }); });
  };
  const pollArena = async () => {
    for (let i = 0; i < 90 && st.arena?.jobs?.some(j => ['running', 'queued'].includes(j.state)); i++) {
      await new Promise(r => setTimeout(r, isDemo ? 900 : 6000));
      if (!box.isConnected) return;
      try { const r = await call('poll', { id: st.arena.q.id }); st.arena.jobs = r.jobs; draw(); } catch (x) { err(x); return; }
    }
  };
  // ── 5. 최종 검수·저장 ──
  const loadQc = async (owner = null) => {
    const host = $('#s2qc', box); let Q, C;
    try { [Q, C] = await Promise.all([call('qc', { pid: id, ...(owner ? { owner } : {}) }), call('cost', { pid: id })]); } catch (x) { set(host, html`<p class="s2-warn">${x.message}</p>`); return; }
    const BY = { tech: '기술 검사', ai: 'AI 평가', owner: '대표 확인' }, TONE = { pass: 'ok', warn: 'warn', fail: 'bad', manual: 'off' }, ST = { pass: '통과', warn: '확인', fail: '문제', manual: '수동 검토 필요' };
    set(host, html`<h2>최종 검수</h2><p class="s2-score">${Q.score == null ? html`<b>검사 전</b>` : html`<b>${Q.score}</b><small>점 · 검사한 항목 ${Q.coverage}% 기준</small>`}</p>
      ${['tech', 'ai', 'owner'].filter(k => Q.items.some(x => x.by === k)).map(k => html`<section class="s2-qc"><h3>${BY[k]}</h3><ul>${Q.items.filter(x => x.by === k).map(x => html`<li>${tag(ST[x.state], TONE[x.state])}<b>${x.label}</b><small class="muted">${x.note}</small></li>`)}</ul></section>`)}
      <section class="s2-qc"><h3>대표 확인</h3><label class="s2-switch"><input type="checkbox" data-ow="look"><span>차량 외형·색·휠이 실제와 같다</span></label><label class="s2-switch"><input type="checkbox" data-ow="motion"><span>움직임이 자연스럽다</span></label><label class="s2-switch"><input type="checkbox" data-ow="typo"><span>자막 오탈자가 없다</span></label></section>
      <p class="s2-meta">제작비 ${W(C.spent)}${C.failed ? ` · 실패 ${W(C.failed)}` : ''}${C.discarded ? ` · 폐기 ${W(C.discarded)}` : ''}${C.perAdopted != null ? ` · 채택 영상당 ${W(C.perAdopted)}` : ''}</p>
      <button class="btn btn--main s2-go" type="button" id="s2appr" ${Q.approved ? 'disabled' : ''}>${Q.approved ? '✓ 대표 승인됨' : '확인 후 최종 승인'}</button><small class="muted s2-sub">${Q.approved ? (Q.publishable ? 'LIBRARY에서 게시할 수 있어요.' : '문제 항목을 고쳐야 게시할 수 있어요.') : '대표 승인 전에는 게시할 수 없어요.'}</small>`);
    $('#s2appr', host).onclick = e => busy(e.currentTarget, '저장 중', async () => { const o = Object.fromEntries($$('[data-ow]', host).map(i => [i.dataset.ow, i.checked])); if (!(o.look && o.motion && o.typo)) return toast('세 가지를 확인해 주세요', 'bad'); try { await loadQc({ ...o, ok: true }); toast('최종 승인했습니다', 'good'); } catch (x) { err(x); } });
  };
  draw();
}
