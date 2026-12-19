// CONTENT STUDIO v4.72: AI 마케팅 직원 흐름(추천 → 원클릭 제작 → 결과 검토)과 VISUAL ENGINE 화면 쪽.
// 대표는 판단만 한다: 형식·스타일·대본·장면·제작 방식·길이는 AI·규칙이 정하고, 비용은 제작 전 한 번만 확인한다.
// 무료 자료(실제 매물 사진·보관함·글자 그래픽)를 먼저 쓰고, AI 이미지는 서버(contentVisual)가 승인액 안에서만 만든다.
// 글자(제목·자막·가격)는 이미지 AI에 맡기지 않고 화면·캔버스에서 코드로 얹는다. 실제 매물 사진은 바꾸지 않는다.
import { $, $$, html, num, toast } from '../../js/core/util.js';
import { confirmBox } from './ui.js';
import * as api from './api.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';
import * as E from './cs-edit.js';
import { followUps } from './cs-opt.js';
import { editorBox, bindEditor } from './cs-editor.js';
import { autoSetup, typeOf, pickSources, imgWon, fromAi, resources, VIDEO, sec, lensFrom } from './cs-board.js';

const won = n => n == null ? '-' : `${num(Math.round(n))}원`;
const days = t => (Date.now() - D.ms(t)) / 864e5;
const carName = v => [v.year && `${v.year}년식`, v.model, v.trim].filter(Boolean).join(' ');

/* ---------- 오늘의 추천(무료 계산: 매물 이벤트 + 저장된 AI 아이디어) ---------- */
export async function recommend(L, perfRows = null) {
  const [vs, B] = await Promise.all([api.listVehicles().catch(() => []), D.ideaBatches().catch(() => [])]);
  const used = new Set(L.filter(p => p.vid && p.stage !== 'archived').map(p => `${p.type}:${p.vid}`)), out = [];
  const live = vs.filter(v => !v.deletedAt && !v.isTest && v.published === true && v.status === 'available');
  const add = (type, v, why) => { if (!used.has(`${type}:${v.id}`)) out.push({ k: `${type}:${v.id}`, type, vid: v.id, v, title: `${carName(v)} ${C.TYPES[type].label}`, why }); };
  for (const v of live) {
    if (v.showDrop === true && v.priceWas > v.price && days(v.priceDropAt) <= 30) add('price_drop', v, `가격을 ${num(v.priceWas - v.price)}만원 내렸어요`);
    else if (days(v.publishedAt || v.createdAt) <= 7) add('listing_new', v, '이번 주에 새로 올린 매물이에요');
    else if (days(v.publishedAt || v.createdAt) >= 60) add('long_stock', v, `${Math.floor(days(v.publishedAt || v.createdAt))}일째 판매 중이에요`);
  }
  const ideas = B.flatMap(b => (b.ideas || []).map((i, k) => ({ ...i, bid: b.id, k }))).filter(i => i.state === 'new' || i.state === 'saved');
  const sc = i => Object.values(i.score || {}).reduce((a, b) => a + b, 0) + (i.state === 'saved' ? 5 : 0);
  for (const i of ideas.sort((a, b) => sc(b) - sc(a)).slice(0, 3)) out.push({ k: `idea:${i.bid}.${i.id}`, type: C.TYPE_OF_CAT[i.cat] || 'guide', idea: i, title: i.title, why: i.why || i.interest || 'AI가 고른 주제예요' });
  // 후속 콘텐츠(v4.78): 실제 성과가 좋았던 콘텐츠의 후속편을 맨 앞에
  if (perfRows) out.unshift(...followUps(perfRows, L));
  return out.slice(0, 6);
}
// 추천 카드 대표 이미지: 매물은 실제 대표 사진, 아이디어는 글자 그래픽
export async function recThumbs(root) {
  for (const el of $$('[data-cover]', root)) { const v = (await api.listVehicles().catch(() => [])).find(x => x.id === el.dataset.cover); const u = v && await api.coverUrl(v)?.catch?.(() => ''); if (u) el.style.backgroundImage = `url("${u}")`; }
}
// 예상 비용(원): 제작 계획 AI + AI 이미지 최대 장 수
export function estimate(type, info, set_, tier = '') {
  const T = C.TYPES[type] || C.TYPES.guide, aiMax = tier ? C.tierAi(tier, type) : T.ai, model = set_?.imgModel && C.IMG_PRICE[set_.imgModel] ? set_.imgModel : C.IMG_DEFAULT;
  const plan = info?.ok ? info.est(5200, C.PLAN_MAX_OUT) : null, img = imgWon(aiMax, model, info?.fx);
  // 영상(v4.73): 렌더는 서버 계산 비용만, AI 영상은 설정에서 켠 경우에만 유형별 몇 장면
  const hasVid = (T.outs || []).some(o => ['yt_shorts', 'ig_reels', 'yt_video'].includes(o)), vp = C.VID_PRICE[set_?.vidModel] || C.VID_PRICE[C.VID_DEFAULT];
<<<<<<< HEAD
  const vid = hasVid && set_?.aiVideo === true && !T.vis?.includes('real') && (!tier || ['premium', 'signature', 'custom'].includes(tier)) ? Math.ceil((C.VID_PER[type] || 0) * 8 * vp[set_?.vidRes === '1080p' ? 2 : 1] * (info?.fx || 1450)) : 0, render = hasVid ? C.RENDER_WON : 0, anime = T.anime ? Math.ceil(C.ANIME.scenes * C.ANIME.secs * C.ANIME.usd * (info?.fx || 1450)) : 0, tts = hasVid ? set_?.voiceEngine === 'typecast' && set_?.tcVoice ? C.TTS_WON_TC : C.TTS_WON : 0;
  if (anime) return { plan, img: 0, vid: anime, render, tts, total: plan == null ? null : plan + anime + render + tts, aiMax: 0, model };
=======
  const vid = hasVid && set_?.aiVideo === true && !T.vis?.includes('real') && (!tier || ['premium', 'signature', 'custom'].includes(tier)) ? Math.ceil((C.VID_PER[type] || 0) * 8 * vp[set_?.vidRes === '1080p' ? 2 : 1] * (info?.fx || 1450)) : 0, render = hasVid ? C.RENDER_WON : 0, tts = hasVid ? set_?.voiceEngine === 'typecast' && set_?.tcVoice ? C.TTS_WON_TC : C.TTS_WON : 0;
>>>>>>> origin/main
  return { plan, img, vid, render, tts, total: plan == null ? null : plan + img + vid + render + tts, aiMax, model };
}

