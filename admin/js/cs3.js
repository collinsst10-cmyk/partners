// CONTENT STUDIO 3.0(v5.140) 화면. 서버: functions/lib/cs3/*(서버 함수 studio에 이어 붙음). 계획·현황: docs/CONTENT_STUDIO_3.md
// - AI CREATE 안: 시리즈(#/cs/series)·레퍼런스(#/cs/refs) — 위 탭 '새로 만들기 · 만드는 중 · 시리즈 · 레퍼런스'
// - CONTENT STUDIO 설정 안: 브랜드 킷(#/cs/brand)
// - 기존 화면에 붙는 칸: AI 설정 모델 관리(공급자 비교)·최신 모델·테스트(레이더·테스트 A~E), 장면 스튜디오 3단계(감독 점검·음성 길이)·5단계(QUALITY GATE·채널별 내보내기)
// 이 화면들의 동작은 모두 무료다. 유료 생성은 기존 MODEL ARENA(견적 → 승인)로만.
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { confirmBox, busy } from './ui.js';
import * as D from './cs-data.js';
import { call as call2, isDemo } from './cs2-api.js';

const W = n => n == null ? '-' : `${num(Math.round(n))}원`;
const err = e => toast(e.message, 'bad');
const tag = (t, tone = '') => html`<span class="s2-tag ${tone ? `s2-tag--${tone}` : ''}">${t}</span>`;
const call = (a, x = {}) => isDemo ? demo(a, x) : call2(a, x);
const TONE = { pass: 'ok', warn: 'warn', fail: 'bad', manual: 'off', done: 'ok', todo: 'off', info: 'mid' }, ST = { pass: '통과', warn: '주의', fail: '문제', manual: '미검증' };
const TIER_L = { LITE: 'LITE', PRO: 'PRO', ULTRA: 'ULTRA' };
const page = (box, h) => { box.classList.add('fit', 's2', 's3'); set(box, h); };

/* ---------- AI CREATE 위 탭 ---------- */
export const createTabs = cur => html`<nav class="s3-ctabs" aria-label="AI CREATE">${[['new', '새로 만들기', '#/cs/create'], ['wip', '만드는 중', '#/cs/create'], ['series', '시리즈', '#/cs/series'], ['refs', '레퍼런스', '#/cs/refs']].map(([k, l, h]) => html`<a href="${h}" data-ct="${k}" aria-current="${k === cur ? 'page' : 'false'}">${l}</a>`)}</nav>`;
export const bindTabs = box => $$('[data-ct]', box).forEach(a => a.addEventListener('click', () => { if (['new', 'wip'].includes(a.dataset.ct)) sessionStorage.setItem('csqTab', a.dataset.ct === 'wip' ? 'wip' : 'rec'); }));

/* ---------- 시리즈 ---------- */
const KIND_TYPE = { battle: 'battle', news: 'tesla_news', guide: 'guide', brand: 'brand', stock: 'guide' };
const CH = { youtube: 'YouTube 본편', shorts: 'Shorts', reels: 'Reels', igcard: '카드뉴스', web: '홈페이지', kakao: '카카오톡' };
export async function series(box, ctx, { nav }) {
  let R; try { R = await call('seriesList'); } catch (e) { return page(box, html`${nav('create', createTabs('series'))}<div class="nodata"><b>시리즈를 불러오지 못했습니다</b><p>${e.message}</p></div>`); }
  const sel = R.list.find(s => s.id === ctx.q.get('id')) || R.list[0];
  page(box, html`${nav('create', createTabs('series'))}<div class="fit__main s3-split">
    <ul class="s3-cards" aria-label="시리즈">${R.list.map(s => html`<li><a href="#/cs/series?id=${s.id}" aria-current="${s.id === sel?.id}"><b>${s.name}</b><small>${s.desc}</small><i>${s.goal}</i><em>${s.secs}초 · ${s.ratio} · ${TIER_L[s.tier] || s.tier}${s.real ? ' · 실촬영' : ''}</em></a></li>`)}
      <li><a href="#/cs/series?id=_new" aria-current="${ctx.q.get('id') === '_new'}" class="s3-add"><b>+ 새 시리즈</b></a></li></ul>
    <section class="s3-panel s2-scroll">${ctx.q.get('id') === '_new' ? seriesForm({ name: '', kind: 'guide', secs: 30, ratio: '9:16', tier: 'PRO', channels: ['shorts', 'reels'] }) : sel ? html`<div class="s3-next"><h2>${sel.name} 다음 편</h2>
        ${sel.real ? html`<p class="s2-note">실제 매물 시리즈예요. AI 영상·이미지 없이 실촬영으로 만들어요. 판매 관리에서 차량을 골라 시작해 주세요.</p><a class="btn btn--main" href="#/sales">판매 관리에서 차량 고르기</a>`
        : html`<div class="csq-in"><input id="s3topic" maxlength="120" placeholder="다음 편 소재(비우면 시리즈 기본)" aria-label="다음 편 소재"><button class="btn btn--main" type="button" id="s3next">다음 편 기획</button></div><div id="s3nextout"></div>`}</div>
      <details class="s2-more"><summary>시리즈 설정</summary>${seriesForm(sel)}</details>` : ''}</section></div>`);
  bindTabs(box);
  const f = $('#s3sf', box);
  if (f) f.onsubmit = e => { e.preventDefault(); const x = Object.fromEntries(new FormData(f)); x.channels = $$('[name=ch]:checked', f).map(i => i.value); delete x.ch; busy($('.btn--main', f), '저장 중', async () => { try { const r = await call('seriesSave', { ...x, secs: +x.secs, capWon: +x.capWon || 0 }); toast('시리즈를 저장했습니다', 'good'); location.hash = `#/cs/series?id=${r.id}`; } catch (x) { err(x); } }); };
  $('#s3del', box)?.addEventListener('click', async e => { if (await confirmBox('시리즈 삭제', '시리즈 설정만 지워요. 이미 만든 콘텐츠는 그대로예요.', '삭제', true)) busy(e.currentTarget, '', async () => { try { await call('seriesRemove', { id: sel.id }); location.hash = '#/cs/series'; } catch (x) { err(x); } }); });
  $('#s3next', box)?.addEventListener('click', e => busy(e.currentTarget, '이전 편 확인 중', async () => {
    try {
      const topic = $('#s3topic', box).value.trim(), r = await call('seriesNext', { id: sel.id, topic });
      set($('#s3nextout', box), html`${r.dup.length ? html`<p class="s2-warn">이전 편과 비슷해요: ${r.dup.map(d => `${d.title}(${Math.round(d.score * 100)}%)`).join(', ')}</p>` : ''}
        <dl class="s3-dl"><dt>소재</dt><dd>${r.brief.topic}</dd><dt>길이·화면</dt><dd>${r.brief.secs}초 · ${r.brief.ratio}</dd><dt>등급</dt><dd>${TIER_L[r.brief.tierP]}</dd><dt>감독에게 전달</dt><dd>${r.brief.seriesNote}</dd></dl>
        ${r.episodes.length ? html`<small class="muted">지난 편 ${r.episodes.length}개: ${r.episodes.slice(0, 3).map(e => e.title).join(' · ')}</small>` : html`<small class="muted">아직 이 시리즈로 만든 편이 없어요.</small>`}
        <div class="s2-row"><button class="btn btn--main" type="button" id="s3make">이 기획으로 만들기</button><small class="muted">제작 방식·예산을 고른 뒤 장면 스튜디오에서 스토리보드를 만들어요.</small></div>`);
      $('#s3make', box).onclick = ev => startFrom(ev.currentTarget, { type: KIND_TYPE[sel.kind] || 'guide', title: r.brief.topic }, { series: sel.id, seriesNote: r.brief.seriesNote, tier: r.brief.tierP });
    } catch (x) { err(x); }
  }));
}
const seriesForm = s => html`<form id="s3sf" class="s3-form"><input type="hidden" name="id" value="${s.id || ''}">
  <div class="s3-grid"><label class="f"><span>이름</span><input name="name" maxlength="40" value="${s.name}" required></label><label class="f"><span>목표</span><input name="goal" maxlength="60" value="${s.goal || ''}" placeholder="예: 신규 유입·구독"></label>
  <label class="f s3-wide"><span>설명</span><input name="desc" maxlength="120" value="${s.desc || ''}"></label>
  <label class="f"><span>종류</span><select name="kind">${[['guide', '가이드'], ['news', '뉴스'], ['battle', '배틀·애니메이션'], ['brand', '브랜드·이야기'], ['listing', '실제 매물(실촬영)']].map(([v, l]) => html`<option value="${v}" ${s.kind === v ? 'selected' : ''}>${l}</option>`)}</select></label>
  <label class="f"><span>제작 등급</span><select name="tier">${Object.keys(TIER_L).map(v => html`<option ${s.tier === v ? 'selected' : ''}>${v}</option>`)}</select></label>
  <label class="f"><span>길이(초)</span><input name="secs" type="number" min="10" max="180" value="${s.secs || 30}"></label><label class="f"><span>화면</span><select name="ratio">${['9:16', '16:9', '1:1', '4:5'].map(v => html`<option ${s.ratio === v ? 'selected' : ''}>${v}</option>`)}</select></label>
  <label class="f"><span>목표 고객</span><input name="audience" maxlength="80" value="${s.audience || ''}"></label><label class="f"><span>말투</span><input name="tone" maxlength="60" value="${s.tone || ''}"></label>
  <label class="f s3-wide"><span>캐릭터(시리즈 내내 유지)</span><input name="character" maxlength="200" value="${s.character || ''}" placeholder="예: 둥근 눈의 흰 SUV 캐릭터, 실제 브랜드 로고 없음"></label>
  <label class="f s3-wide"><span>세계관</span><input name="world" maxlength="200" value="${s.world || ''}"></label>
  <label class="f s3-wide"><span>마지막 행동 유도(CTA)</span><input name="cta" maxlength="80" value="${s.cta || ''}"></label>
  <label class="f"><span>1편 상한</span><span class="unit"><input name="capWon" inputmode="numeric" value="${s.capWon || ''}"><i>원</i></span></label></div>
  <fieldset class="s3-ch"><legend>게시 채널</legend>${Object.entries(CH).map(([k, l]) => html`<label><input type="checkbox" name="ch" value="${k}" ${(s.channels || []).includes(k) ? 'checked' : ''}><span>${l}</span></label>`)}</fieldset>
  <div class="s2-row"><button class="btn btn--main">저장</button>${s.id && !s.preset ? html`<button class="btn btn--text" type="button" id="s3del">삭제</button>` : ''}</div></form>`;
