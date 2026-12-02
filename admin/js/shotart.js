// 권장 촬영 구도 그림. 외관은 위에서 본 차(왼쪽이 앞)와 카메라 위치, 나머지는 찍을 대상을 선으로 나타낸다
const car = '<path d="M21 23q-3 7 0 14q2 3 7 3h26q4 0 5-3q2-7 0-14q-1-3-5-3H28q-5 0-7 3z"/><path d="M32 24q-3 6 0 12l5-1.5q-1-4.5 0-9zM52 25q2 5 0 10l-4-1q.8-4 0-8z"/>';
const cam = (x, y) => {
  const a = Math.atan2(30 - y, 40 - x), p = d => `${(x + Math.cos(a + d) * 17).toFixed(1)} ${(y + Math.sin(a + d) * 17).toFixed(1)}`;
  return `<path class="cone" d="M${x} ${y}L${p(-.42)}L${p(.42)}z"/><circle class="dot" cx="${x}" cy="${y}" r="3"/>`;
};
const flaw = extra => `<path d="M14 40V30q1-4 6-5l8-1q8-8 14-8h8q8 0 13 8l4 2q3 2 3 6v8z"/><circle cx="25" cy="41" r="5"/><circle cx="58" cy="41" r="5"/>${extra}`;
const wheel = '<circle cx="40" cy="30" r="17"/><circle cx="40" cy="30" r="11"/><circle cx="40" cy="30" r="2.5"/><path d="M40 27.5V19M42.4 29.2l8-2.7M41.5 32l5 6.8M38.5 32l-5 6.8M37.6 29.2l-8-2.7"/>';
const ART = {
  f45: cam(8, 52) + car, r45: cam(72, 52) + car, front: cam(6, 30) + car, rear: cam(74, 30) + car, left: cam(40, 56) + car, right: cam(40, 4) + car, wheel,
  dash: '<path d="M10 26q30-9 60 0v10H10z"/><path d="M33 24.5h15v10H33z"/><circle cx="22" cy="36" r="8"/><path d="M14 36h16M22 36v8"/>',
  steer: '<circle cx="40" cy="30" r="17"/><path d="M24 27q16-5 32 0M24 33h10l3 4v9M56 33H46l-3 4v9"/><rect x="34" y="26" width="12" height="11" rx="4"/>',
  display: '<rect x="18" y="14" width="44" height="28" rx="3"/><path d="M36 42l-2 6h12l-2-6M30 14v28M36 22h20M36 28h14M36 34h17"/>',
  seatf: '<path d="M22 46V32q0-3 3-3h9q3 0 3 3v14zM24 29l1-14q.5-3 3-3h3q3 0 3.5 3l1 14M43 46V32q0-3 3-3h9q3 0 3 3v14zM45 29l1-14q.5-3 3-3h3q3 0 3.5 3l1 14"/>',
  seatr: '<path d="M14 46V36q0-3 3-3h46q3 0 3 3v10zM18 33V19q0-4 4-4h36q4 0 4 4v14M33 15v18M47 15v18"/>',
  roof: '<path d="M20 48q-3-18 2-36h36q5 18 2 36z"/><path d="M27 42q-2-12 1-25h24q3 13 1 25z"/><path d="M33 36l10-13M40 37l7-9"/>',
  trunk: '<path d="M18 46V28l6-2h32l6 2v18zM24 26l4-16h30l-2 16"/><path d="M26 46V36h28v10"/>',
  frunk: '<path d="M16 46V32q2-5 8-6h32q6 1 8 6v14zM24 26l-6-14h32l6 14"/><path d="M28 46v-7h24v7"/>',
  charge: '<rect x="26" y="12" width="28" height="36" rx="8"/><circle cx="35" cy="23" r="2.5"/><circle cx="45" cy="23" r="2.5"/><circle cx="40" cy="31" r="2.5"/><path d="M34 40h12"/>',
  option: '<path d="M16 20h30M54 20h10M16 30h8M32 30h32M16 40h26M50 40h14"/><circle cx="50" cy="20" r="4"/><circle cx="28" cy="30" r="4"/><circle cx="46" cy="40" r="4"/>',
  battery: '<rect x="18" y="20" width="40" height="21" rx="3"/><path d="M62 27v7M24 26v9M30 26v9M36 26v9M42 26v9"/>',
  scratch: flaw('<path class="hl" d="M30 29l8-4M33 34l12-6"/>'),
  dent: flaw('<circle class="hl" cx="43" cy="30" r="5"/><path class="hl" d="M41 29q2 3 4 0"/>'),
  wheeldmg: wheel + '<path class="hl" d="M52 41l5 5M55 37l6 3M48 45l2 6"/>',
  intdmg: '<path d="M28 46V34q0-4 4-4h16q4 0 4 4v12zM31 30l1-15q.5-4 4-4h8q3.5 0 4 4l1 15"/><circle class="hl" cx="42" cy="20" r="3.5"/><path class="hl" d="M36 38l7 3"/>',
  seatdmg: '<path d="M26 46V33q0-4 4-4h20q4 0 4 4v13zM29 29l1.5-16q.5-4 4.5-4h10q4 0 4.5 4L51 29"/><path class="hl" d="M34 36l5 2l3-3l5 2M37 16q3 2 6 0"/>',
  flawetc: '<path d="M40 10l22 38H18z"/><path class="hl" d="M40 23v13M40 41v1"/>',
};
export const art = k => ART[k] ? `<svg class="art" viewBox="0 0 80 60" aria-hidden="true">${ART[k]}</svg>` : '';