/* ---------- 원클릭 제작 ---------- */
// 추천·요청으로 프로젝트를 만들고(자동 결정) 바로 제작 흐름으로 보낸다
export async function createFrom(r, set_, tier = '') {
  const s = autoSetup({ type: r.type, idea: r.idea }), v = r.v; if (tier && C.tierOf(tier)) { s.aiMax = C.tierAi(tier, s.type); if (!s.vis.includes('real')) s.vis = C.TIER_VIS[tier] || s.vis; } if (r.follow && r.style) s.style = r.style;
  const facts = v ? [v.km && `주행 ${num(v.km)}km`, v.price && `판매가 ${num(v.price)}만원`, r.type === 'price_drop' && v.priceWas && `이전 가격 ${num(v.priceWas)}만원`, v.ev?.soh && `배터리 건강도 ${v.ev.soh}%`, v.ev?.range && `완충 주행가능거리 ${v.ev.range}km`, v.extColor && `색상 ${v.extColor}`].filter(Boolean) : [];
  const cat = r.idea?.cat || (v ? 'partners' : r.cat || 'auto_know');
  const data = { title: r.title, topic: r.idea?.core || (v ? `${carName(v)} 실제 매물. 확인된 정보: ${facts.join(', ')}` : r.follow ? `'${r.base?.title || ''}'의 후속편. 같은 주제를 이어 가되 새로운 내용으로.${r.base?.hook ? ` 앞 콘텐츠 첫 장면: ${r.base.hook}` : ''}` : r.text || r.title), cat, type: s.type, vis: s.vis, aiMax: s.aiMax, outs: s.outs, style: s.style, vid: r.vid || null,
    stage: 'planning', step: 'plan', budget: { tier: tier && C.tierOf(tier) ? tier : set_.tier }, auto: true, ...(r.follow ? { follow: r.follow } : {}),
    ...(r.idea ? { idea: { core: r.idea.core, type: r.idea.type, why: r.idea.why, aud: r.idea.aud, hook: r.idea.hook, flow: r.idea.flow, diff: r.idea.diff, styleHow: r.idea.styleHow, len: r.idea.len, sources: r.idea.src || [], checks: r.idea.checks || [], score: r.idea.score, outs: r.idea.outs, style: r.idea.style, from: `${r.idea.bid}.${r.idea.id}` } } : {}),
    ...(v ? { car: { name: carName(v), facts, price: v.price || null, priceWas: r.type === 'price_drop' ? v.priceWas || null : null } } : {}) };
  const id = await D.create(data);
  if (r.idea) { const B = await D.ideaBatches(), b = B.find(x => x.id === r.idea.bid); if (b) { b.ideas[r.idea.k] = { ...b.ideas[r.idea.k], state: 'used', projectId: id }; await D.setIdeas(b.id, b.ideas); } }
  return id;
}
// 제작 흐름: 비용 확인 1번 → 계획(AI) → 사진 배정 → AI 이미지(서버, 승인액 안) → 검토 대기
export async function make(P, { box, set_, info, redo = false, onDone }) {
  const type = typeOf(P), est = estimate(type, info, set_, P.aiMax != null && P.aiMax !== C.TYPES[type]?.ai ? P.budget?.tier : ''), needPlan = !P.plan || redo;
  if (needPlan && !info?.ok) { toast(info?.err || 'AI를 쓸 수 없어요. AI 서비스 설정을 확인해 주세요', 'bad'); return; }
  const imgOnly = needPlan ? est.img : imgWon(Math.max(0, aiNeeded(P)), est.model, info?.fx);
  const total = (needPlan ? est.plan : 0) + imgOnly + est.vid + est.render + est.tts;
  if (!await confirmBox(redo ? '처음부터 다시 만들까요?' : '이 콘텐츠를 만들까요?', `예상 최대 약 ${won(total)}${needPlan ? ` (기획 ${won(est.plan)} + 이미지 최대 ${est.aiMax}장 ${won(est.img)}${est.render ? ` + 영상 ${won(est.vid + est.render)}` : ''})` : ''}. 이 금액 안에서는 장면마다 다시 묻지 않고 끝까지 만들어요. 넘으면 멈추고 여쭤봐요. 실제 매물 사진은 바꾸지 않아요.`, '만들기')) return;
  const ui = progress(box);
  try {
    let spent = 0;
    if (needPlan) {
      ui.step(0, 'AI가 콘텐츠를 기획하고 있어요');
      const S = C.STYLE_SET[P.style], src = P.idea?.sources || [];
      const data = { idea: { title: P.title, core: P.idea?.core || P.topic || '', hook: P.idea?.hook || '', flow: P.idea?.flow || [], diff: P.idea?.diff || '', aud: P.idea?.aud || '', checks: P.idea?.checks || [], note: P.car ? `실제 매물 콘텐츠. 확인된 사실만: ${(P.car.facts || []).join(', ')}. 사진은 실제 매물 사진만 쓴다.` : '' },
        boards: C.boardsOf(P.outs, { ...lensFrom(P), ...(P.lens || {}) }).map(b => ({ k: b.k, outs: b.outs, len: b.len })), cap: C.capOf(P.budget, set_), style: P.style, preset: S,
        refs: src.map(s => ({ t: s.t, src: s.src, at: s.at ? String(s.at).slice(0, 10) : '' })), ...(type === 'battle' ? { format: 'battle' } : {}), vis: P.vis || C.TIER_VIS[P.budget?.tier] || C.TIER_VIS.standard, ...(redo ? { variant: Date.now() % 1000 } : {}) };
      const r = await D.runPlan(data), cost = { est: est.plan, actual: r.cached ? 0 : (r.cost ?? null), cached: !!r.cached, at: Date.now() };
      P.plan = fromAi(r.text, src, cost); spent += cost.actual || 0;
      if (type === 'battle') P.castPlan = r.text.cast || [];
      if (r.text.title && P.auto) P.title = r.text.title;
    }
    ui.step(1, '사진과 그래픽을 고르고 있어요');
    const photos = P.vid ? await listingPhotos(P.vid) : [], lib = await D.assets().catch(() => []);
    for (const [, x, a] of pickSources(P.plan, { photos, assets: lib.filter(z => z.reusable && (z.kind || 'image') === 'image'), listing: !!P.vid, aiMax: P.aiMax ?? (C.TYPES[typeOf(P)]?.ai || 0), keep: !redo })) x.asset = a;
    P.plan.res = resources(P.plan);
    await D.save(P.id, { title: P.title, plan: P.plan, stage: 'producing', cost: { ...(P.cost || {}), actualWon: (P.cost?.actualWon || 0) + spent } });
    const want = aiItems(P);
    if (want.length) {
      ui.step(2, `AI 이미지를 만들고 있어요 (${want.length}장)`);
      const S = C.STYLE_SET[P.style] || {};
      const res = await D.runVisual({ pid: P.id, items: want, approvedWon: Math.max(0, total - spent), look: { series: `${P.plan.title || P.title}. ${S.look || ''}`, color: S.color || '', look: S.look || '' } });
      await applyJob(P);
      if (res.stop) toast({ approved: '승인한 금액에 닿아 멈췄어요. 남은 이미지는 다시 만들기로 이어서 할 수 있어요', day: '오늘 이미지 한도에 닿아 멈췄어요', month: '이번 달 이미지 한도에 닿아 멈췄어요' }[res.stop] || '멈췄어요', 'bad');
      else if (res.left) toast(`이미지 ${res.left}장을 만들지 못해 그래픽으로 두었어요`, 'bad');
    }
    await D.save(P.id, { plan: P.plan });
    const vb = P.plan.boards.find(b => VIDEO(b.k) && b.scenes?.length);
    if (vb) { // 영상은 서버가 따로 만든다. 창을 닫아도 계속되고, 다시 열면 결과 검토에서 이어서 보여 준다
      ui.step(3, '영상을 만들고 있어요');
      try {
        let m = await D.runMotion({ action: 'start', pid: P.id, board: vb.k, approvedWon: Math.max(0, est.vid + est.tts) });
        for (let i = 0; i < 80 && RUN.includes(m?.status); i++) { ui.step(3, m.status === 'voicing' ? '음성을 만들고 길이를 맞추고 있어요' : m.status === 'assembling' ? '음성·자막·효과음을 합치고 있어요' : `영상을 만들고 있어요 (${m.scenes.filter(s => s.state === 'ready').length}/${m.scenes.length} 장면)`); await new Promise(r => setTimeout(r, 4000)); m = await D.runMotion({ action: 'status', pid: P.id }); }
        if (m?.status === 'failed') toast('영상 일부 장면을 만들지 못했어요. 결과 화면에서 그 장면만 다시 만들 수 있어요', 'bad');
      } catch (e) { toast(`영상: ${e.message}`, 'bad'); }
    }
    ui.step(4, '완성했어요. 확인해 주세요');
    await D.save(P.id, { stage: 'review' });
    onDone?.();
  } catch (e) { ui.fail(e.message || '만들지 못했어요'); try { if (P.plan) await D.save(P.id, { plan: P.plan, stage: 'planning' }); } catch { /* 저장 실패는 다음에 */ } }
}
const aiNeeded = P => (P.plan?.boards || []).flatMap(b => [...b.scenes, ...b.pages]).filter(x => x.asset?.src === 'ai' && !x.asset.path).length;
function aiItems(P) {
  return (P.plan?.boards || []).flatMap(b => [...b.scenes, ...b.pages].filter(x => x.asset?.src === 'ai' && !x.asset.path).map(x => ({ id: x.id, ratio: x.asset.ratio || C.RATIO_OF[b.k], prompt: x.imgP || x.vidP || '', shot: x.shot || x.img || x.head || x.sub || '' })));
}
// 서버 작업 결과(contentJobs)를 계획에 반영. 만들지 못한 장면은 그래픽으로 둔다(실제처럼 보이게 하지 않음)
export async function applyJob(P) {
  const j = await D.job(P.id); if (!j) return;
  for (const b of P.plan.boards) for (const x of [...b.scenes, ...b.pages]) {
    const it = j.items?.[x.id]; if (x.asset?.src !== 'ai' || !it) continue;
    if (it.state === 'ready') x.asset = { ...x.asset, path: it.path, assetId: it.assetId, reused: !!it.reused };
    else if (it.state === 'failed') x.asset = { src: 'graphic', failed: it.err || '만들지 못함' };
  }
  P.plan.res = resources(P.plan);
}
async function listingPhotos(vid) {
  const d = await api.loadVehicle(vid).catch(() => null); if (!d) return [];
  const m = (await api.mediaWithUrls(vid, d.media.filter(x => !x.hidden))).filter(x => x.m);
  return m.map(x => ({ id: x.id, url: x.m, shot: x.shot || '' }));
}
function progress(box) {
  const STEPS = ['기획', '사진·그래픽', 'AI 이미지', '영상·음향·자막', '검토'];
  const el = document.createElement('div'); el.className = 'csv-run'; el.setAttribute('role', 'status');
  el.innerHTML = String(html`<div class="csv-run__in"><span class="csv-run__orb" aria-hidden="true"></span><b id="csvrunt">준비하고 있어요</b><ol>${STEPS.map(s => html`<li>${s}</li>`)}</ol><p class="muted small">창을 닫아도 서버 작업(AI 이미지)은 계속돼요. 다시 열면 이어서 보여 드려요.</p></div>`);
  box.append(el);
  return { step(i, t) { $('#csvrunt', el).textContent = t; $$('li', el).forEach((li, k) => { li.className = k < i ? 'is-done' : k === i ? 'is-on' : ''; }); if (i === 4) setTimeout(() => el.remove(), 700); },
    fail(t) { $('#csvrunt', el).textContent = t; el.classList.add('is-fail'); setTimeout(() => el.remove(), 2600); toast(t, 'bad'); } };
}

