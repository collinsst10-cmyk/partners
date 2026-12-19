// CONTENT STUDIO › CHANNEL (v5.130 SNS PHASE 02, docs/SNS_OPERATIONS.md §3). 실제 SNS 계정과 이미 올라간 게시물을 관리한다.
// LIBRARY = 제작 원본, PUBLISH = 새 게시·예약, ANALYTICS = 성과. 이 화면은 YouTube에 아무것도 쓰지 않는다(수정·답글은 승인 뒤 다음 버전).
// 연결 전·수집 전은 숫자 대신 상태로. 댓글은 외부 입력이라 글자로만 보여 준다(html 템플릿이 이스케이프).
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { busy } from './ui.js';
import * as api from './api.js';
import { empty } from './kit.js';
import * as D from './cs-data.js';

const SLOT = { youtube: 'youtube_main', instagram: 'instagram_test' };
const KIND = { video: '일반', short: 'Shorts', 'short?': 'Shorts(추정)', live: '라이브', unknown: '확인 전' };
const PRIV = { public: '공개', unlisted: '일부 공개', private: '비공개' };
const CAT = { buy: ['구매', 'hot'], price: ['가격', 'hot'], complaint: ['불만', 'warn'], car: ['차량 질문', ''], general: ['일반', 'mute'], spam: ['스팸 후보', 'mute'] };
const when = t => { if (!t) return '-'; const d = new Date(+t); return `${d.getFullYear() % 100}.${d.getMonth() + 1}.${d.getDate()}`; };
const ago = t => { if (!t) return '아직 없음'; const m = Math.round((Date.now() - t) / 60e3); return m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
const n = v => v == null ? '-' : num(v);
const mmss = s => s == null ? '' : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const carName = v => [v.year && `${v.year}`, v.model, v.trim].filter(Boolean).join(' ') || v.id;

export async function channelScreen(box, ctx, { nav }) {
  const q = ctx.q, pf = q.get('p') === 'instagram' ? 'instagram' : 'youtube', view = q.get('v') === 'cmt' ? 'cmt' : 'vid';
  box.classList.add('fit', 'chn-page');
  const tabs = html`<nav class="chn-tabs" aria-label="채널">${['youtube', 'instagram'].map(k => html`<a href="#/cs/channel?p=${k}" aria-current="${pf === k ? 'page' : 'false'}">${k === 'youtube' ? 'YouTube' : 'Instagram'}</a>`)}</nav>`;
  const A = (await D.snsAccounts().catch(() => ({})))[SLOT[pf]], on = !!A?.extId && A.state !== 'disconnected';
  const bar = html`<div class="chn-bar">${tabs}${nav('channel')}</div>`;
  if (!on) return set(box, html`${bar}<div class="fit__main">${empty(`${pf === 'youtube' ? 'YouTube 대표 채널' : 'Instagram 계정'}이 연결되지 않았어요`, pf === 'youtube' ? '연결하면 기존 영상과 댓글을 불러와 여기서 관리해요.' : 'Meta 앱 설정 뒤 연결하면 게시물·댓글·피드 미리보기를 여기서 관리해요(PHASE 03).', html`<a class="btn btn--main" href="#/cs/channels">채널 연결</a>`)}</div>`);
  if (pf === 'instagram') return set(box, html`${bar}${strip(A, false)}<div class="fit__main">${empty('Instagram 게시물 관리는 다음 단계(PHASE 03)에서 열려요', '계정 연결은 끝났어요. 게시물·Reels·댓글·피드 미리보기를 이어서 만들어요.')}</div>`);

  const [M, C, V] = await Promise.all([D.snsMedia(SLOT.youtube).catch(() => []), D.snsComments(SLOT.youtube).catch(() => []), api.listVehicles().catch(() => [])]);
  const open = C.filter(c => c.state === 'open'), hot = open.filter(c => c.cat === 'buy' || c.cat === 'price').length, carOf = Object.fromEntries(V.map(v => [v.id, v]));
  const sub = html`<nav class="chn-sub" aria-label="보기"><a href="#/cs/channel?p=youtube" aria-current="${view === 'vid' ? 'page' : 'false'}">영상 <b>${num(M.length)}</b></a><a href="#/cs/channel?p=youtube&v=cmt" aria-current="${view === 'cmt' ? 'page' : 'false'}">댓글 <b>${open.length ? `미답변 ${num(open.length)}` : '0'}</b>${hot ? html`<i class="chn-hot">구매·가격 ${hot}</i>` : ''}</a></nav>`;
  set(box, html`${bar}${strip(A, true)}${sub}<div class="fit__main chn-main" id="chnmain"></div>`);
  const main = $('#chnmain', box);
  $('[data-sync]', box)?.addEventListener('click', e => busy(e.currentTarget, '불러오는 중', async () => {
    try { const r = await D.runSns({ action: 'ytSync', slot: SLOT.youtube }); toast(`영상 ${num(r.v.total)}개 확인 · 바뀐 것 ${num(r.v.written)}개${r.c?.err ? ' · 댓글은 못 불러왔어요' : ` · 새 댓글 ${num(r.c.fresh)}개`}`, 'good'); channelScreen(box, ctx, { nav }); } catch (er) { toast(er.message, 'bad'); }
  }));
  if (!M.length && !C.length) return set(main, empty('아직 불러온 영상이 없어요', '오른쪽 위 \'지금 불러오기\'를 누르면 채널의 영상과 댓글을 가져와요. 무료 API 할당 안에서 하루 한 번 자동으로도 불러와요.'));
  return view === 'cmt' ? comments(main, C, M) : videos(main, M, V, carOf);
}

function strip(A, sync) {
  const yt = A.platform === 'youtube';
  return html`<section class="chn-strip">${A.avatar ? html`<img src="${A.avatar}" alt="" width="48" height="48" referrerpolicy="no-referrer">` : html`<span class="snc-av" aria-hidden="true">${(A.name || '?').slice(0, 1)}</span>`}
    <div class="chn-who"><b>${A.name}</b><small>${A.handle || ''}${A.state !== 'connected' ? html` · <span class="bad">${A.err || '확인 필요'}</span>` : ''}</small></div>
    <dl class="chn-kpi"><div><dt>${yt ? '구독자' : '팔로워'}</dt><dd>${A.followers == null ? html`<span class="cs-off">${yt ? '비공개' : '수집 전'}</span>` : n(A.followers)}</dd></div><div><dt>${yt ? '영상' : '게시물'}</dt><dd>${n(A.media)}</dd></div>${yt ? html`<div><dt>총 조회수</dt><dd>${A.views == null ? html`<span class="cs-off">수집 전</span>` : n(A.views)}</dd></div>` : ''}</dl>
    <div class="chn-act"><small class="muted">${yt ? `마지막 불러오기 ${ago(A.videoSync?.at)}` : `마지막 확인 ${ago(A.lastSync)}`}</small>${sync ? html`<button class="btn" type="button" data-sync>지금 불러오기</button>` : ''}<a class="btn btn--text" href="${yt ? `https://studio.youtube.com/channel/${A.extId}` : `https://www.instagram.com/${String(A.handle || '').replace('@', '')}/`}" target="_blank" rel="noopener">${yt ? 'YouTube Studio' : 'Instagram'} ↗</a></div></section>`;
}

/* 02-B 기존 영상: 검색·종류·정렬, 매물 연결(PARTNERS 기록) */
function videos(main, M, V, carOf) {
  const st = { q: '', k: 'all', s: 'new' };
  set(main, html`<div class="chn-filter"><input type="search" id="chnq" placeholder="제목·태그 검색" aria-label="영상 검색"><select id="chnk" aria-label="종류"><option value="all">전체 종류</option>${Object.entries(KIND).filter(([k]) => M.some(m => m.kind === k)).map(([k, l]) => html`<option value="${k}">${l} ${M.filter(m => m.kind === k).length}</option>`)}</select>
    <select id="chns" aria-label="정렬"><option value="new">최신순</option><option value="views">조회수순</option><option value="likes">좋아요순</option><option value="cmt">댓글순</option><option value="nocar">매물 미연결 먼저</option></select><span class="muted small" id="chncount"></span></div>
    <div class="chn-scroll"><table class="tbl chn-tbl"><thead><tr><th scope="col">영상</th><th scope="col">종류</th><th scope="col">공개</th><th scope="col">게시일</th><th scope="col" class="n">조회</th><th scope="col" class="n">좋아요</th><th scope="col" class="n">댓글</th><th scope="col">관련 매물</th></tr></thead><tbody id="chnrows"></tbody></table></div>
    <p class="muted small chn-note">제목·설명·썸네일 수정과 AI 개선 제안은 다음 버전에서 열려요. 수정은 변경 전후를 비교하고 대표 승인 뒤에만 YouTube에 반영해요.</p>`);
  const opts = V.filter(v => !v.deleted).map(v => [v.id, carName(v)]);
  const draw = () => {
    const w = st.q.toLowerCase(), L = M.filter(m => (st.k === 'all' || m.kind === st.k) && (!w || m.title.toLowerCase().includes(w) || (m.tags || []).some(t => t.toLowerCase().includes(w))));
    const by = { new: m => -(m.publishedAt || 0), views: m => -(m.views ?? -1), likes: m => -(m.likes ?? -1), cmt: m => -(m.comments ?? -1), nocar: m => (m.carId ? 1e15 : 0) - (m.publishedAt || 0) }[st.s];
    L.sort((a, b) => by(a) - by(b));
    $('#chncount', main).textContent = `${num(L.length)}개`;
    set($('#chnrows', main), L.length ? html`${L.slice(0, 300).map(m => html`<tr><td><a class="chn-vid" href="https://www.youtube.com/watch?v=${m.id}" target="_blank" rel="noopener">${m.thumb ? html`<img src="${m.thumb}" alt="" width="96" height="54" loading="lazy" referrerpolicy="no-referrer">` : html`<span class="chn-th"></span>`}<span><b>${m.title}</b><small>${mmss(m.sec)}${m.tags?.length ? ` · #${m.tags.slice(0, 3).join(' #')}` : ''}</small></span></a></td>
      <td><span class="chn-k chn-k--${String(m.kind).replace('?', 'q')}">${KIND[m.kind] || '확인 전'}</span></td><td>${PRIV[m.privacy] || '-'}</td><td>${when(m.publishedAt)}</td><td class="n">${n(m.views)}</td><td class="n">${n(m.likes)}</td><td class="n">${n(m.comments)}</td>
      <td><select class="chn-car" data-link="${m.id}" aria-label="관련 매물"><option value="">연결 안 함</option>${m.carId && !carOf[m.carId] ? html`<option value="${m.carId}" selected>삭제된 매물</option>` : ''}${opts.map(([id, l]) => html`<option value="${id}" ${m.carId === id ? 'selected' : ''}>${l}</option>`)}</select></td></tr>`)}` : html`<tr><td colspan="8" class="muted">조건에 맞는 영상이 없어요</td></tr>`);
  };
  $('#chnq', main).oninput = e => { st.q = e.target.value.trim(); draw(); };
  $('#chnk', main).onchange = e => { st.k = e.target.value; draw(); };
  $('#chns', main).onchange = e => { st.s = e.target.value; draw(); };
  main.addEventListener('change', async e => {
    const s = e.target.closest('[data-link]'); if (!s) return; s.disabled = true;
    try { await D.runSns({ action: 'ytLink', slot: SLOT.youtube, id: s.dataset.link, carId: s.value || null }); const m = M.find(x => x.id === s.dataset.link); if (m) m.carId = s.value || null; toast(s.value ? '매물과 연결했어요' : '연결을 풀었어요', 'good'); } catch (er) { toast(er.message, 'bad'); }
    s.disabled = false;
  });
  draw();
}

/* 02-C 댓글 수신함: 미답변 먼저, 구매·가격 우선. 답글 쓰기·AI 초안은 다음 버전(대표 확인 후 등록, 자동 답글 기본 꺼짐) */
function comments(main, C, M) {
  const title = Object.fromEntries(M.map(m => [m.id, m.title])), st = { f: 'open', c: 'all' };
  const F = [['open', '미답변'], ['done', '처리함'], ['spam', '스팸 후보'], ['all', '전체']];
  set(main, html`<div class="chn-filter chn-filter--cmt"><div class="chn-seg" role="group" aria-label="상태">${F.map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${k === 'open'}">${l} ${C.filter(c => k === 'all' || c.state === k || (k === 'done' && c.state === 'ignored')).length}</button>`)}</div>
    <div class="chn-seg" role="group" aria-label="분류">${[['all', '전체 분류'], ...Object.entries(CAT).filter(([k]) => k !== 'spam').map(([k, [l]]) => [k, l])].map(([k, l]) => html`<button type="button" data-c="${k}" aria-pressed="${k === 'all'}">${l}</button>`)}</div></div>
    <ul class="chn-cmts chn-scroll" id="chncm"></ul>
    <p class="muted small chn-note">분류는 단어 규칙으로 자동으로 했어요(AI 비용 없음). 답글 등록과 AI 답변 초안은 다음 버전에서 열리고, 대표 확인 뒤에만 YouTube에 올라가요.</p>`);
  const draw = () => {
    const L = C.filter(c => (st.f === 'all' || c.state === st.f || (st.f === 'done' && c.state === 'ignored')) && (st.c === 'all' || c.cat === st.c)).sort((a, b) => (a.state === 'open' ? 0 : 1) - (b.state === 'open' ? 0 : 1) || (a.prio ?? 4) - (b.prio ?? 4) || (b.at || 0) - (a.at || 0));
    set($('#chncm', main), L.length ? html`${L.slice(0, 300).map(c => { const k = CAT[c.cat] || CAT.general; return html`<li class="chn-cmt" data-id="${c.id}"><div class="chn-cmt__h"><span class="chn-cat chn-cat--${k[1]}">${k[0]}</span><b>${c.author}</b><small>${when(c.at)} · <a href="https://www.youtube.com/watch?v=${c.videoId}&lc=${c.id}" target="_blank" rel="noopener">${title[c.videoId] || '영상'}</a>${c.replies ? ` · 답글 ${c.replies}` : ''}</small></div>
      <p>${c.text}</p><div class="chn-cmt__a">${c.state === 'open' ? html`<button class="btn" type="button" data-m="done">처리함</button><button class="btn btn--text" type="button" data-m="ignored">무시</button>` : html`<span class="muted small">${c.replied ? '채널이 답글 달았어요' : c.state === 'spam' ? '스팸 후보' : '처리함'}</span><button class="btn btn--text" type="button" data-m="open">미답변으로</button>`}
      <select data-cat aria-label="분류 바꾸기">${Object.entries(CAT).map(([v, [l]]) => html`<option value="${v}" ${c.cat === v ? 'selected' : ''}>${l}</option>`)}</select></div></li>`; })}` : html`<li class="muted chn-none">${st.f === 'open' ? '미답변 댓글이 없어요' : '해당하는 댓글이 없어요'}</li>`);
  };
  const upd = async (el, x) => { const id = el.closest('[data-id]').dataset.id; try { await D.runSns({ action: 'cmMark', slot: SLOT.youtube, id, ...x }); Object.assign(C.find(c => c.id === id), x); draw(); } catch (er) { toast(er.message, 'bad'); } };
  main.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'), c = e.target.closest('[data-c]'), m = e.target.closest('[data-m]');
    if (f) { st.f = f.dataset.f; $$('[data-f]', main).forEach(b => b.setAttribute('aria-pressed', b === f)); draw(); }
    if (c) { st.c = c.dataset.c; $$('[data-c]', main).forEach(b => b.setAttribute('aria-pressed', b === c)); draw(); }
    if (m) upd(m, { state: m.dataset.m });
  });
  main.addEventListener('change', e => { const s = e.target.closest('[data-cat]'); if (s) upd(s, { cat: s.value }); });
  draw();
}
