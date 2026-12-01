// 홈페이지 콘텐츠 관리: 가이드, 이야기, 유튜브, 고객 후기
import { $, html, set, raw, safeUrl, toast } from '../../js/core/util.js';
import { GUIDE_CATS, STORY_CATS, FAQ_CATS, STATUS, fullName, menuOn } from '../../js/core/model.js';
import { ytId } from '../../js/core/public-api.js';
import { fileUrl } from '../../js/core/firebase.js';
import * as api from './api.js';
import { list, save, remove } from './data.js';
import { head, empty, formBox, act, confirmBox, modal, busy } from './kit.js';
import { sortable } from './ui.js';
import { single } from './image.js';

const CFG = {
  faq: { page: 'guide', sub: '확인된 답변만 공개하세요. 테슬라의 기능·보증·정책은 근거와 기준일이 필요합니다.', fields: [{ k: 'category', label: '분류', type: 'select', opts: FAQ_CATS }, { k: 'title', label: '질문', req: 1, w: 1 }, { k: 'body', label: '답변', type: 'area', rows: 8 }, { k: 'basis', label: '근거와 기준일', w: 1, ph: '예: 2026년 12월 테슬라코리아 보증 안내 기준' }] },
  case: { page: 'reviews', sub: '실제로 판매한 차량만, 고객 동의를 받은 내용만 공개할 수 있습니다.', fields: [{ k: 'title', label: '제목', req: 1, w: 1 }, { k: 'vehicleName', label: '차량 모델', req: 1 }, { k: 'date', label: '판매 시기', ph: '예: 2026년 12월' }, { k: 'body', label: '선택 과정과 설명', type: 'area', rows: 7 }, { k: 'permit', label: '고객에게 게시 동의를 받았습니다', type: 'check' }] },
  guide: { page: 'guide', sub: '조건과 시점에 따라 달라지는 내용은 근거와 기준일을 적어 주세요.', fields: [{ k: 'category', label: '주제', type: 'select', opts: GUIDE_CATS }, { k: 'title', label: '제목', req: 1, w: 1 }, { k: 'body', label: '내용', type: 'area', rows: 10 }, { k: 'url', label: '관련 유튜브 링크', w: 1 }, { k: 'basis', label: '근거와 기준일', w: 1, ph: '예: 2026년 12월 테슬라코리아 홈페이지 기준' }] },
  story: { page: 'story', sub: '업체와 대표 소개, 판매 철학을 글로 소개합니다.', fields: [{ k: 'category', label: '구분', type: 'select', opts: STORY_CATS }, { k: 'title', label: '제목', req: 1, w: 1 }, { k: 'body', label: '내용', type: 'area', rows: 10 }] },
  youtube: { page: '', sub: 'HOME에는 위에서부터 4개, 이야기 화면에는 전체가 나옵니다. 영상 속 차량을 연결하면 HOME에서 바로 열 수 있고, 판매되면 비슷한 차량을 안내합니다.', fields: [{ k: 'title', label: '영상 제목', req: 1, w: 1 }, { k: 'url', label: '유튜브 주소', req: 1, w: 1, check: v => ytId(v) ? '' : '유튜브 영상 주소를 확인해 주세요.' }, { k: 'body', label: '한 줄 설명', w: 1 }, { k: 'vehicleId', label: '영상에 나온 차량', type: 'select', first: '연결 안 함', w: 1 }] },
  review: { page: 'reviews', sub: '게시에 동의한 실제 고객의 후기만 공개할 수 있습니다.', fields: [{ k: 'title', label: '제목', req: 1, w: 1 }, { k: 'author', label: '고객 표시 이름', ph: '예: 김**' }, { k: 'vehicleName', label: '구매 차량' }, { k: 'date', label: '작성 시기', ph: '예: 2026년 12월' }, { k: 'body', label: '후기', type: 'area', rows: 7 }, { k: 'permit', label: '고객에게 게시 동의를 받았습니다', type: 'check' }] },
};
export default async function (box, { p, label, alive }) {
  const type = p.type, C = CFG[type]; let L = [], cars = [];
  const home = await api.getHome();
  const load = async () => { L = (await list('contents')).filter(x => x.type === type).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); };
  await load();
  if (type === 'youtube') cars = (await api.listVehicles()).filter(v => !v.isTest && !v.deletedAt);
  const reload = async () => { await load(); if (alive()) draw(); };
  const menuId = ['review', 'case'].includes(type) ? 'reviews' : type === 'faq' ? 'guide' : type === 'youtube' ? null : type;
  async function edit(x = {}) {
    const o = await formBox({ title: x.id ? '수정' : '새로 등록', data: x, del: !!x.id, fields: C.fields.map(f => f.k === 'vehicleId' ? { ...f, opts: Object.fromEntries([...(x.vehicleId && !cars.some(v => v.id === x.vehicleId) ? [[x.vehicleId, '삭제된 차량']] : []), ...cars.map(v => [v.id, `${fullName(v)}, ${v.year || ''}년, ${v.stockNo} (${STATUS[v.status]})`])]) } : f.k === 'url' && !f.check ? { ...f, check: v => !v || ytId(v) ? '' : '유튜브 영상 주소를 확인해 주세요.' } : f) });
    if (!o) return;
    if (o === 'delete') { if (await act(async () => { await remove('contents', x.id); if (x.photoPath) await api.removeSite(x.photoPath); }, '삭제했습니다')) reload(); return; }
    // 차량이 내려간 뒤에도 같은 모델을 안내할 수 있도록 모델명을 함께 남긴다
    if (type === 'youtube') o.vehicleModel = !o.vehicleId ? '' : cars.find(v => v.id === o.vehicleId)?.model || x.vehicleModel || '';
    if (['review', 'case'].includes(type) && !o.permit && x.published) o.published = false;
    if (await act(() => save('contents', x.id, { ...o, type, ...(x.id ? {} : { published: false, order: L.length }) }), x.id ? '저장했습니다' : '비공개로 등록했습니다. 확인 후 공개를 켜 주세요')) reload();
  }
  function draw() {
    set(box, html`${head(label, C.sub, html`<a class="btn" href="#/site/preview">미리보기</a><button class="btn btn--main" type="button" data-add>새로 등록</button>`)}
      ${menuId && !menuOn(home, menuId) ? html`<p class="note">고객용 메뉴에서 꺼져 있어 공개한 글도 보이지 않습니다. <a class="link" href="#/site/menus">메뉴 관리</a></p>` : ''}
      ${L.length ? html`<div class="banners" id="cl">${L.map(x => html`<div class="bn" data-id="${x.id}"><button type="button" class="bn__drag" aria-label="끌어서 순서 변경">⠿</button>${type === 'youtube' ? html`<img src="https://i.ytimg.com/vi/${ytId(x.url)}/mqdefault.jpg" alt="">` : x.photoPath ? html`<img src="${fileUrl(x.photoPath)}" alt="">` : ''}
        <div style="flex:1;min-width:0"><b>${x.title}</b><p class="muted">${[x.category, x.author, x.vehicleName].filter(Boolean).join(', ') || String(x.body || '').slice(0, 60)}</p></div>
        <label class="sw"><input type="checkbox" data-pub ${x.published ? raw('checked') : ''}><i></i><span>공개</span></label>${type === 'youtube' ? '' : html`<label class="btn">사진<input type="file" accept="image/*" data-photo class="sr"></label>`}<button class="btn" type="button" data-e style="margin:0">수정</button></div>`)}</div>` : html`<div class="sec">${empty('등록된 내용이 없습니다')}</div>`}`);
    const cl = $('#cl', box);
    if (cl) sortable(cl, '.bn', '.bn__drag', async ids => { if (ids.join() === L.map(x => x.id).join()) return; if (await act(() => Promise.all(ids.map((id, i) => save('contents', id, { order: i }))), '순서를 바꿨습니다')) reload(); });
  }
  const X = e => L.find(x => x.id === e.target.closest('[data-id]')?.dataset.id);
  box.addEventListener('click', e => { if (e.target.closest('[data-add]')) edit(); else if (e.target.closest('[data-e]')) edit(X(e)); });
  box.addEventListener('change', async e => {
    const x = X(e); if (!x) return;
    if ('pub' in e.target.dataset) {
      if (type === 'faq' && e.target.checked && !(x.body || '').trim()) { e.target.checked = false; return toast('답변을 입력한 뒤 공개해 주세요', 'bad'); }
      if (['review', 'case'].includes(type) && e.target.checked && !x.permit) { e.target.checked = false; return toast('게시 동의를 받은 후기만 공개할 수 있습니다. 수정에서 동의 여부를 확인해 주세요', 'bad'); }
      await act(() => save('contents', x.id, { published: e.target.checked }), e.target.checked ? '공개했습니다' : '비공개로 바꿨습니다'); reload();
    }
    if ('photo' in e.target.dataset) { const f = e.target.files[0]; if (!f) return; await act(async () => { const path = await api.uploadSite('content', await single(f, 1400)); await save('contents', x.id, { photoPath: path }); if (x.photoPath) await api.removeSite(x.photoPath); }, '사진을 저장했습니다'); reload(); }
  });
  draw();
}
