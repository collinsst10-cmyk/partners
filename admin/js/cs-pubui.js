// CONTENT STUDIO PUBLISH 화면(v4.76 PHASE 09): 최종 검토를 마친 콘텐츠의 '게시 준비'(#/cs/create?id=…&pub=1).
// 지금 실제로 되는 것: 글 초안·AI로 쓰기·썸네일 고르기·내려받기 묶음·직접 올린 주소 기록(중복 기록 차단).
// 자동 게시·예약은 계정 연결과 대표 승인 전이라 서버가 거절한다 → 버튼 대신 '연결 전'으로 보여 준다.
import { $, $$, html, num, toast } from '../../js/core/util.js';
import { confirmBox } from './ui.js';
import * as D from './cs-data.js';
import { VIDEO } from './cs-board.js';
import * as U from './cs-pub.js';

const won = n => `${num(Math.round(n || 0))}원`;
const st = {};
const save = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

export async function publishScreen(box, P, { nav, info }) {
  const PL = U.platformsOf(P), s = st[P.id] ||= { p: PL[0] }, k = PL.includes(s.p) ? s.p : PL[0];
  if (!P.approved?.at) { box.innerHTML = String(html`${nav('create')}<div class="csv"><div class="csv-top"><div><h1>${P.plan?.title || P.title}</h1><p class="muted small">게시 준비</p></div><div class="csv-acts"><a class="btn btn--main" href="#/cs/create?id=${P.id}">결과 검토로</a></div></div><p class="csv-note">최종 검토를 마친 콘텐츠만 게시 준비를 할 수 있어요.</p></div>`); return; }
  if (!k) { box.innerHTML = String(html`${nav('create')}<div class="csv"><p class="csv-note">YouTube·Instagram용으로 만든 결과물이 없어요.</p></div>`); return; }
  const F = U.PF[k], pubs = await D.pubs(P.id).catch(() => ({})), conn = await D.pubConn().catch(() => ({})), cur = pubs[k] || null;
  const M = (P.pub ||= {}), m = (M[k] ||= U.metaDraft(P, k)), link = U.linkOf(P, k), th = U.thumbsOf(P), pick = M.thumb && th.some(t => t.id === M.thumb) ? M.thumb : th[0]?.id;
  const urls = Object.fromEntries(await Promise.all(th.map(async t => [t.id, t.url || await D.fileUrl(t.path).catch(() => '')])));
  const pkg = await Promise.all(U.packageOf(P, k, m, link).map(async f => ({ ...f, href: f.text ? '' : f.url || await D.fileUrl(f.k === 'thumb' ? (th.find(t => t.id === pick)?.path || f.path) : f.path).catch(() => '') })));
  const bad = U.checkMeta(k, m, link), done = cur && ['posted'].includes(cur.state), live = conn.live && conn[k];
  box.innerHTML = String(html`${nav('create')}<div class="csv">
    <div class="csv-top"><div><h1>${P.plan?.title || P.title}</h1><p class="muted small">게시 준비 · 검토 완료한 버전 그대로 올려요</p></div><div class="csv-acts"><a class="btn" href="#/cs/create?id=${P.id}">결과 검토로</a></div></div>
    <nav class="csp-tabs">${PL.map(z => html`<button type="button" data-pp="${z}" aria-selected="${z === k}">${U.PF[z].name}${pubs[z] ? html` <small>${U.PSTATE[pubs[z].state] || ''}</small>` : ''}</button>`)}</nav>
    <div class="csp-pub"><div class="csp-pub__main">
      ${cur && cur.state !== 'canceled' && cur.state !== 'failed' ? html`<p class="csv-note"><b>${U.PSTATE[cur.state]}</b>${cur.url ? html` · <a href="${cur.url}" target="_blank" rel="noopener">게시물 열기</a>` : ''}${cur.state === 'unknown' ? ' · 올라갔는지 직접 확인해 주세요. 확인 전에는 다시 올리지 않아요.' : ''}${cur.note ? ` · ${cur.note}` : ''}</p>` : ''}
      ${F.title ? html`<label class="csp-f"><span>제목 <small>${m.title.length}/${F.title}</small></span><input data-m="title" maxlength="${F.title}" value="${m.title}"></label>` : ''}
      <label class="csp-f"><span>${k === 'youtube' ? '설명' : '캡션'} <small>${m.text.length}/${num(F.text)}</small></span><textarea data-m="text" rows="7" maxlength="${F.text}">${m.text}</textarea></label>
      <label class="csp-f"><span>${k === 'youtube' ? '태그' : '해시태그'} <small>최대 ${F.tags}개 · 띄어쓰기로 구분</small></span><input data-m="tags" value="${U.tagsOf(m.tags, F.tags).join(' ')}"></label>
      <p class="muted small">PARTNERS 링크(출처 표시 포함): <code>${link}</code>${k === 'instagram' ? ' · 인스타그램은 글 안의 링크가 눌리지 않아 프로필 링크에 넣어요.' : ' · 설명 끝에 자동으로 붙어요.'}</p>
      ${bad.length ? html`<p class="csv-mute">${bad.join(' · ')}</p>` : ''}
      <div class="csv-swapb"><button class="btn" type="button" data-p="ai">AI로 쓰기</button><button class="btn" type="button" data-p="reset">초안으로 되돌리기</button><button class="btn" type="button" data-p="copy">글 복사</button></div>
    </div><div class="csp-pub__side">
      ${th.length ? html`<div class="csv-say"><b>썸네일</b><div class="csp-thumbs">${th.map(t => html`<button type="button" data-th="${t.id}" aria-pressed="${t.id === pick}" title="${t.label}">${urls[t.id] ? html`<img src="${urls[t.id]}" alt="${t.label}" loading="lazy">` : html`<span>${t.label}</span>`}</button>`)}</div></div>` : ''}
      <div class="csv-say"><b>내려받아 직접 올리기</b><ul class="csp-pkg">${pkg.map(f => html`<li><span>${f.label}</span>${f.text ? html`<button type="button" data-dl="${f.file}">받기</button>` : f.href ? html`<a href="${f.href}" download="${f.file}" target="_blank" rel="noopener">받기</a>` : html`<small class="muted">없음</small>`}</li>`)}</ul>
        ${done ? '' : html`<label class="csp-f"><span>올린 게시물 주소 <small>올린 뒤 붙여 넣기</small></span><input data-p="url" placeholder="https://"></label><div class="csv-swapb"><button class="btn btn--main" type="button" data-p="manual" ${bad.length ? 'disabled' : ''}>직접 올렸어요</button></div>`}</div>
      <div class="csv-say"><b>자동 게시·예약</b>${live ? html`<label class="csp-f"><span>예약 시각 <small>비우면 바로</small></span><input type="datetime-local" data-p="at"></label><div class="csv-swapb"><button class="btn" type="button" data-p="api" ${bad.length || (cur && ['scheduled', 'queued', 'posting', 'posted', 'unknown'].includes(cur.state)) ? 'disabled' : ''}>${F.name}에 올리기</button>${cur?.state === 'scheduled' ? html`<button class="btn" type="button" data-p="cancel">예약 취소</button>` : ''}</div>`
        : html`<p class="muted small"><span class="cs-off">연결 전</span> ${F.name} 계정 연결과 대표 승인이 끝나면 여기서 바로 올리거나 예약할 수 있어요. 그 전에는 내려받아 직접 올려 주세요.</p>`}
        ${cur?.state === 'unknown' ? html`<div class="csv-swapb"><button class="btn" type="button" data-p="yes">올라갔어요</button><button class="btn" type="button" data-p="no">안 올라갔어요</button></div>` : ''}</div>
    </div></div></div>`);
  const again = () => publishScreen(box, P, { nav, info }), keep = () => D.save(P.id, { pub: P.pub });
  $$('[data-pp]', box).forEach(t => t.onclick = () => { s.p = t.dataset.pp; again(); });
  $$('[data-m]', box).forEach(el => el.onchange = async () => { m[el.dataset.m] = el.dataset.m === 'tags' ? U.tagsOf(el.value, F.tags) : el.value; await keep(); again(); });
  $$('[data-th]', box).forEach(t => t.onclick = async () => { M.thumb = t.dataset.th; await keep(); again(); });
  $$('[data-dl]', box).forEach(t => t.onclick = () => save(t.dataset.dl, pkg.find(f => f.file === t.dataset.dl).text));
  const on = (key, fn) => { const el = $(`[data-p="${key}"]`, box); if (el && el.tagName === 'BUTTON') el.onclick = () => fn(el); };
  on('copy', async () => { try { await navigator.clipboard.writeText(U.postText(k, m, link)); toast('복사했어요', 'good'); } catch { toast('복사하지 못했어요. 글 파일을 받아 주세요', 'bad'); } });
  on('reset', async () => { M[k] = U.metaDraft(P, k); await keep(); again(); });
  on('ai', async el => {
    const I = await info, est = I?.est ? I.est(1800, 900) : null; if (est == null) return toast('AI가 꺼져 있어요. 초안을 직접 고쳐 주세요', 'bad');
    if (!await confirmBox('AI로 게시 글을 쓸까요?', `YouTube·Instagram 글을 한 번에 써요. 최대 약 ${won(est)}. 같은 요청은 6시간 동안 저장된 결과를 다시 써요.`, 'AI로 쓰기')) return;
    el.disabled = true; el.textContent = '쓰는 중';
    try {
      const b = (P.plan.boards || []).find(z => VIDEO(z.k)) || P.plan.boards[0], lines = [...(b?.scenes || []).map(x => x.say), ...(b?.pages || []).map(x => `${x.head} ${x.sub}`)].filter(Boolean);
      const r = await D.runMeta({ title: P.plan.title, message: P.plan.message, hook: P.plan.hook, type: P.type, style: P.style, lines }), w = r.cached ? 0 : (r.cost ?? 0);
      M.youtube = { ...r.text.yt }; M.instagram = { title: '', ...r.text.ig };
      await D.save(P.id, { pub: P.pub, ...(w ? { cost: { ...(P.cost || {}), actualWon: (P.cost?.actualWon || 0) + w } } : {}) }); if (w) P.cost = { ...(P.cost || {}), actualWon: (P.cost?.actualWon || 0) + w };
      toast(r.cached ? '저장된 결과를 다시 썼어요(비용 없음)' : `썼어요 · 비용 ${won(w)}`, 'good');
    } catch (e) { toast(e.message || 'AI 글을 쓰지 못했어요', 'bad'); }
    again();
  });
  const call = async (data, okMsg) => { try { await D.runPublish({ pid: P.id, platform: k, ...data }); if (okMsg) toast(okMsg, 'good'); } catch (e) { toast(e.message || '처리하지 못했어요', 'bad'); } again(); };
  on('manual', async () => {
    const url = $('[data-p="url"]', box).value.trim();
    if (!await confirmBox(`${F.name}에 직접 올렸나요?`, url ? '게시 완료로 기록해요. 같은 플랫폼에는 한 번만 기록돼요.' : '주소 없이 게시 완료로 기록해요. 주소가 없으면 성과를 연결할 수 없어요.', '기록')) return;
    await call({ action: 'request', mode: 'manual', url, meta: { ...m, link } }, '게시 완료로 기록했어요');
  });
  on('api', async () => {
    const at = $('[data-p="at"]', box)?.value || '';
    if (!await confirmBox(`${F.name}에 ${at ? '예약할까요' : '지금 올릴까요'}?`, `검토 완료한 영상과 위의 글이 ${F.name} 계정에 ${at ? `${at.replace('T', ' ')}에 ` : ''}공개돼요. 올린 뒤에는 여기서 되돌릴 수 없어요.`, at ? '예약' : '올리기')) return;
    await call({ action: 'request', mode: 'api', at: at ? new Date(at).toISOString() : null, meta: { ...m, link } }, at ? '예약했어요' : '');
  });
  on('cancel', () => call({ action: 'cancel' }, '예약을 취소했어요'));
  on('yes', () => call({ action: 'resolve', posted: true, url: '' }, '게시 완료로 기록했어요'));
  on('no', () => call({ action: 'resolve', posted: false }, '실패로 기록했어요. 다시 올릴 수 있어요'));
}
