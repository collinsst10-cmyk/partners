import { $, html, set, man, dateText, toMs } from '../../js/core/util.js';
import { STATUS, fullName, publishProblems } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { hydrate } from './ui.js';

const DAY = 864e5;
export const statusChecks = v => {
  const days = Math.floor((Date.now() - (toMs(v.statusAt) || toMs(v.createdAt))) / DAY);
  if (v.status === 'available' && !v.published) return '판매 가능이지만 비공개';
  if (v.status === 'contract' && days >= 14) return `계약 진행 ${days}일째`;
  if (v.status === 'preparing' && days >= 30) return `판매 준비 ${days}일째`;
  if (v.status === 'available' && days >= 90) return `판매 가능 ${days}일째`;
  return '';
};
const line = (v, sub, href = `#/vehicles/${v.id}`) => html`<li><a href="${href}">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : html`<i class="noimg"></i>`}<span><b>${fullName(v)}</b><small>${v.stockNo}${v.isTest ? ', 테스트' : ''}</small></span><em>${sub}</em></a></li>`;
const block = (title, items, empty) => html`<section class="dash"><h2>${title}</h2>${items.length ? html`<ul class="lines">${items}</ul>` : html`<p class="muted">${empty}</p>`}</section>`;

export default async function (box) {
  const [all, dealer, featured] = await Promise.all([api.listVehicles(), api.getDealer(), api.listFeatured()]);
  const vs = all.filter(v => !v.deletedAt), real = vs.filter(v => !v.isTest), n = f => real.filter(f).length;
  const K = [['전체 등록', 'all', real.length], ['판매 준비 중', 'preparing', n(v => v.status === 'preparing')], ['판매 가능', 'available', n(v => v.status === 'available')], ['계약 진행', 'contract', n(v => v.status === 'contract')], ['판매 완료', 'sold', n(v => v.status === 'sold')], ['홈페이지 공개', 'public', n(v => v.published)]];
  const by = k => [...real].sort((a, b) => toMs(b[k]) - toMs(a[k])).slice(0, 5);
  const lack = real.filter(v => v.status !== 'sold' && !v.published).map(v => [v, publishProblems({ ...v, status: v.status === 'preparing' ? 'available' : v.status }, dealer, null, { plate: v.legal.showPlate ? v.legal.plate : '' })]).filter(x => x[1].length);
  const checks = real.map(v => [v, statusChecks(v)]).filter(x => x[1]);
  const feat = featured.map(f => [f, vs.find(v => v.id === f.id)]).filter(x => x[1]);
  const tests = vs.length - real.length;
  set(box, html`<div class="ph"><h1>운영 현황</h1><a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a></div>
    ${!dealer?.phone && !dealer?.kakao ? html`<p class="note">상담 연락처가 없어 차량을 공개할 수 없습니다. <a class="link" href="#/dealer">딜러 정보 입력</a></p>` : ''}
    <nav class="kpi" aria-label="차량 현황">${K.map(([l, k, c]) => html`<a href="#/vehicles?f=${k}&real=1"><span>${l}</span><b>${c}</b></a>`)}</nav>
    ${tests ? html`<p class="muted">테스트 차량 ${tests}대는 집계에서 제외했습니다. 고객 화면에는 나오지 않습니다.</p>` : ''}
    <div class="dashes">
      ${block('공개에 필요한 정보가 부족한 차량', lack.slice(0, 6).map(([v, p]) => line(v, html`${p.length}개 부족: ${p.slice(0, 2).map(x => x.label).join(', ')}`)), '부족한 차량이 없습니다')}
      ${block('판매 상태 확인이 필요한 차량', checks.slice(0, 6).map(([v, t]) => line(v, html`<span class="warn">${t}</span>`)), '확인이 필요한 차량이 없습니다')}
      ${block('HOME 추천 차량', feat.map(([f, v]) => line(v, f.active ? html`<span class="good">노출 중</span>` : '노출 안 됨', '#/featured')), '추천 차량이 없습니다')}
      ${block('최근 등록', by('createdAt').map(v => line(v, html`<span class="st st--${v.status}">${STATUS[v.status]}</span>`)), '등록된 차량이 없습니다')}
      ${block('최근 수정', by('updatedAt').map(v => line(v, html`${man(v.price)}<small>${dateText(v.updatedAt)}</small>`)), '수정한 차량이 없습니다')}
    </div>`);
  hydrate(box);
}
