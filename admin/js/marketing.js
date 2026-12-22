// 마케팅 분석: 홈페이지 이용 기록과 상담·판매 자료로 유입 성과를 계산한다
import { $, html, set, copyText, toast, num } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import { ytId } from '../../js/core/public-api.js';
import * as api from './api.js';
import { listEvents, listLeads, loadBiz, list, count, pct } from './data.js';
import { head, empty, sec, hbars, table, kpis, won } from './kit.js';
import { opts } from './ui.js';
import { srcName, pageName } from './names.js';

const uniq = (a, k = 'sid') => new Set(a.map(x => x[k])).size;

export default async function (box, { p, label, alive }) {
  const [ev, leads, biz, contents, home] = await Promise.all([listEvents(90), listLeads(), loadBiz(), list('contents'), api.getHome()]);
  const since = Date.now() / 1000 - 90 * 86400, L = leads.filter(l => (l.createdAt?.seconds || 0) >= since), vids = contents.filter(c => c.type === 'youtube' && ytId(c.url));
  const off = home.analytics === true ? empty('데이터 수집 전', '고객 방문이 쌓이면 표시합니다.') : empty('데이터 수집 전', '이용 통계 수집이 꺼져 있습니다.', html`<a class="btn" href="#/settings/data">데이터 연동 설정</a>`);
  const visits = ev.filter(e => e.t === 'visit'), soldBy = id => biz.rows.filter(r => r.sold && r.f.buyerLeadId === id);
  // 유입 구분별 방문 → 조회 → 클릭 → 상담 → 계약 → 매출
  const perf = key => {
    const ks = [...new Set([...visits.map(e => key(e.src)), ...L.map(l => key(l.src))].filter(Boolean))];
    return ks.map(k => { const S = ev.filter(e => key(e.src) === k), ld = L.filter(l => key(l.src) === k), sold = ld.flatMap(l => soldBy(l.id)); return { k, visit: uniq(S.filter(e => e.t === 'visit')), view: uniq(S.filter(e => e.t === 'view')), click: uniq(S.filter(e => ['tel', 'kakao'].includes(e.t))), lead: ld.length, leadS: new Set(ld.filter(l => l.origin === 'web').map(l => l.sid)).size, con: ld.filter(l => ['contract', 'done'].includes(l.status)).length, rev: sold.reduce((a, r) => a + (r.sale || 0), 0), n: sold.length }; }).sort((a, b) => b.rev - a.rev || b.lead - a.lead || b.visit - a.visit);
  };
  const C = ['구분', { t: '방문', n: 1 }, { t: '차량 조회', n: 1 }, { t: '상담 클릭', n: 1 }, { t: '상담', n: 1 }, { t: '상담 전환', n: 1 }, { t: '계약', n: 1 }, ...(api.isBoss() ? [{ t: '매출 기여', n: 1 }] : [])];
  const ptbl = (rows, name = k => k) => table(C, rows.map(r => [name(r.k), r.visit, r.view, r.click, r.lead, pct(r.leadS, r.visit), r.con, ...(api.isBoss() ? [r.n ? html`${won(r.rev)}<small>${r.n}대</small>` : '-'] : [])]));
  const title = id => vids.find(v => ytId(v.url) === id)?.title || id;
  const maker = html`<form class="grid grid--2" id="utm"><label class="f"><span>연결할 화면</span><select name="path">${opts({ '': 'HOME', 'cars/': '차량 구매', 'sell/': '내 차 판매', 'contact/': '상담', ...Object.fromEntries(biz.rows.filter(r => r.v.published && !r.sold).map(r => [`car/?id=${r.v.id}`, `차량: ${fullName(r.v)} (${r.v.stockNo})`])) })}</select></label>
    <label class="f"><span>유입 구분</span><select name="source">${opts({ youtube: '유튜브', instagram: '인스타그램', blog: '블로그', kakao: '카카오톡', naver: '네이버', ad: '광고' })}</select></label>
    <label class="f"><span>유튜브 영상</span><select name="content">${opts({ '': '선택 안 함', ...Object.fromEntries(vids.map(v => [ytId(v.url), v.title])) })}</select><small class="hint">유튜브 콘텐츠 관리에 등록한 영상</small></label><label class="f"><span>캠페인 이름(선택)</span><input name="campaign" maxlength="40" placeholder="예: 2026-12-model3"></label>
    <label class="f f--w"><span>만들어진 링크</span><input id="utmout" readonly></label><div class="f--w"><button class="btn btn--main" type="button" id="utmcp">링크 복사</button></div></form>`;
  const V = {
    youtube() {
      const R = perf(s => s?.source === 'youtube' ? s.content || '영상 미지정' : null), clicks = count(ev.filter(e => e.t === 'video'), e => e.v);
      return html`${head(label, '영상 조회수가 아니라 상담과 판매로 이어진 성과를 봅니다. 최근 90일.')}
        <p class="note">영상 설명란에 아래에서 만든 링크를 넣으면 영상별 유입을 구분합니다. 조회수와 구독자는 CONTENT STUDIO의 <a class="link" href="#/cs/analytics">ANALYTICS</a>에서 봅니다.</p>
        ${sec('영상별 성과', R.length ? ptbl(R, title) : off)}<details class="sec dx-more"><summary>영상별 링크 만들기</summary>${maker}</details>
        ${clicks.length ? sec('홈페이지에서 본 영상', hbars(clicks.map(([k, n]) => [title(k), n]), { fmt: v => `${v}회` })) : ''}`;
    },
    traffic() {
      const R = perf(srcName), dev = [['모바일', uniq(visits.filter(e => e.dev === 'm'))], ['PC', uniq(visits.filter(e => e.dev === 'pc'))]], views = count(ev.filter(e => e.t === 'view'), e => e.v).slice(0, 8), page = count(visits, e => e.page), nm = id => { const r = biz.rows.find(x => x.v.id === id); return r ? fullName(r.v) : '삭제된 차량'; }, tot = dev[0][1] + dev[1][1];
      return html`${head(label, '최근 90일. 관리자 접속은 제외합니다.')}
        ${visits.length ? kpis([['방문 세션', num(tot)], ['모바일 비율', pct(dev[0][1], tot)], ['차량 조회 세션', num(uniq(ev.filter(e => e.t === 'view')))], ['상담 클릭 세션', num(uniq(ev.filter(e => ['tel', 'kakao'].includes(e.t))))], ['상담 접수', num(L.filter(l => l.origin === 'web').length)]]) : ''}
        ${sec('유입 경로별 성과', R.length ? ptbl(R) : off)}
        <div class="cols cols--3">${sec('접속 기기', tot ? hbars(dev, { fmt: v => `${v}회` }) : off)}${sec('처음 들어온 화면', page.length ? hbars(page.map(([k, n]) => [pageName(k), n]), { fmt: v => `${v}회` }) : off)}${sec('방문자가 조회한 차량', views.length ? hbars(views.map(([k, n]) => [nm(k), n]), { fmt: v => `${v}회` }) : off)}</div><details class="sec dx-more"><summary>유입 링크 만들기</summary>${maker}</details>`;
    },
    content() {
      const R = perf(s => s?.campaign || null), page = count(ev.filter(e => e.t === 'lead'), e => e.page), interest = count(ev.filter(e => e.t === 'search'), e => e.q?.model);
      return html`${head(label, '캠페인 이름이 붙은 링크와 접수 화면 기준. 최근 90일.')}${sec('캠페인별 성과', R.length ? ptbl(R) : off)}<div class="cols">${sec('접수가 일어난 화면', page.length ? hbars(page.map(([k, n]) => [pageName(k), n]), { fmt: v => `${v}건` }) : off)}${sec('고객 관심 모델', interest.length ? hbars(interest, { fmt: v => `${v}회` }) : off)}</div>`;
    },
  };
  set(box, V[p.tab]());
  const f = $('#utm', box); if (!f) return;
  const base = new URL('../', location.href.split('#')[0].split('?')[0]).href;
  const mk = () => { const u = new URL(f.path.value, base); u.searchParams.set('utm_source', f.source.value); u.searchParams.set('utm_medium', f.source.value === 'ad' ? 'paid' : f.source.value === 'youtube' ? 'video' : 'social'); if (f.campaign.value.trim()) u.searchParams.set('utm_campaign', f.campaign.value.trim()); if (f.content.value) u.searchParams.set('utm_content', f.content.value); $('#utmout', box).value = u.href; };
  f.oninput = mk; f.onsubmit = e => e.preventDefault(); mk();
  $('#utmcp', box).onclick = async () => toast(await copyText($('#utmout', box).value) ? '링크를 복사했습니다' : '복사하지 못했습니다');
}
