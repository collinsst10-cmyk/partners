// 차량 영상(업무앱 사진 단계): 유튜브 '일부 공개' 링크를 붙여 넣고 종류 버튼을 누르면 그 이름이 제목이 된다.
// 저장은 기존 필드 그대로: 첫 영상 = videoUrl·videoTitle·videoKind, 나머지 = videoMore('제목 | 링크' 한 줄씩). 고객 상세 05 화면이 이 값을 읽는다
import { html, set, $, toast } from '../../js/core/util.js';
import { ytId } from '../../js/core/public-api.js';
import * as api from '../../admin/js/api.js';
import { sheet } from './ui.js';

export const KINDS = [['외관', '외관 영상'], ['실내', '실내 영상'], ['주행', '주행 영상'], ['충전', '충전 영상'], ['기능', '기능 작동 영상']];
export function videosOf(v) {
  const first = v.videoUrl ? [{ url: v.videoUrl, title: v.videoTitle || '', model: v.videoKind === 'model' }] : [];
  const more = String(v.videoMore || '').split(/\n+/).map(s => { const [a, b] = s.includes('|') ? s.split('|') : ['', s]; return { url: b.trim(), title: a.trim() }; }).filter(x => x.url);
  return [...first, ...more];
}
// 붙여 넣은 링크가 맞는 영상인지 바로 보이게 썸네일을 보여 준다(차와 무관한 영상이 잘못 올라가는 것을 막음)
const thumbOf = u => { const id = ytId(u); return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : ''; };
const pvOf = u => thumbOf(u) ? html`<img src="${thumbOf(u)}" alt=""><p><b>이 영상이 맞는지 확인하세요</b><span>${/\/shorts\//.test(u) ? '세로 영상 · 고객 화면에 세로 카드로 보여요' : '고객 화면에 이 장면이 크게 보여요'}</span></p>` : '';
const patchOf = (list, v) => ({ videoUrl: list[0]?.url || '', videoTitle: list[0]?.title || '', videoKind: list[0] ? (list[0].model ? 'model' : 'car') : (v.videoKind || 'car'), videoMore: list.slice(1).map(x => `${x.title} | ${x.url}`).join('\n') });

// v: 지금 차량, onSaved(새 차량 값)
export function videoSheet(vid, v, onSaved) {
  let list = videosOf(v), kind = '', url = '', busy = false;
  const d = sheet(html`<div id="vds"></div>`), box = $('#vds', d);
  const draw = () => {
    const id = ytId(url);
    set(box, html`<h2>차량 영상</h2><p class="muted small">유튜브에 '일부 공개'로 올린 뒤 링크를 붙여 넣으세요. 고객은 우리 화면 안에서 재생해요.</p>
      ${list.length ? html`<ol class="vds__l">${list.map((x, i) => html`<li><img class="vds__th" src="${thumbOf(x.url)}" alt="" loading="lazy"><span class="vds__k">${i ? x.title || '영상' : html`<em>대표</em>${x.title || '영상'}`}</span><span class="vds__u">${x.url.replace(/^https?:\/\/(www\.)?/, '')}</span>${i ? html`<button type="button" data-up="${i}" aria-label="대표 영상으로">대표로</button>` : ''}<button type="button" data-rm="${i}" aria-label="삭제">삭제</button></li>`)}</ol>` : html`<p class="note small">아직 등록한 영상이 없어요. 영상이 있으면 고객 상세에 '영상으로 보는 이 차량' 화면이 생겨요.</p>`}
      <label class="vds__in"><input type="url" inputmode="url" placeholder="https://youtu.be/…" value="${url}" data-url aria-label="유튜브 링크"><button type="button" data-paste>붙여넣기</button></label>
      <div class="vds__pv" data-pv ${thumbOf(url) ? '' : 'hidden'}>${pvOf(url)}</div>
      <p class="note note--bad small" data-bad ${url && !id ? '' : 'hidden'}>유튜브 링크만 넣을 수 있어요.</p>
      <div class="vds__k5" role="group" aria-label="영상 종류">${KINDS.map(([k]) => html`<button type="button" data-kind="${k}" aria-pressed="${kind === k}">${k}</button>`)}</div>
      <div class="vds__f"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" data-add ${id && kind && !busy ? '' : 'disabled'}>${busy ? '저장 중' : '영상 추가'}</button></div>`);
  };
  async function save(next, msg) {
    busy = true; draw();
    try { const p = patchOf(next, v); await api.quick(vid, p); Object.assign(v, p); list = next; onSaved?.(v); toast(msg, 'good'); url = ''; kind = ''; }
    catch (e) { console.error(e); toast('저장하지 못했습니다. 다시 시도해 주세요', 'bad'); }
    busy = false; draw();
  }
  // 입력 중에는 다시 그리지 않는다(다시 그리면 바로 누른 종류 버튼이 사라져 눌리지 않음)
  d.addEventListener('input', e => { if (!e.target.matches('[data-url]')) return; url = e.target.value.trim(); $('[data-add]', box).disabled = !(ytId(url) && kind) || busy; $('[data-bad]', box).hidden = !url || !!ytId(url); const pv = $('[data-pv]', box); if (pv.dataset.u !== ytId(url)) { pv.dataset.u = ytId(url); set(pv, pvOf(url)); pv.hidden = !ytId(url); } });
  d.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || busy) return; const x = b.dataset;
    if ('paste' in x) { try { url = (await navigator.clipboard.readText()).trim(); } catch { toast('붙여넣기를 허용하지 않았어요. 칸을 길게 눌러 붙여 넣어 주세요'); } return draw(); }
    if (x.kind) { kind = x.kind; return draw(); }
    if ('add' in x) { const t = KINDS.find(k => k[0] === kind)[1], n = list.filter(y => y.title.startsWith(t)).length; return save([...list, { url, title: n ? `${t} ${n + 1}` : t }], '영상을 추가했어요'); }
    if (x.rm) { const i = +x.rm; return save(list.filter((_, j) => j !== i), '영상을 뺐어요'); }
    if (x.up) { const i = +x.up; return save([list[i], ...list.filter((_, j) => j !== i)], '대표 영상으로 바꿨어요'); }
  });
  draw();
}
