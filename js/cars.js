// 실차 사진이 준비되기 전까지 쓰는 측면 일러스트 (왼쪽이 차량 앞)
const PAINT = {
  silver: ['#f4f6f8', '#b4bbc4', '#6b737e', '#343a43'],
  white:  ['#ffffff', '#eceff2', '#b5bcc5', '#767e89'],
  red:    ['#ff5a5f', '#cc1420', '#7c0912', '#3a0408'],
  black:  ['#8b929c', '#3a3f47', '#17191d', '#08090b'],
  blue:   ['#7ea2e6', '#2851a6', '#132c66', '#081535'],
};

// roof: 차체 윗선, glass: 창 윤곽, wheels: [앞, 뒤], r: 바퀴 반지름
const SHAPE = {
  'Model 3': {
    top: 'M24,140 C19,124 24,108 44,99 C78,87 114,81 154,77 C198,52 252,30 318,29 C396,28 462,50 514,73 C540,73 562,76 572,83 C579,100 580,122 576,144',
    glass: 'M180,79 C220,56 268,39 318,38 C384,38 436,53 482,75 C400,81 290,82 180,79Z',
    pillars: 'M326,38 L332,81', wheels: [128, 468], r: 42, belt: 'M60,108 C180,94 400,90 566,98',
  },
  'Model Y': {
    top: 'M24,138 C18,118 24,99 46,91 C78,80 112,74 150,69 C196,40 254,17 326,16 C404,15 476,34 530,62 C552,64 570,70 575,78 C582,98 581,122 576,144',
    glass: 'M176,71 C220,43 274,26 326,26 C394,26 456,40 504,64 C408,74 290,75 176,71Z',
    pillars: 'M326,26 L334,74 M440,36 L462,68', wheels: [126, 470], r: 46, belt: 'M58,100 C180,87 400,83 570,92',
  },
  'Model S': {
    top: 'M18,140 C13,124 18,109 40,101 C78,90 122,84 168,80 C216,54 270,35 334,34 C410,33 472,52 524,74 C550,75 574,78 583,85 C590,102 590,124 586,144',
    glass: 'M194,82 C238,58 284,44 334,43 C396,43 448,55 494,77 C408,84 300,85 194,82Z',
    pillars: 'M340,43 L348,83', wheels: [128, 478], r: 43, belt: 'M54,110 C190,96 420,92 580,99',
  },
  'Model X': {
    top: 'M18,138 C12,116 18,95 42,87 C76,76 112,70 150,65 C198,31 256,10 330,9 C412,8 486,28 542,56 C564,58 582,64 587,72 C594,94 593,122 588,144',
    glass: 'M178,67 C224,36 278,19 330,19 C404,19 466,34 516,59 C416,71 298,72 178,67Z',
    pillars: 'M318,19 L326,71 M446,29 L468,64', wheels: [126, 478], r: 48, belt: 'M54,97 C190,83 420,79 582,88',
  },
};

let carSeq = 0;
function carSVG(model, color, label) {
  const s = SHAPE[model], p = PAINT[color], u = 'c' + (++carSeq);
  const [a, b] = s.wheels, R = s.r + 5, cy = 194 - s.r, base = 162;
  const dx = Math.sqrt(R * R - (base - cy) ** 2);
  const body = `${s.top} C574,154 572,158 566,${base} L${b + dx},${base} A${R},${R} 0 1 0 ${b - dx},${base} L${b - dx - 6},170 L${a + dx + 6},170 L${a + dx},${base} A${R},${R} 0 1 0 ${a - dx},${base} L42,${base} C30,158 26,150 24,140Z`;
  const spokes = Array.from({ length: 10 }, (_, i) =>
    `<path d="M-2.2,-7 L-3.6,-${s.r * 0.72} L3.6,-${s.r * 0.72} L2.2,-7Z" transform="rotate(${i * 36})"/>`).join('');
  const wheel = x => `<g transform="translate(${x},${cy})">
    <circle r="${s.r}" fill="#0a0b0d"/><circle r="${s.r - 1}" fill="none" stroke="#33373e" stroke-width="1"/>
    <circle r="${s.r * 0.77}" fill="#1a1d22"/><circle r="${s.r * 0.46}" fill="#3a3e45"/>
    <path d="M${s.r * 0.3},-${s.r * 0.36} A${s.r * 0.47},${s.r * 0.47} 0 0 1 ${s.r * 0.3},${s.r * 0.36}" fill="none" stroke="#d5101f" stroke-width="5"/>
    <g fill="#8d949e">${spokes}</g><circle r="${s.r * 0.75}" fill="none" stroke="#a3aab4" stroke-width="2"/><circle r="6.500" fill="#2a2e35"/></g>`;
  return `<svg viewBox="0 0 604 206" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
  <defs>
    <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset=".44" stop-color="${p[1]}"/><stop offset=".56" stop-color="${p[0]}"/><stop offset=".66" stop-color="${p[1]}"/><stop offset=".86" stop-color="${p[2]}"/><stop offset="1" stop-color="${p[3]}"/></linearGradient>
    <linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a525e"/><stop offset=".45" stop-color="#14171c"/><stop offset="1" stop-color="#22272f"/></linearGradient>
    <radialGradient id="${u}s"><stop offset="0" stop-color="#000" stop-opacity=".65"/><stop offset=".7" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="302" cy="192" rx="300" ry="13" fill="url(#${u}s)"/>
  <path d="M${a},120 H${b} V172 H${a}Z" fill="#050607"/><circle cx="${a}" cy="${cy}" r="${R + 1}" fill="#050607"/><circle cx="${b}" cy="${cy}" r="${R + 1}" fill="#050607"/>
  <path d="${body}" fill="url(#${u}b)"/>
  <path d="${s.glass}" fill="url(#${u}g)"/>
  <path d="${s.pillars}" stroke="#050607" stroke-width="6" fill="none"/>
  <path d="${s.belt}" stroke="${p[0]}" stroke-opacity=".75" stroke-width="1.4" fill="none"/>
  <g fill="none" stroke="${p[3]}" stroke-opacity=".5" stroke-width="1.1">
    <path d="M188,84 C182,108 186,140 194,164"/><path d="M332,84 C340,110 338,140 332,166"/><path d="M${b - 20},82 C${b - 14},92 ${b - 22},104 ${b - 34},112"/>
  </g>
  <path d="M206,160 C300,154 350,154 ${b - R - 4},158" stroke="${p[3]}" stroke-opacity=".7" stroke-width="2" fill="none"/>
  <g fill="${p[3]}" fill-opacity=".65"><rect x="292" y="103" width="28" height="3.600" rx="1.800"/><rect x="${b - 60}" y="101" width="28" height="3.600" rx="1.800"/></g>
  <path d="M194,84 C194,74 202,71 214,72 C222,73 222,82 216,86 C208,88 198,88 194,84Z" fill="${p[2]}"/>
  <path d="M40,106 C58,100 78,97 94,97 C84,105 64,112 38,115Z" fill="#f7fbff"/><path d="M40,106 C58,100 78,97 94,97 C84,105 64,112 38,115Z" fill="none" stroke="#1a1d22" stroke-width="1.200"/>
  <path d="M572,94 C556,94 544,97 534,102 C548,106 562,107 576,106Z" fill="#b80d1a"/>
  <path d="M26,142 C40,146 56,147 ${a - R - 2},146 L${a - R - 4},158 L42,160 C32,156 28,150 26,142Z" fill="#0a0b0d" fill-opacity=".75"/>
  ${wheel(a)}${wheel(b)}
</svg>`;
}
