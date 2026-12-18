// 일반 회원 HOME(v4.10): 회원 본인 것(관심차량·알림)이 먼저, 그 아래 오너 인증 카드.
// 화면 단위 넘김(v4.55, 사용자 결정): 첫 화면 = 내 관심(관심차량·알림·소식), 넘기면 OWNERS CLUB 소개 + 오너 인증 한 화면.
// 관심차량은 이 기기 목록(계정과 동기화됨)에 지금 매물 가격을 붙여 보여 준다. 실제 가격 변동만 표시한다.
import { $, set, html, num, man, km } from '../core/util.js';
import * as api from '../core/public-api.js';
import { fullName } from '../core/model.js';
import { wish, wishMeta, to } from '../core/site.js';
import { I } from './club.js';
import { SHOW } from '../core/show.js';

const OWNER_IMG = 'assets/lineup/owners-card.webp';
const tel = p => String(p || '').replace(/^(01\d)(\d{3,4})(\d{4})$/, '$1-$2-$3');
const rd = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

export default async function general(root, { st, show, verify }) {
  const wait = st.state === 'pending'; let news;
  const paint = (cars, failed) => {
    wish.reload(); // 로그인 때 계정 목록을 이 기기에 합쳤을 수 있다
    const ids = wish.list().slice().reverse(), meta = wishMeta.all(), by = new Map((cars || []).map(v => [v.id, v]));
    const rows = ids.map(id => ({ id, v: by.get(id), m: meta[id] || {} }));
    const drops = rows.filter(r => r.v && r.m.p > 0 && r.v.price < r.m.p).length;
    const want = rd('stock-want') || [], al = rd('wish-alert') || {};
    const row = r => {
      const v = r.v, down = v && r.m.p > 0 && v.price < r.m.p ? r.m.p - v.price : 0, img = v ? api.coverOf(v) : '';
      return html`<li><a class="cg__car" href="${to(v ? `car/?id=${r.id}` : 'cars/?wish=1')}">
        <span class="cg__th">${img ? html`<img src="${img}" alt="" loading="lazy" width="96" height="64">` : ''}</span>
        <span class="cg__nm"><b>${v ? fullName(v) : r.m.n || '판매가 끝난 차량'}</b><small>${v ? [v.year ? `${v.year}년` : '', v.km != null ? km(v.km) : ''].filter(Boolean).join(' · ') : '목록에서 내려갔어요'}</small></span>
        ${v ? html`<span class="cg__pr">${man(v.price)}${down ? html`<i>${num(down)}만원 ↓</i>` : ''}</span>` : ''}</a></li>`;
    };
    show(html`<div class="cg"><div class="fp cg__p1">
      <header class="cg__hi"><p class="club__en">MY PAGE</p><h1 class="cg__h">회원님, 반가워요</h1><p class="cg__sub">${drops ? `관심차량 ${drops}대의 가격이 내렸어요` : rows.length ? '관심 두신 차를 지켜보고 있어요' : '마음에 드는 차를 담아 두면 여기서 지켜봐요'}</p></header>
      <div class="cg__sec"><b>관심차량 ${rows.length}</b><a href="${to('cars/?wish=1')}">전체 보기${I.next}</a></div>
      ${rows.length ? html`<ul class="cg__list">${rows.slice(0, 3).map(row)}</ul>`
        : html`<a class="cg__empty" href="${to('cars/')}">${failed ? '차량 정보를 불러오지 못했어요' : '아직 담은 차가 없어요'}<span>매물 보러 가기${I.next}</span></a>`}
      <div class="cg__tiles">
        <a href="${to('cars/')}"><small>입고 알림</small><b>${want.length ? want.join(' · ') : '신청 없음'}</b></a>
        ${SHOW.want ? html`<a href="${to('cars/?wish=1')}"><small>가격 알림</small><b>${al.on ? '받는 중' : '꺼짐'}</b></a>` : ''}
      </div>
      <a class="cg__news" href="#/news" hidden><img alt="" width="64" height="48"><span><small>TESLA NOW</small><b></b></span>${I.next}</a></div>
      <div class="fp cg__p2"><section class="cg__oc" style="--oc:url('${to(OWNER_IMG)}')">
        <p class="cg__k">OWNERS CLUB</p><h2>구매 이후에도, 함께.</h2>
        <ul class="cg__bn"><li>${I.wrench}전용 케어</li><li>${I.gift}오너 혜택</li><li>${I.talk}전용 상담</li></ul>
        <div class="cg__go">${wait ? html`<small>판매 기록을 확인하고 있어요</small><button type="button" class="cg__btn cg__btn--line" data-verify>정보 수정</button>`
          : html`<small>PARTNERS에서 구매하셨나요?</small><button type="button" class="cg__btn" data-verify>오너 인증 요청</button>`}</div>
      </section>
      <p class="cg__acct"><button type="button" class="club__lk cg__out" data-out>로그아웃 · ${tel(st.user?.phone)}</button><a class="club__lk" href="${to('privacy/')}">개인정보</a><button type="button" class="club__lk" data-leave>탈퇴</button></p></div>
    </div>`, 'club--general');
    $('[data-verify]', root).onclick = verify;
    // 사업자 정보·앱 설치 줄도 두 번째 화면 안(계정 줄 아래)에 둔다: 화면 밖 꼬리가 남지 않게
    { const p2 = $('.cg__p2', root), inf = $('.club__info', root); if (p2 && inf) p2.append(inf); }
    // 테슬라 소식 한 줄(v4.19): 가장 새 소식 제목. 누르면 NEWS(소식·한국 FSD·발전 과정)
    (news ??= import('./club-news.js').then(m => m.latest()).catch(() => null)).then(x => { const a = $('.cg__news', root); if (!a || !x) return; $('img', a).src = x.img; $('b', a).textContent = x.t; a.hidden = false; });
  };
  // 사진·가격 없이 먼저 그리고, 매물 정보가 오면 다시 그린다(한 화면이라 다시 그려도 가볍다)
  paint(null);
  try { paint(await api.getListed()); } catch (e) { console.error(e); paint(null, true); }
}