// 시리즈·레퍼런스에서 새 콘텐츠 시작: 기존 제작 방식 고르기(LITE·PRO·ULTRA) → 프로젝트 → 장면 스튜디오
async function startFrom(btn, r, studio) {
  busy(btn, '준비 중', async () => {
    try {
      const [{ createFrom }, { pickPlan }, set_] = await Promise.all([import('./cs-visual.js'), import('./cs-pick.js'), D.settings()]), info = await D.aiInfo().catch(() => null);
      const p = await pickPlan(r, set_, info); if (!p) return;
      const id = await createFrom(r, set_, p.tier || '');
      await D.save(id, { ...(studio.series ? { series: studio.series } : {}), studio: { ...(p.capWon ? { mode: p.mode, capWon: p.capWon, hq: p.hq } : {}), ...studio } });
      location.hash = p.studio ? `#/cs/studio?id=${id}` : `#/cs/create?id=${id}&go=1`;
    } catch (x) { err(x); }
  });
}

/* ---------- 레퍼런스 ---------- */
const LEVEL = { video: ['영상 측정', 'ok'], metadata: ['링크 정보만', 'warn'], manual: ['대표 메모', 'mid'] };
export async function refs(box, ctx, { nav }) {
  let R; try { R = await call('refList'); } catch (e) { return page(box, html`${nav('create', createTabs('refs'))}<div class="nodata"><b>불러오지 못했습니다</b><p>${e.message}</p></div>`); }
  const sel = R.list.find(r => r.id === ctx.q.get('id')) || null, N = R.notes || {};
  page(box, html`${nav('create', createTabs('refs'))}<div class="fit__main s3-split">
    <section class="s3-panel s2-scroll"><h2>참고 영상 추가</h2><p class="s2-note">직접 올린 영상은 컷·장면 길이·첫 3초·밝기·음량을 실제로 재요. 링크는 제목·채널 정보만 읽고 영상을 내려받지 않아요. 원본의 장면·대사·음악·캐릭터는 저장하지 않고 연출 리듬만 프리셋으로 남겨요.</p>
      <form id="s3rf" class="s3-form"><div class="s3-grid"><label class="f s3-wide"><span>이름</span><input name="name" maxlength="60" required placeholder="예: 신차 광고 리듬 참고"></label>
        <label class="f s3-wide"><span>YouTube 등 링크</span><input name="url" type="url" placeholder="https://"></label>
        <label class="f s3-wide"><span>또는 영상 파일(권한 있는 것만, 500MB까지)</span><input name="file" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm"></label>
        <label class="f s3-wide"><span>사용 권한</span><input name="rights" maxlength="120" placeholder="예: 직접 촬영 / 구매한 영상 / 공개 링크(메타데이터만)"></label></div>
        <div class="s2-row"><button class="btn btn--main">분석 추가</button><small class="muted">무료(외부 유료 호출 없음)</small></div></form></section>
    <section class="s3-panel s2-scroll">${sel ? refView(sel, N) : R.list.length ? html`<h2>참고 자료 ${R.list.length}개</h2><ul class="s2-list">${R.list.map(r => html`<li>${tag(...(LEVEL[r.level] || ['-']))}<a href="#/cs/refs?id=${r.id}"><b>${r.name}</b></a><small class="muted">${r.preset?.text?.slice(0, 60) || r.meta?.title || ''}</small></li>`)}</ul>` : html`<div class="nodata"><b>아직 참고 영상이 없어요</b><p>왼쪽에서 링크나 파일을 넣어 주세요.</p></div>`}</section></div>`);
  bindTabs(box);
  const f = $('#s3rf', box);
  f.onsubmit = e => { e.preventDefault(); busy($('.btn--main', f), '분석 중', async () => {
    try {
      const file = f.elements.file.files?.[0]; let path = '';
      if (file) { if (file.size > 500 * 1024 * 1024) return toast('500MB까지 올릴 수 있어요', 'bad'); if (isDemo) path = 'content/refs/raw/rdemo0001.mp4'; else { const ext = (file.name.split('.').pop() || 'mp4').toLowerCase(); path = `content/refs/raw/r${Math.random().toString(36).slice(2, 12).replace(/[^a-z0-9]/g, '0')}.${['mp4', 'mov', 'm4v', 'webm'].includes(ext) ? ext : 'mp4'}`; await uploadRef(path, file); } }
      const r = await call('refAdd', { name: f.elements.name.value, url: file ? '' : f.elements.url.value.trim(), path, rights: f.elements.rights.value });
      toast(r.level === 'video' ? '영상을 측정했습니다' : '링크 정보를 저장했습니다(영상 분석 아님)', 'good'); location.hash = `#/cs/refs?id=${r.id}`;
    } catch (x) { err(x); }
  }); };
  if (sel) {
    $('#s3rn', box)?.addEventListener('submit', e => { e.preventDefault(); const fm = e.currentTarget; busy($('.btn--main', fm), '저장 중', async () => { try { await call('refNote', { id: sel.id, notes: Object.fromEntries(new FormData(fm)) }); toast('메모를 저장했습니다', 'good'); dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } }); });
    $('#s3rdel', box)?.addEventListener('click', async e => { if (await confirmBox('참고 자료 삭제', '분석 기록과 프리셋을 지워요.', '삭제', true)) busy(e.currentTarget, '', async () => { try { await call('refRemove', { id: sel.id }); location.hash = '#/cs/refs'; } catch (x) { err(x); } }); });
    $('#s3ruse', box)?.addEventListener('click', e => startFrom(e.currentTarget, { type: 'guide', title: $('#s3rtopic', box).value.trim() || `${sel.name} 스타일 새 영상` }, { preset: sel.preset?.text || '', presetFrom: sel.id }));
  }
}
async function uploadRef(path, file) {
  const { SDK, getApp } = await import('../../js/core/firebase.js'), m = await import(SDK + 'firebase-storage.js'), st = m.getStorage(await getApp());
  await m.uploadBytes(m.ref(st, path), file, { contentType: file.type || 'video/mp4' });
}
const refView = (r, N) => { const m = r.m || {}; return html`<div class="s3-refh"><h2>${r.name}</h2>${tag(...(LEVEL[r.level] || ['-']))}</div>
  ${r.meta ? html`<p class="s2-meta">${r.meta.title} · ${r.meta.author}</p>` : ''}${r.level === 'metadata' ? html`<p class="s2-note">링크만으로는 영상을 분석하지 않아요. 아래는 대표가 보고 적는 메모예요.</p>` : ''}
  ${r.level === 'video' ? html`<dl class="s3-nums">${[['길이', `${m.dur}초`], ['장면 수', m.shots], ['평균 장면', `${m.avgShot}초`], ['분당 컷', m.cutsPerMin], ['첫 3초 컷', m.hookCuts], ['밝기', m.tone || '-'], ['음량', m.lufs != null ? `${m.lufs} LUFS` : '-']].map(([a, b]) => html`<div><dt>${a}</dt><dd>${b ?? '-'}</dd></div>`)}</dl>` : ''}
  <form id="s3rn" class="s3-form"><details class="s2-more" ${r.level !== 'video' ? 'open' : ''}><summary>대표가 본 연출 메모</summary><div class="s3-grid">${Object.entries(N).map(([k, l]) => html`<label class="f"><span>${l}</span><input name="${k}" maxlength="200" value="${r.notes?.[k] || ''}"></label>`)}</div><div class="s2-row"><button class="btn btn--main">메모 저장</button></div></details></form>
  <section class="s3-preset"><h3>스타일 프리셋</h3><p>${r.preset?.text || '아직 프리셋에 쓸 값이 없어요.'}</p><div class="csq-in"><input id="s3rtopic" maxlength="120" placeholder="이 스타일로 만들 소재" aria-label="소재"><button class="btn btn--main" type="button" id="s3ruse" ${r.preset?.text ? '' : 'disabled'}>이 스타일로 기획</button></div></section>
  <div class="s2-row"><button class="btn btn--text" type="button" id="s3rdel">삭제</button></div>`; };

