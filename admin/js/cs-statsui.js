// CONTENT STUDIO ANALYTICS 화면(v4.77 PHASE 10, 설정 아이콘 › 성과 자세히 / HOME·LIBRARY 성과 칸에서 연결). 계산은 cs-stats.js.
// 받은 값만 보여 준다. 받지 못한 지표는 '연결 전', 직접 적은 값은 '직접 입력'으로 구분한다.
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { modal } from './ui.js';
import { sec, table, empty } from './kit.js';
import { listEvents, listLeads } from './data.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';
import * as A from './cs-stats.js';
import { advise } from './cs-opt.js';

const won = n => n == null ? '-' : `${num(Math.round(n))}원`;
const v = (x, unit = '') => x == null ? html`<span class="cs-off">연결 전</span>` : `${num(x)}${unit}`;
const off = html`<span class="cs-off">연결 전</span>`;
export async function load(L0) {
  const [L, stats, ev, leads, mem, state] = await Promise.all([L0 || D.list(), D.perf(), listEvents(90).catch(() => []), listLeads().catch(() => []), D.csMembers().catch(() => []), D.perfState().catch(() => null)]);
  const R = A.rowsOf(L.filter(p => p.stage !== 'archived'), stats, A.convOf(ev, leads, mem));
  return { L, stats, R, T: A.totals(R), state };
}

export async function analyticsScreen(box, { nav, lead }) {
  const { L, stats, R, T, state } = await load(), set_ = await D.settings(), st = D.stats(L, set_);
  const made = L.filter(p => p.plan && p.stage !== 'archived').length, g7 = A.growth(stats);
  const name = { type: k => C.TYPES[k]?.label || k, style: k => C.styleOf(k)?.[1] || k };
  const tips = advise(R, name);
  const gt = (key, label) => { const G = A.groups(R, key); return G.length ? table([label, { t: '콘텐츠', n: 1 }, { t: '평균 조회', n: 1 }, { t: '제작비', n: 1 }, { t: '1,000원당 조회', n: 1 }, { t: '방문', n: 1 }, { t: '상담', n: 1 }], G.map(g => [(name[key] || (k => k))(g.k), g.m < g.n ? `${g.n} (측정 ${g.m})` : g.n, g.avg == null ? off : num(g.avg), won(g.cost), g.per1000 == null ? '-' : num(g.per1000), g.visit, g.lead])) : ''; };
  set(box, html`${nav('analytics', html`<button class="btn" type="button" id="csrefresh">성과 새로 받기</button>`)}${lead('받은 값만 보여 줍니다. 받을 수 없는 지표는 만들지 않고 연결 전으로 둡니다.')}
    ${sec('한눈에', html`<nav class="kpi kpi--auto"><div><span>게시한 콘텐츠</span><b>${T.n}</b><small>만든 콘텐츠 ${made}</small></div><div><span>조회수</span><b>${v(T.views)}</b>${g7 != null ? html`<small>최근 7일 +${num(g7)}</small>` : ''}</div><div><span>좋아요·댓글</span><b>${T.likes == null && T.comments == null ? off : `${num(T.likes || 0)} · ${num(T.comments || 0)}`}</b></div><div><span>공유·저장</span><b>${T.shares == null && T.saves == null ? off : `${num(T.shares || 0)} · ${num(T.saves || 0)}`}</b></div><div><span>시청 시간</span><b>${T.watchMin == null ? off : `${num(Math.round(T.watchMin / 6) / 10)}시간`}</b></div><div><span>구독자 증가</span><b>${v(T.subs)}</b><small>콘텐츠에서 생긴 구독</small></div></nav>
      <p class="muted small">${state?.at ? `마지막 수집 ${new Date(D.ms(state.at)).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · YouTube ${state.status?.youtube === 'ok' ? '연결됨' : '연결 전'} · YouTube 시청 분석 ${state.status?.youtubeAnalytics === 'ok' ? '연결됨' : '연결 전'} · Instagram ${state.status?.instagram === 'ok' ? '연결됨' : '연결 전(직접 입력 가능)'}` : '아직 성과를 받은 적이 없어요. 게시 주소를 기록한 뒤 성과 새로 받기를 눌러 주세요.'} · 도달률·팔로워는 Instagram 연결 뒤에 받아요.</p>`)}
    ${sec('사업 전환', html`<nav class="kpi kpi--auto"><div><span>콘텐츠로 온 방문</span><b>${num(T.visit)}</b></div><div><span>차량 조회</span><b>${num(T.view)}</b></div><div><span>상담 클릭</span><b>${num(T.click)}</b></div><div><span>상담 접수</span><b>${num(T.lead)}</b></div><div><span>회원 가입</span><b>${num(T.join)}</b></div><div><span>조회 1회당 제작비</span><b>${T.wonPerView == null ? '-' : `${T.wonPerView < 10 ? T.wonPerView.toFixed(1) : num(Math.round(T.wonPerView))}원`}</b><small>누적 제작비 ${won(st.total)}</small></div></nav><p class="muted small">게시 준비에서 만든 PARTNERS 링크로 들어온 최근 90일 기록이에요. 링크를 넣지 않은 게시물은 잡히지 않아요.</p>`)}
    ${tips.length ? sec('다음 콘텐츠에 반영할 점', html`<ul class="cs-tips">${tips.map(t => html`<li><b>${t.pid ? html`<a href="#/cs/create?id=${t.pid}">${t.t}</a>` : t.t}</b><span>${t.why}</span></li>`)}</ul><p class="muted small">쌓인 실제 성과에서 계산한 비교예요. 콘텐츠 수가 적으면 우연일 수 있어요.</p>`) : ''}
    ${sec('콘텐츠별 성과', R.length ? table(['콘텐츠', { t: '조회', n: 1 }, { t: '좋아요', n: 1 }, { t: '댓글', n: 1 }, { t: '공유·저장', n: 1 }, { t: '평균 시청', n: 1 }, { t: '제작비', n: 1 }, { t: '방문', n: 1 }, { t: '상담', n: 1 }, ''], R.sort((a, b) => (b.views ?? -1) - (a.views ?? -1)).map(r => [html`<a href="#/cs/create?id=${r.id}">${r.title}</a><small>${[name.type(r.type), name.style(r.style), Object.keys(r.platforms).map(k => k === 'youtube' ? 'YouTube' : 'Instagram').join('·'), r.manual ? '직접 입력' : ''].filter(Boolean).join(' · ')}</small>`, v(r.views), v(r.likes), v(r.comments), r.shares == null && r.saves == null ? off : num((r.shares || 0) + (r.saves || 0)), r.avgViewSec == null ? off : `${r.avgViewSec}초`, won(r.cost), r.visit, r.lead, html`<button class="btn btn--text" type="button" data-man="${r.id}">직접 입력</button>`]))
      : empty('아직 게시한 콘텐츠가 없어요', '콘텐츠를 올리고 게시 준비에서 주소를 기록하면 여기에 성과가 쌓여요.'))}
    ${R.length ? sec('주제별', gt('type', '주제')) : ''}${R.length ? sec('스타일별', gt('style', '스타일')) : ''}
    ${stats.length ? sec('플랫폼별', table(['플랫폼', { t: '게시물', n: 1 }, { t: '조회', n: 1 }, { t: '평균 조회', n: 1 }], A.byPlatform(stats).map(g => [g.k === 'youtube' ? 'YouTube' : 'Instagram', g.n, g.views == null ? off : num(g.views), g.avg == null ? off : num(g.avg)]))) : ''}
    ${sec('채널 전체', html`<div class="cs-links"><a class="btn" href="#/marketing/youtube">유튜브 분석</a><a class="btn" href="#/marketing/traffic">홈페이지 유입 분석</a></div>`)}`);
  $('#csrefresh', box).onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = '받는 중'; try { const r = await D.runStats({ action: 'collect', force: true }); toast(r.youtube + r.instagram ? `성과 ${r.youtube + r.instagram}건을 받았어요` : r.noId ? '게시 주소에서 영상을 찾지 못했어요. 주소를 확인해 주세요' : '받을 성과가 없어요(게시 기록 없음 또는 연결 전)', 'good'); } catch (err) { toast(err.message, 'bad'); } analyticsScreen(box, { nav, lead }); };
  $$('[data-man]', box).forEach(t => t.onclick = () => manualBox(R.find(r => r.id === t.dataset.man), () => analyticsScreen(box, { nav, lead })));
}

