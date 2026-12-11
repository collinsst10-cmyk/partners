// 주요 옵션 공통 실사 사진: 모델·세대·옵션별 한 장. 매물 옵션에 같은 이름이 있으면 고객 상세에 자동으로 붙는다
// 차량에 직접 찍은 옵션 사진(사진 분류 '주요 옵션', 설명에 옵션 이름)이 있으면 그 사진이 먼저 나온다
import { $, html, set, raw, toast } from '../../js/core/util.js';
import { fileUrl } from '../../js/core/firebase.js';
import { OPT_CATALOG, OPT_MODELS, GENS } from '../../js/core/options.js';
import * as api from './api.js';
import { webp } from './image.js';
import { head, act, confirmBox } from './kit.js';

export default async function (box, { label }) {
  let model = OPT_MODELS[0], gen = '1', items = { ...((await api.getOptionArt())?.items || {}) };
  const key = k => `${model}|${gen}|${k}`;
  const draw = () => set(box, html`${head(label, '같은 모델·같은 세대에만 붙습니다. 사용 권한이 있는 사진만 올려 주세요. 고객 화면에는 ‘참고 사진’으로 표시됩니다.')}
    <div class="sec"><div class="seg" role="group" aria-label="모델">${OPT_MODELS.map(m => html`<button type="button" data-m="${m}" aria-pressed="${m === model}">${m}</button>`)}</div>
    <div class="seg" role="group" aria-label="세대" style="margin-top:8px">${GENS[model].map(([g, l]) => html`<button type="button" data-g="${g}" aria-pressed="${g === gen}">${l}</button>`)}</div></div>
    <div class="sec"><ul class="oart">${OPT_CATALOG.map(([k, n, t]) => { const x = items[key(k)]; return html`<li><figure>${x?.path ? html`<img src="${fileUrl(x.path)}" alt="" loading="lazy">` : html`<span class="muted">사진 없음</span>`}</figure><b>${n}</b><small>${['', '고가 옵션', '차별화 사양', '프리미엄 기능', '주요 편의', '일반'][t]}${x?.credit ? ` · ${x.credit}` : ''}</small>
      <span class="ph__btns"><label class="btn">${x?.path ? '교체' : '올리기'}<input type="file" accept="image/*" class="sr" data-up="${k}"></label>${x?.path ? html`<button class="btn btn--bad" type="button" data-del="${k}">삭제</button>` : ''}</span></li>`; })}</ul></div>
    <style>.oart{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;list-style:none;padding:0}.oart figure{margin:0;aspect-ratio:4/3;border-radius:8px;overflow:hidden;background:#eef1f5;display:grid;place-items:center}.oart img{width:100%;height:100%;object-fit:cover}.oart b{display:block;margin-top:6px}.oart small{display:block;color:#6b7280;margin-bottom:6px}</style>`);
  draw();
  box.onclick = async e => {
    const m = e.target.closest('[data-m]'), g = e.target.closest('[data-g]'), d = e.target.closest('[data-del]');
    if (m) { model = m.dataset.m; gen = '1'; return draw(); }
    if (g) { gen = g.dataset.g; return draw(); }
    if (d && await confirmBox('이 사진을 지울까요?', '고객 상세의 옵션 칸은 이름만 남습니다.')) { const k = key(d.dataset.del), old = items[k]; delete items[k]; if (await act(() => api.saveOptionArt(items, old?.path), '지웠습니다')) draw(); }
  };
  box.onchange = async e => {
    const i = e.target.closest('[data-up]'); if (!i?.files[0]) return;
    const credit = (prompt('사진 출처나 사용 권한을 적어 주세요 (예: 직접 촬영)', '직접 촬영') || '').trim().slice(0, 40);
    if (!credit) return toast('출처를 적어야 올릴 수 있습니다', 'bad');
    const k = key(i.dataset.up), old = items[k]?.path, blob = await webp(i.files[0], 960);
    if (await act(async () => { items[k] = { path: await api.uploadSite(`opt_${i.dataset.up}`, blob), credit }; await api.saveOptionArt(items, old); }, '올렸습니다')) draw();
  };
}
