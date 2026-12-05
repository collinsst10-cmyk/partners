// 고객용 메뉴 공개 여부
import { html, set, raw } from '../../js/core/util.js';
import { SITE_MENU, menuOn } from '../../js/core/model.js';
import * as api from './api.js';
import { list } from './data.js';
import { head, act } from './kit.js';

const NOTE = { buy: '항상 공개', contact: '항상 공개', sell: '매입 견적 요청', guide: '구매 전 확인 기준과 등록한 글', story: '대표 소개, 이야기, 유튜브', reviews: '실제 후기를 등록한 뒤 켜는 것을 권장', chat: '대표와 실시간 대화. 답변은 대표 계정만', care: '구매 고객 안내(출고 직후·보증·정기 관리), 출고 이후·보증 FAQ' };
export default async function (box, { label }) {
  const [home, cs] = await Promise.all([api.getHome(), list('contents')]), menus = { ...(home.menus || {}) };
  const n = id => cs.filter(c => c.published && c.type === ({ reviews: 'review', guide: 'guide', story: 'story' })[id]).length;
  set(box, html`${head(label, '끄면 고객용 메뉴에서 사라지고, 주소로 들어와도 준비 중으로 안내합니다. 바로 저장됩니다.', html`<a class="btn" href="#/site/preview">미리보기</a>`)}
    <div class="seclist">${SITE_MENU.map(m => html`<div class="secrow" style="grid-template-columns:1fr auto 70px;padding:8px 16px"><b>${m.label}</b><span class="muted">${NOTE[m.id]}${['reviews', 'guide', 'story'].includes(m.id) ? `, 공개 글 ${n(m.id)}건` : ''}</span><label class="sw" style="justify-self:end"><input type="checkbox" data-m="${m.id}" ${menuOn(home, m.id) ? raw('checked') : ''} ${m.core ? raw('disabled') : ''}><i></i><span class="sr">${m.label} 공개</span></label></div>`)}</div>`);
  box.addEventListener('change', async e => { const id = e.target.dataset.m; if (!id) return; menus[id] = e.target.checked; if (!await act(() => api.patchHome({ menus }), '저장했습니다')) { menus[id] = !menus[id]; e.target.checked = menus[id]; } });
}