// 직접 입력: API로 받을 수 없는 숫자(주로 Instagram)를 앱에서 보고 적는다. '직접 입력'으로 표시된다
function manualBox(r, done) {
  const F = [['views', '조회수'], ['likes', '좋아요'], ['comments', '댓글'], ['shares', '공유'], ['saves', '저장'], ['reach', '도달']];
  const d = modal(html`<form class="modal__in" id="csman"><h2>성과 직접 입력</h2><p class="muted small">${r.title} · 앱에서 본 숫자를 그대로 적어 주세요. 비워 둔 칸은 바꾸지 않아요.</p>
    <label class="f"><span>플랫폼</span><select name="platform"><option value="instagram">Instagram</option><option value="youtube">YouTube</option></select></label>
    <div class="grid grid--2">${F.map(([k, l]) => html`<label class="f"><span>${l}</span><input name="${k}" inputmode="numeric" pattern="[0-9]*"></label>`)}</div>
    <div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">저장</button></div></form>`, 'modal--sm');
  $('#csman', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target, values = Object.fromEntries(F.map(([k]) => [k, f.elements[k].value.trim()]).filter(([, x]) => x !== ''));
    try { await D.runStats({ action: 'manual', pid: r.id, platform: f.elements.platform.value, values }); toast('저장했어요', 'good'); d.close(); done(); } catch (err) { toast(err.message, 'bad'); }
  };
}
