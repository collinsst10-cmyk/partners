// PARTNERS REPORT 표시. 고객 화면과 관리자 미리보기가 함께 쓴다
import { html, raw } from './util.js';

export const RS = { ok: '확인 완료(양호)', fair: '보통', check: '확인 필요', note: '특이사항 있음', unknown: '미확인' };
export const RITEMS = { battery: '배터리 상태', charging: '충전(포트·완속·급속)', history: '사고 및 보험 이력', frame: '주요 골격', flood: '침수 및 전손 이력', exterior: '외관(도장·패널·유리·하부)', interior: '실내(시트·오염·냄새)', driving: '주행(소음·진동·조향)', electronics: '전자장치(화면·카메라·센서·공조)', tire: '소모품(타이어·휠·브레이크)', maintenance: '주요 정비 이력', warranty: '보증', software: '하드웨어 및 소프트웨어' };
export const VIEWS = { front: '전면', left: '좌측', right: '우측', rear: '후면' };
export const MARKS = { scratch: '흠집', dent: '찍힘', paint: '도장', wheel: '휠', glass: '유리', other: '기타' };
export const newReport = () => ({ published: false, checkedAt: '', checker: '', items: Object.fromEntries(Object.keys(RITEMS).map(k => [k, { s: 'unknown', note: '' }])),
  marks: [], flaws: [], summary: '', pros: '', cons: '', battery: { method: '', cond: '', doc: '', note: '' } });
export const fillReport = r => { const n = newReport(); return { ...n, ...r, items: { ...n.items, ...r?.items }, battery: { ...n.battery, ...r?.battery } }; };
const ic = { ok: 'M5 12l5 5 9-10', fair: 'M8 12h8', check: 'M12 7v6M12 17h.01', note: 'M12 7v6M12 17h.01', unknown: 'M8 12h8' };
export const badge = s => html`<span class="rs rs--${s}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[s] || ic.unknown}"/></svg>${RS[s] || RS.unknown}</span>`;

export function summaryOf(r) {
  const R = fillReport(r), c = s => Object.values(R.items).filter(x => x.s === s).length;
  return html`<ul class="rsum">${Object.keys(RS).map(s => html`<li class="rs--${s}"><b>${c(s)}</b><span>${RS[s]}</span></li>`)}</ul>${R.flaws.length || R.marks.length ? html`<p class="muted">공개한 사용 흔적 ${R.flaws.length + R.marks.length}건</p>` : ''}`;
}
/* 차량 상태도: 위치를 설명하기 위한 도식. 실제 차량의 형태나 손상 크기를 나타내지 않는다 */
const CAR = {
  front: '<path d="M60 70c10-38 26-46 90-46s80 8 90 46l14 20c8 10 10 22 10 40v22H36v-22c0-18 2-30 10-40z"/><path d="M76 68c8-24 20-30 74-30s66 6 74 30z"/><path d="M48 104l36 10M252 104l-36 10"/>',
  rear: '<path d="M62 70c10-38 26-46 88-46s78 8 88 46l14 20c8 10 10 22 10 40v22H38v-22c0-18 2-30 10-40z"/><path d="M78 66c8-22 20-28 72-28s64 6 72 28z"/><path d="M46 100h44M254 100h-44M96 128h108"/>',
  left: '<path d="M14 118c2-18 10-26 34-30l36-4c28-22 48-34 84-34 40 0 62 14 84 34 22 2 32 10 34 30v18h-28a26 26 0 0 0-52 0H96a26 26 0 0 0-52 0H14z"/><path d="M98 84c18-14 32-22 58-22v22zM166 62c26 0 42 10 58 22h-58z"/><circle cx="70" cy="136" r="22"/><circle cx="232" cy="136" r="22"/>',
};
export function diagram(view, marks, opt = {}) {
  const list = marks.map((m, i) => ({ ...m, n: i + 1 })).filter(m => m.view === view);
  return html`<figure class="cdg" data-view="${view}"><svg viewBox="0 0 300 180" role="img" aria-label="${VIEWS[view]} 상태도, 표시 ${list.length}곳"><g class="cdg__car" ${view === 'right' ? raw('transform="translate(300,0) scale(-1,1)"') : ''}>${raw(CAR[view === 'right' ? 'left' : view])}</g>
    ${list.map(m => html`<g class="cdg__m" transform="translate(${m.x * 3},${m.y * 1.8})"><circle r="11"/><text y="4" text-anchor="middle">${m.n}</text></g>`)}</svg><figcaption>${VIEWS[view]}${opt.hint ? html` <small>${opt.hint}</small>` : ''}</figcaption></figure>`;
}
export const markList = (marks, pic) => marks.length ? html`<ol class="marks">${marks.map(m => html`<li><b>${VIEWS[m.view]} ${MARKS[m.kind] || ''}</b> ${m.note || ''}${m.mid && pic ? html`<button type="button" class="link" data-pic="${m.mid}">사진 보기</button>` : ''}</li>`)}</ol>` : '';