const RUN = ['running', 'assembling', 'queued', 'voicing'];
export const b64Of = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('파일을 읽지 못했어요')); r.readAsDataURL(f); });
// 완성 영상의 소리 상태를 사실대로 한 줄로
function soundLine(v) {
  const p = [];
  if (v.audio) p.push(v.voiceNeed && v.voiced < v.voiceNeed ? `음성 ${v.voiced}/${v.voiceNeed} 장면` : '음성'); else p.push(v.acodec ? '음성 없음' : '소리 없는 영상');
  if (v.caps) p.push(`자막 ${v.caps}줄`);
  p.push(v.music ? `배경음악 '${v.music.name}'` : '배경음악 없음');
  if (v.sfx) p.push(`효과음 ${v.sfx}개`);
  return p.join(' · ') + (v.audio ? '' : '. 음성이 빠져 있어요. 게시 전에 확인해 주세요.');
}
// 접힌 영역: 기본은 AI 자동. 기술 용어 없이 고르기만 한다
function audioBox(P, music, busy) {
  const A = P.audio || {}, sel = (k, list, cur) => html`<label>${k[1]}<select data-a="${k[0]}">${list.map(([v, t]) => html`<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`)}</select></label>`;
  const ok = music.filter(m => m.rights?.src && m.rights.youtube && m.rights.instagram);
  return html`<details class="csv-aud"><summary>음성·자막·음악 바꾸기</summary>
    ${P.style === 'ceo' ? html`<p class="muted small">대표 직접 스타일은 AI 음성을 쓰지 않아요. 장면마다 직접 녹음한 파일을 넣어 주세요.</p>` : sel(['voice', '음성'], C.VOICES, A.voice || 'auto')}
    ${sel(['cap', '자막'], C.CAPS, A.cap || 'auto')}
    ${sel(['music', '배경음악'], [['auto', ok.length ? 'AI 자동' : '등록된 음악 없음'], ...ok.map(m => [m.id, m.name]), ['none', '음악 없음']], A.music || 'auto')}
    ${sel(['vol', '음악 음량'], C.VOLS, A.vol || 1)}
    <label class="csv-aud__chk"><input type="checkbox" data-a="sfx" ${A.sfx === false ? '' : 'checked'}> 효과음 넣기</label>
    ${ok.length ? '' : html`<p class="muted small">배경음악은 사용 권한을 확인한 파일만 써요. <a href="#/cs/settings">설정</a>에서 등록하면 자동으로 골라 넣어요.</p>`}
    <div class="csv-swapb"><button class="btn" type="button" data-v="audio" ${busy ? 'disabled' : ''}>이대로 다시 만들기</button><a class="btn" href="#/cs/create?id=${P.id}&edit=1">AI 수정 요청</a></div></details>`;
}