/* ---------- 브랜드 킷(설정 안) ---------- */
export async function brand(box, ctx, { nav }) {
  let R; try { R = await call('brandGet'); } catch (e) { return page(box, html`${nav('settings')}<div class="nodata"><b>불러오지 못했습니다</b><p>${e.message}</p></div>`); }
  const b = R.brand, L = R.links;
  page(box, html`${nav('settings', html`<a class="btn" href="#/cs/settings">설정으로</a><button class="btn btn--main" form="s3bk">브랜드 저장</button>`)}<div class="fit__main s2-scroll s3-snap"><form id="s3bk" class="s3-snapf"><div class="s2-cols s3-eq">
    <section class="s2-sec"><h2>색·글꼴·자막</h2><div class="s3-colors">${Object.entries({ primary: '기본(검정)', paper: '바탕(흰색)', charcoal: '차콜', accent: '포인트' }).map(([k, l]) => html`<label><input type="color" name="c_${k}" value="${b.colors[k]}"><span>${l}</span></label>`)}</div>
      <div class="s3-grid"><label class="f"><span>제목 글꼴</span><input name="f_title" value="${b.fonts.title}"></label><label class="f"><span>보조 글꼴</span><input name="f_label" value="${b.fonts.label}"></label>
      <label class="f"><span>자막 크기</span><input name="cap_size" type="number" min="36" max="96" value="${b.caption.size}"></label><label class="f"><span>자막 위치</span><select name="cap_pos">${[['lower', '아래'], ['middle', '가운데'], ['upper', '위']].map(([v, l]) => html`<option value="${v}" ${b.caption.pos === v ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label class="f"><span>자막 바탕</span><select name="cap_box">${[['none', '없음'], ['shadow', '그림자'], ['bar', '띠']].map(([v, l]) => html`<option value="${v}" ${b.caption.box === v ? 'selected' : ''}>${l}</option>`)}</select></label><label class="f"><span>한 줄 글자</span><input name="cap_max" type="number" min="10" max="30" value="${b.caption.maxChars}"></label></div>
      <p class="s2-note">기본 방향: 블랙·화이트·차콜, 포인트 색은 절제해서. 과한 로고·효과·홍보 문구는 쓰지 않아요.</p></section>
    <section class="s2-sec"><h2>로고·말투·CTA</h2><div class="s3-grid"><label class="f"><span>로고 위치</span><select name="lg_pos">${[['tr', '오른쪽 위'], ['tl', '왼쪽 위'], ['br', '오른쪽 아래'], ['bl', '왼쪽 아래']].map(([v, l]) => html`<option value="${v}" ${b.logo.pos === v ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label class="f"><span>로고 보이기</span><select name="lg_when">${[['end', '마지막 장면만'], ['always', '계속'], ['none', '안 보이기']].map(([v, l]) => html`<option value="${v}" ${b.logo.when === v ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label class="f s3-wide"><span>말투</span><input name="tone" maxlength="80" value="${b.tone}"></label>${Object.entries({ youtube: 'YouTube CTA', instagram: 'Instagram CTA', web: '홈페이지 CTA', kakao: '카카오톡 CTA' }).map(([k, l]) => html`<label class="f"><span>${l}</span><input name="cta_${k}" maxlength="80" value="${b.cta[k]}"></label>`)}</div>
      <h3 class="s3-h3">연결 정보 <small class="muted">업체 정보에서 가져와요(여기서 입력하지 않음)</small></h3><dl class="s3-dl"><dt>상담 전화</dt><dd>${L.phone || '미입력'}</dd><dt>카카오톡</dt><dd>${L.kakao || '미입력'}</dd><dt>YouTube</dt><dd>${L.youtube || '미입력'}</dd><dt>Instagram</dt><dd>${L.instagram || '미입력'}</dd></dl><a class="btn btn--text" href="#/settings/company">업체 정보 고치기</a></section></div>
    <section class="s2-sec"><h2>브랜드 자산</h2><p class="s2-note">로고·캐릭터·인트로·아웃트로·효과음·썸네일 틀은 출처와 사용 범위를 확인한 것만 자동으로 써요. 지금 버전 v${b.v}. 프로젝트마다 만들 때의 버전을 남겨요.</p>
      ${b.assets.length ? html`<ul class="s2-list">${b.assets.map(a => html`<li>${tag(R.assets[a.kind])}<b>${a.name}</b><small class="muted">${a.rights.src || '출처 미입력'} · ${R.scopes[a.rights.scope]}</small>${a.rights.ok ? tag('사용 가능', 'ok') : tag('권리 미확인', 'warn')}</li>`)}</ul>` : html`<p class="muted small">등록된 자산이 없어요. 파일 등록은 다음 단계예요(지금은 기존 음악 등록과 로고 설정을 씁니다).</p>`}</section></form></div>`);
  const f = $('#s3bk', box); snapPages($('.s3-snap', box));
  f.onsubmit = e => { e.preventDefault(); const v = k => f.elements[k].value; busy($('[form=s3bk]', box), '저장 중', async () => { try {
    await call('brandSave', { brand: { ...b, colors: { primary: v('c_primary'), paper: v('c_paper'), charcoal: v('c_charcoal'), accent: v('c_accent') }, fonts: { title: v('f_title'), label: v('f_label') }, caption: { ...b.caption, size: +v('cap_size'), pos: v('cap_pos'), box: v('cap_box'), maxChars: +v('cap_max') }, logo: { ...b.logo, pos: v('lg_pos'), when: v('lg_when') }, tone: v('tone'), cta: Object.fromEntries(['youtube', 'instagram', 'web', 'kakao'].map(k => [k, v(`cta_${k}`)])) } });
    toast('브랜드를 저장했습니다', 'good'); dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } }); };
}

/* ---------- AI 설정 › 모델 관리: 공급자 비교 ---------- */
export async function offersBox(host) {
  if (!host) return;
  let F; try { F = (await call('offers', {})).families || []; } catch (e) { return set(host, html`<p class="s2-warn">${e.message}</p>`); }
  if (!F.length) return set(host, '');
  set(host, html`<section class="s2-sec s3-off"><h2>같은 모델, 공급자별 비용 비교</h2><p class="s2-note">같은 모델 버전·생성 방식·해상도에서만 나란히 봐요. 조건을 확인 못 한 곳은 '조건 미확인'으로 비교에서 빠지고, 단가를 확인 못 한 곳은 계산하지 않아요(자동 결제 안 함).</p>
    <div class="s3-offq"><select class="inp" id="s3fam" aria-label="모델">${F.map(f => html`<option value="${f.family}">${f.family} · ${f.providers.length}곳</option>`)}</select><select class="inp" id="s3gen" aria-label="생성 방식"></select><select class="inp" id="s3res" aria-label="해상도"></select>
      <select class="inp" id="s3mode" aria-label="추천 기준"><option value="eco">절약: 같은 품질이면 싼 곳</option><option value="quality">품질: 검증된 곳 먼저</option></select><button class="btn" type="button" id="s3cmp">비교</button></div><div id="s3offout"></div></section>`);
  const GEN = { t2v: '글→영상', i2v: '이미지→영상', r2v: '참고 자료→영상', mt: '동작 옮기기' };
  const fill = () => { const f = F.find(x => x.family === $('#s3fam', host).value); $('#s3gen', host).innerHTML = ['<option value="">방식 상관없이</option>', ...f.gens.map(g => `<option value="${g}">${GEN[g] || g}</option>`)].join(''); $('#s3res', host).innerHTML = f.res.map(r => `<option${r === '1080p' ? ' selected' : ''}>${r}</option>`).join(''); };
  $('#s3fam', host).onchange = fill; fill();
  $('#s3cmp', host).onclick = e => busy(e.currentTarget, '', async () => { try {
    const c = await call('offers', { family: $('#s3fam', host).value, gen: $('#s3gen', host).value, res: $('#s3res', host).value, mode: $('#s3mode', host).value });
    set($('#s3offout', host), html`<p class="s2-meta"><b>추천: ${c.rows.find(r => r.key === c.best)?.label || '없음'}</b> · ${c.reason} · 환율 ${num(c.fx)}원</p>
      <table class="tbl s2-tbl"><thead><tr><th>공급자</th><th>1초</th><th>5초</th><th>10초</th><th>30초</th><th>최소 과금</th><th>재생성 포함 30초</th><th>실제 기록</th><th>지금</th></tr></thead><tbody>${c.rows.map(r => html`<tr class="${r.same ? '' : 's3-dim'}">
        <td><b>${r.label}</b><small class="muted">${r.api}${r.preview ? ' · Preview' : ''}${r.native ? ` · ${r.native === 'draft' ? '초안' : '네이티브'}` : ''}</small>${r.same ? '' : html`<small class="s2-why">${r.why}</small>`}</td>
        <td>${r.perSec ? html`$${r.perSec.usd}` : r.priceRef ? html`<small>표시 $${r.priceRef.usd}<br>해상도 미확인</small>` : '미확인'}</td>${[5, 10, 30].map(s => html`<td>${r.cost[s]?.won ? html`${W(r.cost[s].won)}${r.cost[s].split ? html`<small>${r.cost[s].why}</small>` : r.cost[s].min ? html`<small>최소 과금</small>` : ''}` : r.cost[s]?.why ? html`<small>${r.cost[s].why}</small>` : '-'}</td>`)}
        <td>${r.min ? `${r.min.credits} credits` : r.minSecs ? `${r.minSecs}초부터` : '-'}</td><td>${r.regen30 ? W(r.regen30) : html`<small class="muted">기록 없음</small>`}</td>
        <td>${r.ev.runs ? html`<small>생성 ${r.ev.runs}회 · 성공 ${r.ev.ok}%${r.ev.ms ? ` · 평균 ${Math.round(r.ev.ms / 1000)}초` : ''}${r.perAdopted ? ` · 채택당 ${W(r.perAdopted)}` : ''}</small>` : html`<small class="muted">없음</small>`}</td>
        <td>${r.runnable ? tag('사용 가능', 'ok') : html`<small class="s2-why">${r.noAdapter ? '연결 전(비교용)' : r.runWhy}</small>`}${r.src ? html` <a href="${r.src}" target="_blank" rel="noopener" class="s3-src">출처 ${r.checked}</a>` : ''}</td></tr>`)}</tbody></table>`);
  } catch (x) { err(x); } });
}
// 모델 상태 '활성' 선택: 테스트 기록이 없으면 대표에게 한 번 더 묻는다
export async function setState(key, state) {
  try { return await call2('model', { key, state }); }
  catch (e) {
    if (state !== 'active' || !/테스트 생성/.test(e.message)) throw e;
    if (!(await confirmBox('검증 없이 운영에 쓸까요?', '이 모델은 아직 실제 생성 기록이 없어요. 테스트 상태로 먼저 1번 만들어 보는 것을 권해요. 그래도 켜면 대표가 직접 확인했다고 기록해요.', '검증 없이 켜기', true))) throw new Error('취소했습니다');
    return call2('model', { key, state, force: true });
  }
}

/* ---------- AI 설정 › 최신 모델·테스트: 레지스트리 변경·수동 등록·테스트 A~E ---------- */
export async function radarBox(host, S) {
  if (!host) return;
  const R = (S.radar || []).filter(r => r.id !== '_snap'), K = { new: ['새 모델', 'ok'], price: ['단가 변경', 'warn'], version: ['버전·지원 변경', 'warn'], gone: ['목록에서 사라짐', 'bad'], error: ['확인 실패', 'warn'] };
  let T = []; try { T = (await call('tests')).tests || []; } catch { /* 테스트 견적 없음 */ }
  set(host, html`<div class="s2-cols"><section class="s2-sec"><h2>모델 변경 기록 <small class="muted">${R.filter(r => !r.seen).length ? `새 알림 ${R.filter(r => !r.seen).length}` : ''}</small></h2>
      <p class="s2-note">코드에 등록된 공식 확인 값(단가·버전·API ID)을 지난 확인 때와 비교해요. 바뀐 모델은 자동으로 켜거나 교체하지 않아요.</p>
      ${R.length ? html`<ul class="s2-list">${R.slice(0, 20).map(r => html`<li>${tag(...(K[r.kind] || [r.manual ? '수동 등록' : r.kind, 'mid']))}<b>${r.name}</b><small class="muted">${r.provider}${r.before?.price ? ` · ${r.before.price} → ${r.after.price}` : ''}${r.manual ? ` · 검토 대기 · <a href="${r.src}" target="_blank" rel="noopener">출처</a>` : ''}</small></li>`)}</ul>` : html`<p class="muted small">기록이 없어요.</p>`}
      <div class="s2-row"><button class="btn" type="button" id="s3scan">지금 비교</button>${R.some(r => !r.seen) ? html`<button class="btn btn--text" type="button" id="s3seen">모두 읽음</button>` : ''}</div>
      <details class="s2-more"><summary>목록 API가 없는 공급자 모델 직접 기록</summary><form id="s3man" class="s3-form"><div class="s3-grid"><label class="f"><span>공급자</span><input name="provider" required placeholder="예: kling"></label><label class="f"><span>모델 이름</span><input name="name" required></label><label class="f"><span>API ID</span><input name="api"></label><label class="f"><span>단가(USD/초, 선택)</span><input name="usd" inputmode="decimal"></label><label class="f s3-wide"><span>공식 출처</span><input name="src" type="url" required placeholder="https://"></label></div><div class="s2-row"><button class="btn btn--main">기록</button><small class="muted">기록만 해요. 실제로 쓰려면 연결 코드와 배포가 필요해요.</small></div></form></details></section>
    <section class="s2-sec"><h2>실제 비교 테스트 준비</h2><p class="s2-note">비용 없이 테스트 프로젝트만 만들어요. 생성은 장면 스튜디오에서 견적을 보고 대표가 승인해야 시작돼요. 금액은 공식 단가 × 길이(재생성 제외).</p>
      <ul class="s3-tests">${T.map(x => html`<li><div><b>${x.name}</b><small class="muted">${x.what}</small></div><div class="s3-tq">${x.kind === 'voice' ? html`<span>성우 ${x.rows.length}곳 · 쓸 수 있는 곳 모두 ${W(x.sumWon)}</span>` : html`<span>AI 장면 ${x.scenes}개 · ${x.secs}초 · ${x.res} ${x.ratio}</span><span>${x.maxWon != null ? `모델 1개 최대 ${W(x.maxWon)}${x.top3Won ? ` · 3개 비교 ${W(x.top3Won)}` : ''}` : `쓸 수 있는 모델 없음(${x.rows.filter(r => r.won != null).length}개는 단가 확인)`}</span>`}
        ${x.kind !== 'voice' ? html`<button class="btn" type="button" data-test="${x.k}">테스트 프로젝트 만들기</button>` : html`<a class="btn btn--text" href="#/cs/ai?t=voice">음성 설정</a>`}</div>
        ${x.rows?.length ? html`<details class="s2-more"><summary>모델별 견적 ${x.rows.length}개</summary><ul class="s2-list">${x.rows.slice(0, 12).map(r => html`<li>${r.usable ? tag('사용 가능', 'ok') : tag('대기', 'off')}<b>${r.label}</b><small class="muted">${r.won != null ? W(r.won) : '단가 미확인'}${r.bad ? ` · ${r.bad}` : ''}${r.why ? ` · ${r.why}` : ''}</small></li>`)}</ul></details>` : ''}</li>`)}</ul></section></div>`);
  $('#s3scan', host).onclick = e => busy(e.currentTarget, '비교 중', async () => { try { const r = await call('radarScan'); toast(r.first ? '처음 기준을 저장했어요' : `바뀐 것 ${r.changes}개`, 'good'); dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } });
  $('#s3seen', host)?.addEventListener('click', e => busy(e.currentTarget, '', async () => { try { await call('radarSeen', { ids: R.map(r => r.id) }); dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } }));
  $('#s3man', host).onsubmit = e => { e.preventDefault(); const f = e.currentTarget; busy($('.btn--main', f), '', async () => { try { await call('radarManual', Object.fromEntries(new FormData(f))); toast('기록했습니다', 'good'); dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } }); };
  $$('[data-test]', host).forEach(b => b.onclick = () => busy(b, '만드는 중', async () => { try { const r = await call('testSetup', { k: b.dataset.test }); toast('테스트 프로젝트를 만들었어요(생성 전)', 'good'); location.hash = `#/cs/studio?id=${r.id}&step=4`; } catch (x) { err(x); } }));
}

/* ---------- 장면 스튜디오 3단계: 등급 과정·감독 점검·음성 길이 ---------- */
export async function boardBox(host, pid, sceneId) {
  if (!host) return;
  let T, C, L; try { [T, C, L] = await Promise.all([call('tier', { pid }), call('directCheck', { pid }), call('timeline', { pid })]); } catch (e) { return set(host, html`<p class="s2-warn">${e.message}</p>`); }
  const mine = C.warns.filter(w => !w.id || w.id === sceneId), car = C.car.find(c => c.id === sceneId);
  set(host, html`<details class="s2-more s3-box" ${C.fails ? 'open' : ''}><summary>${T.label} 과정 ${T.items.filter(i => i.state === 'done').length}/${T.items.length} · 감독 점검 ${C.fails ? html`<b class="s3-bad">문제 ${C.fails}</b>` : `주의 ${C.warns.length}`}</summary>
    <ol class="s3-steps">${T.items.map(i => html`<li>${tag(i.state === 'done' ? '완료' : '할 일', TONE[i.state])}${i.label}</li>`)}</ol>
    ${mine.length ? html`<ul class="s2-list">${mine.map(w => html`<li>${tag(w.lv === 'fail' ? '문제' : w.lv === 'warn' ? '주의' : '참고', w.lv === 'fail' ? 'bad' : w.lv === 'warn' ? 'warn' : 'mid')}<span>${w.msg}</span></li>`)}</ul>` : html`<p class="muted small">이 장면에는 점검할 것이 없어요.</p>`}
    ${car ? html`<h3 class="s3-h3">자동차 검수(사람 확인)</h3><ul class="s3-car">${car.items.map(i => html`<li><span>${i.label}</span><select class="inp" data-car="${i.k}" aria-label="${i.label}">${[['manual', '미검증'], ['pass', '통과'], ['fail', '문제']].map(([v, l]) => html`<option value="${v}" ${i.state === v ? 'selected' : ''}>${l}</option>`)}</select></li>`)}</ul>` : ''}</details>
    <div class="s3-tl ${L.needConfirm ? 's3-tl--over' : ''}"><span>음성 기준 길이</span><b>${L.noVoice ? '음성 만들기 전' : `${L.total}초`}</b><small>${L.target ? `목표 ${L.target}초` : ''}${L.cps ? ` · 초당 ${L.cps}자` : ''}</small>
      ${L.needConfirm ? html`<p class="s2-warn">${L.note}</p>${L.cut.length ? html`<ul class="s2-list">${L.cut.map(c => html`<li><b>${c.title || c.id}</b><small class="muted">약 ${c.chars}자 줄이기(${c.now}자 → ${Math.max(0, c.now - c.chars)}자)</small></li>`)}</ul>` : ''}<div class="s2-row"><button class="btn btn--main" type="button" data-tl="shorten">대본 줄이기</button><button class="btn" type="button" data-tl="accept">늘어난 길이로 진행</button></div>` : ''}</div>`);
  $$('[data-car]', host).forEach(s => s.onchange = () => call('carMark', { pid, id: sceneId, k: s.dataset.car, state: s.value }).then(() => toast('기록했습니다', 'good')).catch(err));
  $$('[data-tl]', host).forEach(b => b.onclick = () => busy(b, '', async () => { try { await call('timeline', { pid, choice: b.dataset.tl }); toast(b.dataset.tl === 'accept' ? '목표 길이를 바꿨어요' : '줄일 장면을 표시했어요. 그 장면 대사를 줄인 뒤 음성만 다시 만들어 주세요', 'good'); boardBox(host, pid, sceneId); } catch (x) { err(x); } }));
}

/* ---------- 장면 스튜디오 5단계: QUALITY GATE + 채널별 내보내기 ---------- */
export async function gateBox(host, pid) {
  if (!host) return;
  let G, E; try { [G, E] = await Promise.all([call('gate', { pid }), call('exportPlan', { pid, channels: ['shorts', 'reels', 'youtube', 'web'] })]); } catch (e) { return set(host, html`<p class="s2-warn">${e.message}</p>`); }
  const TONES = { fix: 'bad', review: 'warn', ready: 'ok', approved: 'ok' }, BY = { tech: '측정', rule: '규칙', ai: 'AI 평가', owner: '대표', admin: '관리자', '': '' };
  set(host, html`<section class="s3-gate"><div class="s3-gate__h"><h2>QUALITY GATE</h2>${tag(G.label, TONES[G.state])}<small class="muted">확인 ${G.checked}/${G.total} · 미검증 ${G.manual}</small></div>
    ${Object.entries(G.groups_).map(([g, l]) => html`<details class="s2-more" ${G.groups[g].some(x => x.state === 'fail') ? 'open' : ''}><summary>${l} ${G.groups[g].filter(x => x.state === 'fail').length ? html`<b class="s3-bad">문제 ${G.groups[g].filter(x => x.state === 'fail').length}</b>` : ''}</summary>
      <ul class="s3-gl">${G.groups[g].map(x => html`<li>${tag(ST[x.state] || x.state, TONE[x.state])}<b>${x.label}</b><small class="muted">${[BY[x.by], x.note].filter(Boolean).join(' · ')}</small>${g !== 'tech' && !x.k.startsWith('qc_') ? html`<select class="inp" data-gm="${g}.${x.k}" aria-label="${x.label}">${[['manual', '미검증'], ['pass', '통과'], ['warn', '주의'], ['fail', '문제']].map(([v, t]) => html`<option value="${v}" ${x.state === v ? 'selected' : ''}>${t}</option>`)}</select>` : ''}</li>`)}</ul></details>`)}
    <p class="s2-note s3-gnote">측정값·규칙·AI 평가·대표 확인을 따로 적어요. 문제가 하나라도 있으면 점수와 관계없이 게시할 수 없고, 대표 승인 전에는 게시하지 않아요.</p></section>`);
  // 채널별 내보내기는 최종 승인 버튼 아래(패널 맨 끝)에
  const pan = host.closest('.s2-panel') || host.parentElement; pan.querySelector(':scope > .s3-exw')?.remove();
  const ex = document.createElement('div'); ex.className = 's3-exw'; pan.append(ex);
  set(ex, html`<section class="s3-exp"><h2>채널별 내보내기</h2><ul class="s3-exl">${E.plan.map(p => html`<li><b>${p.label}</b><span>${p.ratio} · ${p.size}</span><small class="muted">${[p.lenWarn, p.check ? `피사체 위치 확인 ${p.check}장면(중앙 자르기 위험)` : '', p.regen ? `새로 만들어야 하는 장면 ${p.regen}개(추가 비용, 견적 후 승인)` : '', p.cta ? `CTA: ${p.cta}` : ''].filter(Boolean).join(' · ') || '바로 맞출 수 있어요'}</small><code>${p.link}</code></li>`)}</ul>
      <p class="s2-note">게시는 기존 게시 일정(채널 연결)에서 대표 승인 후에만 해요. 채널별 영상 다시 맞추기(자르기·자막 위치)는 렌더 연결 전이라 아직 자동으로 만들지 않아요.</p><a class="btn" href="#/cs/publish">게시 일정</a></section>`);
  // 기존 검수 목록(기술·AI 항목)은 위 네 묶음에 들어 있으니 숨기고, 점수 바로 아래로 옮긴다. 대표 확인·최종 승인은 그대로
  const qc = $('#s2qc'); if (qc && host.parentElement) { $$('.s2-qc', qc).forEach(x => { if (!$$('[data-ow]', x).length) x.hidden = true; }); const sc = $('.s2-score', qc); if (sc && !qc.contains(host)) sc.after(host); }
  $$('[data-gm]', host).forEach(s => s.onchange = () => { const [g, k] = s.dataset.gm.split('.'); call('gate', { pid, mark: { g, k, state: s.value } }).then(() => gateBox(host, pid)).catch(err); });
}

/* ---------- 예시 미리보기(?demo=1): 서버를 부르지 않는 예시 자료(실제 기록 아님) ---------- */
const DS = [['battle', 'TESLA BATTLE', '차량 대결·애니메이션', '신규 유입·구독', 'battle', 30, '9:16', 'PRO'], ['news', 'TESLA NEWS', '테슬라 뉴스·기술 동향', '반복 방문', 'news', 45, '9:16', 'LITE'], ['guide', 'TESLA GUIDE', '구매 요령·관리법·옵션 설명', '전문성·상담 유도', 'guide', 45, '9:16', 'PRO'], ['check', 'CHECK PARTNERS', '대표 직접 점검·실촬영', '신뢰 형성', 'listing', 60, '9:16', 'LITE'], ['story', 'TESLA STORY', '흥미로운 테슬라 이야기', '시청 지속·구독', 'brand', 60, '16:9', 'ULTRA'], ['pick', 'PARTNERS PICK', '실제 추천 매물', '매물 조회·상담 전환', 'listing', 30, '9:16', 'LITE']]
  .map(([id, name, desc, goal, kind, secs, ratio, tier]) => ({ id, name, desc, goal, kind, secs, ratio, tier, real: kind === 'listing', channels: ['shorts', 'reels'], preset: true }));
const DREF = [{ id: 'rf1', name: '신차 광고 리듬(예시)', level: 'video', m: { dur: 30, shots: 14, avgShot: 2.1, cutsPerMin: 26, hookCuts: 2, tone: '어두운 톤', lufs: -14.2 }, notes: { hook: '어둠 속 헤드라이트가 켜지며 시작' }, preset: { text: '평균 장면 2.1초(빠른 컷), 분당 컷 26회. 첫 3초에 컷 2번. 어두운 톤. 첫 3초 Hook: 어둠 속 헤드라이트가 켜지며 시작' } }];
async function demo(a, x) {
  await new Promise(r => setTimeout(r, 100));
  if (a === 'seriesList') return { list: DS };
  if (a === 'seriesNext') { const s = DS.find(d => d.id === x.id); return { brief: { topic: x.topic || `${s.name} 1편`, secs: s.secs, ratio: s.ratio, tierP: s.tier, seriesNote: `시리즈 ${s.name}(${s.desc}) 1편. 마지막 행동 유도: 실제 매물 보기` }, dup: [], episodes: [] }; }
  if (a === 'refList') return { list: DREF, notes: { hook: '첫 3초 Hook', arc: '구성·감정선', camera: '카메라 구도·이동', lens: '렌즈·피사체 배치', color: '색감·조명', voice: '내레이션 속도', sound: '효과음·음악 타이밍', caption: '자막 크기·위치·리듬', engage: '시청자 참여 유도', cta: 'CTA 구성' } };
  if (a === 'refAdd') return { id: 'rf1', level: x.path ? 'video' : 'metadata' };
  if (a === 'brandGet') return { brand: { colors: { primary: '#111111', paper: '#ffffff', charcoal: '#2b2b2b', accent: '#c8a75a' }, fonts: { title: 'Pretendard', label: 'Montserrat' }, caption: { size: 60, pos: 'lower', box: 'none', weight: 700, maxChars: 18 }, logo: { pos: 'tr', size: 7, opacity: 0.8, when: 'end' }, tone: '테슬라 전문가가 차분하게 설명하는 말투', cta: { youtube: '설명란 링크에서 실제 매물 보기', instagram: '프로필 링크에서 상담', web: '', kakao: '' }, assets: [], v: 0 }, links: { phone: '010-0000-0000(예시)', kakao: '', youtube: '', instagram: '' }, assets: { logo: '공식 로고' }, scopes: { all: '모든 채널' } };
  if (a === 'offers' && !x.family) return { families: [{ family: 'seedance-2.5', providers: ['fal', 'higgsfield', 'runway', 'byteplus'], gens: ['r2v'], res: ['480p', '720p', '1080p', '4k'] }, { family: 'kling-4.5-preview', providers: ['fal', 'higgsfield', 'runway'], gens: ['i2v', 't2v'], res: ['480p', '1080p'] }] };
  if (a === 'offers') { const r = (key, label, usd, same, why = '', o = {}) => ({ key, label, api: key.split(':')[1], same, why, perSec: usd ? { usd } : null, cost: Object.fromEntries([5, 10, 30].map(s => [s, usd && same ? { won: Math.ceil(usd * s * 1450) } : null])), ev: { runs: 0 }, runnable: !!o.run, runWhy: o.run ? '' : '키 미등록', noAdapter: !!o.na, src: '#', checked: '2026-12-19', ...o });
    return { best: 'fal:a', reason: '같은 조건에서 가장 경제적', fx: 1450, rows: [r('fal:a', 'Kling 4.5 Preview (fal.ai)', 0.197, true, '', { run: true }), r('higgsfield:b', 'Kling 4.5 Preview (Higgsfield)', 0.197, true), r('runway:c', 'Kling 4.5 (Runway)', 0.246, false, '생성 방식 미확인', { na: true })] }; }
  if (a === 'tests') return { tests: [['A', 'TEST A · 실사 자동차 광고', '흰색 전기 SUV · 검은 스튜디오 · 헤드라이트 점등', 13], ['B', 'TEST B · 자동차 액션', '두 차량 주행 · 차선·바퀴·물리', 12], ['C', 'TEST C · 차 배틀 애니메이션', '같은 캐릭터 유지 · 등장·대결·반전·결말', 20], ['E', 'TEST E · 30초 완성본', '기획 → 음성 → 영상 → 편집 → 검수', 15]].map(([k, name, what, secs]) => ({ k, name, what, kind: 'video', secs, scenes: 2, res: '1080p', ratio: '9:16', maxWon: Math.ceil(0.2 * secs * 1450), top3Won: null, rows: [] })).concat([{ k: 'D', name: 'TEST D · 한국어 AI 음성', what: '같은 대사로 성우 비교', kind: 'voice', rows: [{}, {}], sumWon: 30 }]) };
  if (a === 'tier') return { label: 'PRO', items: [['기획', 'done'], ['AI 기획 교차 검수', 'todo'], ['장면별 최적 AI 추천', 'done'], ['전용 성우', 'todo'], ['STYLE LOCK(차량·캐릭터 일관성)', 'todo'], ['장면별 효과음', 'done'], ['색감 통일', 'todo'], ['완성도 검수', 'todo']].map(([label, state]) => ({ label, state })) };
  if (a === 'directCheck') return { fails: 0, warns: [{ lv: 'warn', k: 'twist', msg: '긴장·반전·보상 구간이 정리되지 않았어요.' }], car: [{ id: 's1', items: [['gen', '차량 세대·모델 구분'], ['lamp', '헤드라이트·테일램프 형태'], ['wheel', '휠 디자인·회전 방향'], ['keep', '장면 간 차량 외형 유지']].map(([k, label]) => ({ k, label, state: 'manual' })) }] };
  if (a === 'timeline') return { noVoice: true, total: 32, target: 30 };
  if (a === 'gate') { const it = (k, label, state = 'manual', by = '', note = '') => ({ k, label, state, by, note }); return { state: 'review', label: '검토 필요', checked: 5, total: 19, manual: 14, groups_: { tech: '기술 검사', direct: '연출 검사', fact: '사실 검사', content: '콘텐츠 검사' },
    groups: { tech: [it('qc_freeze', '정지 화면 과다', 'pass', 'tech', '1.2초'), it('qc_black', '검은 화면', 'pass', 'tech', '0.0초'), it('qc_loud', '음량', 'pass', 'tech', '-14.6 LUFS'), it('qc_clip', '클리핑', 'pass', 'tech', '-1.8 dBFS'), it('qc_length', '계획 대비 길이', 'pass', 'tech', '31/30초')], direct: [it('motion', '부자연스러운 움직임'), it('car', '차량 외형 변형'), it('link', '장면 연결 오류'), it('repeat', '반복 연출·과도한 정지 장면'), it('voice', '부자연스러운 음성')], fact: [it('spec', '모델명·연식·성능·가격'), it('fresh', '최신 정보·출처'), it('claim', '과장·오인 가능성'), it('rights', '저작권·음원·초상권')], content: [it('hook', '첫 3초 흡입력'), it('value', '시청자가 얻는 가치'), it('brand', '브랜드 적합성'), it('cta', '자연스러운 CTA')] } }; }
  if (a === 'exportPlan') return { plan: [['YouTube Shorts', '9:16', '1080×1920', ''], ['Instagram Reels', '9:16', '1080×1920', ''], ['YouTube 본편', '16:9', '1920×1080', '피사체 위치 확인 2장면(중앙 자르기 위험)'], ['PARTNERS 홈페이지', '16:9', '1920×1080', '']].map(([label, ratio, size, w], i) => ({ label, ratio, size, check: i === 2 ? 2 : 0, regen: 0, lenWarn: '', cta: '', link: `https://collinsst10-cmyk.github.io/partners/?utm_source=${['youtube', 'instagram', 'youtube', 'site'][i]}&utm_medium=content&utm_content=cs_demo` })) };
  if (['seriesSave', 'seriesRemove', 'refNote', 'refRemove', 'brandSave', 'radarScan', 'radarManual', 'radarSeen', 'testSetup', 'carMark'].includes(a)) throw new Error('예시 미리보기에서는 저장하지 않아요');
  return {};
}

// 구역 단위 넘김(사용자 규칙: 자유 스크롤 금지). 구역 안 목록은 끝까지 내린 뒤에만 다음 구역으로 간다
export function snapPages(el) {
  if (!el || el.dataset.snap) return; el.dataset.snap = 1;
  const parts = () => [...el.querySelectorAll(':scope>:not(p):not(.s3-snapf):not(.s3-dots), :scope>.s3-snapf>*')];
  const tops = () => [...new Set(parts().map(c => Math.min(c.offsetTop, el.scrollHeight - el.clientHeight)))].sort((a, b) => a - b);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lock = 0; const dots = document.createElement('nav'); dots.className = 's3-dots'; dots.setAttribute('aria-label', '구역');
  const cur = () => { const t = tops(); let i = 0; t.forEach((v, k) => { if (el.scrollTop >= v - 4) i = k; }); return i; };
  const draw = () => { const t = tops(); dots.hidden = t.length < 2; dots.innerHTML = t.map((_, k) => `<button type="button" aria-label="${k + 1}번째 구역" aria-current="${k === cur()}"></button>`).join(''); };
  const go = i => { const t = tops(); i = Math.max(0, Math.min(t.length - 1, i)); el.scrollTo({ top: t[i], behavior: reduce ? 'auto' : 'smooth' }); lock = Date.now() + 700; setTimeout(draw, 720); };
  const inner = (t, d) => { for (let n = t; n && n !== el; n = n.parentElement) { if (n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) { if (d > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0) return true; } } return false; };
  el.addEventListener('wheel', e => { if (Math.abs(e.deltaY) < 4 || inner(e.target, e.deltaY)) return; e.preventDefault(); if (Date.now() < lock) return; go(cur() + Math.sign(e.deltaY)); }, { passive: false });
  el.tabIndex = -1; el.addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = { PageDown: 1, PageUp: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (k && !inner(e.target, k)) { e.preventDefault(); if (Date.now() >= lock) go(cur() + k); } if (e.key === 'Home') go(0); if (e.key === 'End') go(99); });
  dots.onclick = e => { const b = e.target.closest('button'); if (b) go([...dots.children].indexOf(b)); };
  el.append(dots); draw(); new ResizeObserver(() => { el.scrollTop = tops()[cur()] || 0; draw(); }).observe(el);
}