/* ---------- 결과 검토(대표 기본 화면): 미리보기 · 다시 만들기 · 이미지 바꾸기 · 상세 편집 ---------- */
const st = {};
// 결과 검토를 한 화면에 맞춘다(v4.85): 작업판 위·아래 여백을 재서 남는 높이를 그대로 쓴다. 넓은 PC 화면에서만(CSS 조건과 같게)
function fitScreen(box) {
  const el = $('.csv', box); if (!el || !matchMedia('(min-width:1181px) and (min-height:620px)').matches) return;
  requestAnimationFrame(() => { const r = el.getBoundingClientRect(), se = document.scrollingElement, pad = Math.max(0, Math.min(120, se.scrollHeight - (r.bottom + se.scrollTop))); el.style.setProperty('--csv-off', `${Math.round(r.top + se.scrollTop + pad)}px`); });
}
export async function review(box, P, O) {
  const { nav, set_, info, reload } = O;
  const s = st[P.id] ||= { b: P.plan.boards[0]?.k, i: 0 };
  const b = P.plan.boards.find(x => x.k === s.b) || P.plan.boards[0], L = b ? (VIDEO(b.k) ? b.scenes : b.pages) : [];
  if (s.i >= L.length) s.i = 0;
  // 영상(v4.73): 서버 작업 상태와 완성본. s.i = -1 은 '전체 영상' 보기
  const isV = !!b && VIDEO(b.k), mj = isV ? await D.job(`m_${P.id}`).catch(() => null) : null, mine = mj?.board === b?.k;
  const mrun = mine && RUN.includes(mj.status) && Date.now() - D.ms(mj.at) < 20 * 60e3;
  const vid = isV ? (mine && mj.status === 'done' ? mj.final : P.video?.[b.k]) || null : null, vurl = vid?.url || (vid?.path ? await D.fileUrl(vid.path).catch(() => '') : '');
  const mfail = mine && !mrun ? (mj.order || []).filter(id => ['failed', 'unknown'].includes(mj.scenes?.[id]?.state)) : [];
  if (isV && s.v !== b.k) { s.v = b.k; if (vid || mrun) s.i = -1; }
  if (!isV && s.i < 0) s.i = 0;
  const capUrl = vid?.srt ? { srt: await D.fileUrl(vid.srt).catch(() => ''), vtt: await D.fileUrl(vid.vtt).catch(() => '') } : {};
  const music = isV ? (await D.assets().catch(() => [])).filter(a => a.kind === 'music') : [];
  // 작업률(v4.85): 단계 기준 어림값. 음성 0~15%, 장면 15~80%(끝난 장면 수), 합치기 80~95%
  const mpct = !mine ? 0 : mj.status === 'voicing' ? 8 : mj.status === 'assembling' ? 88 : Math.round(15 + 65 * ((mj.order || []).filter(id => mj.scenes?.[id]?.state === 'ready').length / Math.max(1, (mj.order || []).length)));
  const mready = mine ? (mj.order || []).filter(id => mj.scenes?.[id]?.state === 'ready').length : 0;
  const urls = await urlsOf(P), x = L[s.i], j = await D.job(P.id).catch(() => null), running = j?.status === 'running' && j.leaseUntil > Date.now();
  const ai = (P.plan.boards || []).flatMap(z => [...z.scenes, ...z.pages]).filter(z => z.asset?.src === 'ai' && z.asset.path).length;
  const needs = [...new Set((P.plan.boards || []).flatMap(z => [...z.scenes, ...z.pages]).map(z => z.asset?.need || (z.asset?.failed && 'AI 이미지 실패 → 그래픽')).filter(Boolean))];
  box.innerHTML = String(html`${nav('create')}<div class="csv">
    <div class="csv-top"><div><h1>${P.plan.title || P.title}</h1><p class="muted small">${[C.TYPES[typeOf(P)]?.label, P.outs.map(k => C.OUT[k]?.short).join(' · '), C.styleOf(P.style)?.[1]].filter(Boolean).join(' · ')} · 제작비 ${won(P.cost?.actualWon || 0)}${ai ? ` · AI 이미지 ${ai}장` : ''}</p></div>
      <div class="csv-acts"><button class="btn" type="button" data-v="redo" ${running ? 'disabled' : ''}>다시 만들기</button><a class="btn" href="#/cs/create?id=${P.id}&edit=1">상세 편집</a>${P.approved?.at ? html`<a class="btn btn--main" href="#/cs/create?id=${P.id}&pub=1">${P.stage === 'published' ? '게시 기록' : '게시 준비'}</a>` : html`<button class="btn btn--main" type="button" data-v="ok">검토 완료</button>`}</div></div>
    ${running ? html`<p class="csv-note"><span class="csv-dot"></span>AI 이미지를 만드는 중이에요(${Object.values(j.items || {}).filter(z => z.state === 'ready').length}/${Object.keys(j.items || {}).length}). 잠시 뒤 새로 고쳐 보세요.</p>` : ''}
    ${needs.length ? html`<p class="csv-note">그래픽으로 대신한 장면: ${needs.join(' · ')}</p>` : ''}
    <nav class="csp-tabs">${P.plan.boards.map(z => html`<button type="button" data-vb="${z.k}" aria-selected="${z.k === b?.k}">${C.BOARDS[z.k][0]}</button>`)}</nav>
    ${b ? html`<div class="csv-stage"><div class="csv-main">${s.i < 0 ? (vurl ? html`<video class="csv-video csv-f--${(C.RATIO_OF[b.k] || '9:16').replace(':', 'x')}" src="${vurl}" controls playsinline preload="metadata"></video><p class="muted small csv-cap">전체 영상 · ${sec(Math.round(vid.dur || 0))} · ${vid.w}×${vid.h}</p>`
        : html`<div class="csv-f csv-f--${(C.RATIO_OF[b.k] || '9:16').replace(':', 'x')} is-big csv-wait"><span class="csv-run__orb" aria-hidden="true"></span><b>${mrun ? (mj.status === 'voicing' ? '음성을 만들고 길이를 맞추고 있어요' : mj.status === 'assembling' ? '장면을 잇고 음성·자막·효과음을 합치고 있어요' : `영상을 만들고 있어요 (${mready}/${mj.order.length} 장면)`) : '영상이 아직 없어요'}</b>${mrun ? html`<span class="csv-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${mpct}"><i style="width:${mpct}%"></i></span><em class="csv-pct">${mpct}% · ${mj.status === 'voicing' ? '1/3 음성' : mj.status === 'assembling' ? '3/3 합치기' : '2/3 장면'}</em>` : ''}<small>${mrun ? '창을 닫아도 계속 만들어요' : ''}</small></div>`)
      : html`${x ? frame(b, x, P, urls, true) : ''}<p class="muted small csv-cap">${s.i + 1}/${L.length}${isV && x ? ` · ${sec(x.s)}–${sec(x.e)}` : ''} · 장면 미리보기</p>`}</div>
      <div class="csv-side">${isV ? html`<div class="csv-say csv-vbox"><b>영상</b>
          ${vid ? html`<p class="${vid.audio ? 'muted small' : 'csv-mute'}">${soundLine(vid)}</p>${vid.qc?.notes?.length ? html`<p class="muted small">자동 검사: ${vid.qc.notes.join(' · ')}</p>` : html`<p class="muted small">자동 검사 통과(재생·해상도·길이·음량·자막). 발음·분위기·사실 확인은 직접 들어 봐 주세요.</p>`}` : ''}
          ${mfail.length ? html`<p class="csv-mute">장면 ${mfail.length}개를 만들지 못했어요.${mfail.some(id => mj.scenes[id].state === 'unknown') ? ' 일부는 AI 영상 요청 결과를 확인하지 못해 멈췄어요(중복 결제 방지).' : ''}</p>` : ''}
          <div class="csv-swapb">${vurl ? html`<a class="btn btn--main" href="${vurl}" download="${(P.plan.title || 'partners').slice(0, 20)}.mp4" target="_blank" rel="noopener">MP4 저장</a>` : ''}${mfail.some(id => mj.scenes[id].state === 'failed') ? html`<button class="btn" type="button" data-v="mretry">실패한 장면만 다시</button>` : ''}${mrun ? html`<button class="btn" type="button" data-v="mcancel">만들기 취소</button>` : html`<button class="btn" type="button" data-v="motion">${vid ? '영상 다시 만들기' : '영상 만들기'}</button>`}</div>
          ${capUrl.srt ? html`<p class="muted small csv-files">자막 파일 <a href="${capUrl.srt}" download target="_blank" rel="noopener">SRT</a> · <a href="${capUrl.vtt}" download target="_blank" rel="noopener">VTT</a></p>` : ''}
          ${audioBox(P, music, mrun)}</div>` : ''}
        ${x ? html`<div class="csv-say">${VIDEO(b.k) ? html`<b>내레이션</b><p>${x.say || '-'}</p>${P.style === 'ceo' && x.say ? html`<label class="csv-rec"><input type="checkbox" data-recok> 제가 직접 녹음했고 사용에 동의해요</label><label class="btn csv-recb">대표 녹음 넣기<input type="file" accept="audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,.mp3,.wav,.m4a" data-rec="${x.id}" hidden></label>` : ''}` : html`<b>${x.head || ''}</b><p>${x.sub || ''}</p>`}</div>
        <div class="csv-swap"><b>이미지 바꾸기</b>${swapBtns(P, x)}</div>${!VIDEO(b.k) ? html`<button class="btn" type="button" data-v="png">이 장 이미지 저장</button>` : ''}` : ''}
        ${editorBox(P, b, vid)}</div></div>
      <ol class="csv-strip">${isV && (vid || mrun) ? html`<li><button type="button" data-vi="-1" aria-current="${s.i < 0}" class="csv-all"><span>▶</span>전체 영상</button></li>` : ''}${L.map((z, i) => html`<li><button type="button" data-vi="${i}" aria-current="${i === s.i}">${frame(b, z, P, urls)}</button></li>`)}</ol>` : ''}</div>`);
  fitScreen(box);
  $$('[data-vb]', box).forEach(t => t.onclick = () => { s.b = t.dataset.vb; s.i = 0; review(box, P, O); });
  $$('[data-vi]', box).forEach(t => t.onclick = () => { s.i = +t.dataset.vi; review(box, P, O); });
  const again = () => review(box, P, O);
  const on = (k, fn) => { const el = $(`[data-v="${k}"]`, box); if (el) el.onclick = () => fn(el); };
  // 최종 검수 승인(v4.75): 확인이 남은 항목이 있으면 한 번 더 묻는다. 승인 뒤 수정하면 승인이 풀린다
  on('ok', async () => {
    const bad = E.analyze(P, vid).filter(c => c.lv === 'bad');
    if (bad.length && !await confirmBox('확인이 남은 항목이 있어요', `${bad.slice(0, 3).map(c => c.t).join(' / ')}. 그래도 검토를 마칠까요?`, '검토 완료')) return;
    const patch = { stage: 'ready', reviewedAt: Date.now(), approved: { at: Date.now(), by: D.me(), vers: (P.vers || []).length } };
    await D.save(P.id, patch); Object.assign(P, patch); toast('검토를 마쳤어요. 이제 게시 준비를 할 수 있어요', 'good'); again();
  });
  // 영상: 서버 작업 시작·실패 장면만 다시·취소. 진행 중이면 5초마다 상태를 다시 읽는다(서버가 끊긴 장면을 스스로 복구)
  const mest = estimate(typeOf(P), null, set_);
  on('motion', el => confirmBox(vid ? '영상을 다시 만들까요?' : '영상을 만들까요?', `바뀐 장면만 새로 만들어요. 서버 계산·음성 최대 약 ${won(mest.render + mest.tts)}${mest.vid ? ` + AI 영상 최대 ${won(mest.vid)}` : ''}. 실제 매물 사진은 바꾸지 않고 움직임만 줘요.`, '만들기').then(async ok => { if (!ok) return; el.disabled = true; try { await D.runMotion({ action: 'start', pid: P.id, board: b.k, approvedWon: mest.vid + mest.tts }); s.i = -1; } catch (e) { toast(e.message, 'bad'); } again(); }));
  // 음성·자막·음악 바꾸기(v4.74): 고른 값만 저장하고 영상을 다시 만든다. 같은 문장의 음성과 바뀌지 않은 장면은 다시 쓰므로 추가 비용이 거의 없다
  on('audio', async el => {
    const g = k => $(`[data-a="${k}"]`, box)?.value, audio = { voice: g('voice') || 'auto', cap: g('cap'), music: g('music'), vol: +g('vol') || 1, sfx: $('[data-a="sfx"]', box)?.checked !== false };
    el.disabled = true;
    try { await D.save(P.id, { audio }); P.audio = audio; await D.runMotion({ action: 'start', pid: P.id, board: b.k, approvedWon: mest.vid + mest.tts }); s.i = -1; toast('바꾼 내용으로 다시 만들고 있어요', 'good'); } catch (e) { toast(e.message, 'bad'); }
    again();
  });
  $$('[data-rec]', box).forEach(inp => inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    if (!$('[data-recok]', box)?.checked) { inp.value = ''; return toast('본인 녹음이고 사용에 동의하는지 먼저 체크해 주세요', 'bad'); }
    try { await D.runMotion({ action: 'addAudio', kind: 'voice', pid: P.id, scene: inp.dataset.rec, consent: true, mime: f.type || 'audio/mpeg', b64: await b64Of(f) }); toast('녹음을 넣었어요. 영상 다시 만들기를 누르면 반영돼요', 'good'); } catch (e) { toast(e.message, 'bad'); }
    inp.value = '';
  });
  on('mretry', async el => { el.disabled = true; try { await D.runMotion({ action: 'retry', pid: P.id }); s.i = -1; } catch (e) { toast(e.message, 'bad'); } again(); });
  on('mcancel', async el => { el.disabled = true; try { await D.runMotion({ action: 'cancel', pid: P.id }); } catch (e) { toast(e.message, 'bad'); } again(); });
  if (mrun) { const h = location.hash; clearTimeout(st.timer); st.timer = setTimeout(async () => { if (location.hash !== h || !box.isConnected) return; await D.runMotion({ action: 'status', pid: P.id }).catch(() => {}); if (location.hash === h) review(box, P, O); }, 5000); }
  // 멈춘 작업 이어가기(v4.86): 서버 작업이 중간에 죽으면 상태가 '만드는 중'에 남는다. 화면을 다시 열었을 때 한 번 상태를 물어 서버가 이어서 만들게 한다
  else if (mine && RUN.includes(mj.status) && !(st.kicked ||= {})[`${P.id}:${mj.runId || ''}`]) { st.kicked[`${P.id}:${mj.runId || ''}`] = 1; const h = location.hash; D.runMotion({ action: 'status', pid: P.id }).then(() => { if (location.hash === h && box.isConnected) review(box, P, O); }).catch(() => {}); }
  if (b) bindEditor(box, { P, b, cur: s.i, info, mest, again });
  on('redo', async () => make(P, { box, set_, info: await info, redo: true, onDone: reload }));
  on('png', async () => { try { const a = document.createElement('a'); a.href = await png(b, x, P, urls); a.download = `${(P.plan.title || 'partners').slice(0, 20)}-${s.i + 1}.png`; a.click(); } catch { toast('이미지를 저장하지 못했어요', 'bad'); } });
  $$('[data-swap]', box).forEach(t => t.onclick = async () => {
    const k = t.dataset.swap;
    if (k === 'photo') { const ph = await listingPhotos(P.vid), i = ph.findIndex(p => p.id === x.asset?.mid); const n = ph[(i + 1) % ph.length]; if (n) x.asset = { src: 'listing', url: n.url, mid: n.id }; }
    if (k === 'graphic') x.asset = { src: 'graphic' };
    if (k === 'asset') { const lib = (await D.assets()).filter(a => a.reusable && a.id !== x.asset?.assetId && a.ratio === C.RATIO_OF[b.k]); if (!lib.length) return toast('보관함에 맞는 이미지가 없어요', 'bad'); x.asset = { src: 'asset', assetId: lib[0].id, path: lib[0].path }; }
    if (k === 'ai') {
      const I = await info, one = imgWon(1, set_?.imgModel || C.IMG_DEFAULT, I?.fx);
      if (!await confirmBox('AI 이미지를 새로 만들까요?', `약 ${won(one)}. 같은 장면에 다른 이미지를 만들어요.`, '만들기')) return;
      x.asset = { src: 'ai', ratio: C.RATIO_OF[b.k] }; x.imgP = `${x.imgP || x.shot || x.img || ''} (variation ${Date.now() % 97})`;
      await D.save(P.id, { plan: P.plan });
      t.disabled = true; t.textContent = '만드는 중';
      try { await D.runVisual({ pid: P.id, items: [{ id: x.id, ratio: x.asset.ratio, prompt: x.imgP, shot: x.shot || x.img || '' }], approvedWon: one + 5, look: { series: P.plan.title, ...(C.STYLE_SET[P.style] || {}) } }); await applyJob(P); }
      catch (e) { toast(e.message, 'bad'); x.asset = { src: 'graphic' }; }
    }
    P.plan.res = resources(P.plan); await D.save(P.id, { plan: P.plan }); again();
  });
}
function swapBtns(P, x) {
  const btn = (k, l, on = true) => html`<button type="button" class="btn" data-swap="${k}" ${on ? '' : 'disabled'}>${l}</button>`;
  return html`<div class="csv-swapb">${P.vid ? btn('photo', '다른 매물 사진') : ''}${btn('asset', '보관함 이미지')}${btn('graphic', '글자 그래픽')}${P.vid ? '' : btn('ai', 'AI 새 이미지')}</div>${P.vid ? html`<p class="muted small">매물 콘텐츠는 실제 사진만 써요. 사진 자체는 바꾸지 않아요.</p>` : ''}`;
}
async function urlsOf(P) {
  const o = {};
  await Promise.all((P.plan.boards || []).flatMap(b => [...b.scenes, ...b.pages]).map(async x => { const a = x.asset; if (!a) return; o[x.id] = a.url || (a.path ? await D.fileUrl(a.path).catch(() => '') : ''); }));
  return o;
}
// 한 장면·장 미리보기: 사진(덮기) 또는 스타일 색 그래픽 + 코드로 얹은 글자
function frame(b, x, P, urls, big = false) {
  const r = (C.RATIO_OF[b.k] || '9:16').replace(':', 'x'), u = urls[x.id], a = x.asset || {}, S = C.STYLE_SET[P.style] || {};
  const head = VIDEO(b.k) ? x.sub : x.head, sub = VIDEO(b.k) ? '' : x.sub;
  const price = P.car?.priceWas && P.car.price && ['cover', 'single', 'hook', 'ending'].includes(x.role);
  return html`<div class="csv-f csv-f--${r} csv-f--${P.style} ${big ? 'is-big' : ''}" ${u ? html`style="background-image:url('${u}')"` : ''}>
    ${big ? html`<span class="csv-tag">${{ listing: '실제 매물 사진', asset: '보관함', ai: a.path ? 'AI 생성 이미지' : 'AI 이미지 대기', graphic: '그래픽' }[a.src] || '그래픽'}</span>` : ''}
    ${!u && big ? html`<span class="csv-ph">${a.need || a.failed || x.shot || x.img || S.look || ''}</span>` : ''}
    ${price && big ? html`<span class="csv-price"><s>${num(P.car.priceWas)}만원</s><b>${num(P.car.price)}만원</b></span>` : ''}
    ${head ? html`<span class="csv-t ${VIDEO(b.k) ? 'csv-t--sub' : ''}"><b>${head}</b>${sub && big ? html`<small>${sub}</small>` : ''}</span>` : ''}</div>`;
}
// 이미지 장을 PNG로(글자를 코드로 정확하게 합성). 크기는 플랫폼 규격
async function png(b, x, P, urls) {
  const [w, h] = (C.FMT[b.outs?.[0]]?.px || '1080×1350').split('×').map(Number), c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), u = urls[x.id];
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
  if (u) { const im = await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = u; }); const k = Math.max(w / im.width, h / im.height); g.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k); }
  const gr = g.createLinearGradient(0, h * .45, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.78)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; const pad = w * .07;
  const wrap = (t, size, y, weight) => { g.font = `${weight} ${size}px Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`; const lines = []; let line = ''; for (const ch of String(t)) { if (g.measureText(line + ch).width > w - pad * 2) { lines.push(line); line = ch; } else line += ch; } lines.push(line); lines.forEach((l, i) => g.fillText(l, pad, y + i * size * 1.25)); return y + lines.length * size * 1.25; };
  let y = h * .72; y = wrap(x.head || x.sub || '', Math.round(w * .07), y, 700); if (x.head && x.sub) wrap(x.sub, Math.round(w * .036), y + w * .01, 500);
  if (P.car?.priceWas && P.car.price && ['cover', 'single'].includes(x.role)) { g.font = `700 ${Math.round(w * .06)}px Pretendard, sans-serif`; g.fillText(`${num(P.car.price)}만원`, pad, h * .14); }
  g.font = `600 ${Math.round(w * .026)}px Montserrat, sans-serif`; g.globalAlpha = .8; g.fillText('PARTNERS', pad, h - pad * .6);
  return c.toDataURL('image/png');
}
