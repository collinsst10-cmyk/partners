// 예시 미리보기의 사진. 실제 사진 대신 그림을 그리고 '예시 이미지'를 새긴다
import { art } from '../../admin/js/shotart.js';

// 차량 그림(js/cars.js)은 일반 스크립트라 필요할 때 한 번만 불러온다
export const ready = () => window.carSVG ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = new URL('../cars.js', import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s);
});
const BG = { silver: ['#59616d', '#1b1e24'], white: ['#4d5a70', '#171b23'], red: ['#5b4247', '#1c1517'], black: ['#7b8189', '#2a2d32'], blue: ['#586579', '#191d26'] };
const PAINT = { silver: '#b4bbc4', white: '#eceff2', red: '#b81822', black: '#25282d', blue: '#2851a6' };
const FRONT = '<path d="M60 70c10-38 26-46 90-46s80 8 90 46l14 20c8 10 10 22 10 40v22H36v-22c0-18 2-30 10-40z"/>';
const at = (svg, x, y, w, h, more = '') => svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${h}" ${more} `);

function body(shot, model, color) {
  const side = at(window.carSVG(model, color), 110, 285, 860, 294);
  if (['f45', 'left'].includes(shot)) return side;
  if (['r45', 'right'].includes(shot)) return `<g transform="translate(1080,0) scale(-1,1)">${side}</g>`;
  if (shot === 'front' || shot === 'rear') return `<svg x="200" y="200" width="680" height="450" viewBox="0 0 300 180"><ellipse cx="150" cy="156" rx="130" ry="9" fill="#000" opacity=".5"/><rect x="42" y="130" width="34" height="28" rx="6" fill="#0a0b0d"/><rect x="224" y="130" width="34" height="28" rx="6" fill="#0a0b0d"/><g fill="${PAINT[color]}">${FRONT}</g><path d="M76 68c8-24 20-30 74-30s66 6 74 30z" fill="#14171c"/>
    ${shot === 'front' ? '<path d="M48 100l38 12-34 4zM252 100l-38 12 34 4z" fill="#f7fbff"/>' : '<path d="M46 98h50v9H48zM254 98h-50v9h48z" fill="#b80d1a"/>'}<rect x="112" y="126" width="76" height="16" rx="3" fill="#f2f3f5"/></svg>`;
  return `<g opacity=".92">${at(art(shot), 220, 140, 640, 480, 'fill="none" stroke="#e8eaee" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"')}</g>`;
}
export function shotSvg({ shot, label, model, color }) {
  const [a, b] = BG[color] || BG.silver;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="810" viewBox="0 0 1080 810"><style>.cone{fill:#fff;opacity:.15;stroke:none}.dot{fill:#fff}.hl{stroke:#ff6b70;stroke-width:1.6}text{font-family:"Malgun Gothic",sans-serif}</style>
  <defs><radialGradient id="bg" cx=".5" cy=".38" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="1080" height="810" fill="url(#bg)"/><rect y="555" width="1080" height="255" fill="#000" opacity=".2"/>
  ${body(shot, model, color)}${shot === "f45" ? "" : `<text x="540" y="690" fill="#fff" fill-opacity=".55" font-size="30" text-anchor="middle">${label}</text>`}
  <g transform="translate(56,112)"><rect width="202" height="54" rx="27" fill="#000" opacity=".55"/><text x="101" y="37" fill="#fff" font-size="27" text-anchor="middle">예시 이미지</text></g></svg>`;
}
export const plainSvg = t => `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><rect width="640" height="640" fill="#2b313b"/><circle cx="320" cy="250" r="90" fill="#56606e"/><path d="M130 560c10-130 90-180 190-180s180 50 190 180z" fill="#56606e"/><text x="320" y="612" font-family="sans-serif" fill="#fff" font-size="30" text-anchor="middle">${t}</text></svg>`;
export const videoSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#222831"/><text x="240" y="300" font-family="sans-serif" fill="#fff" fill-opacity=".7" font-size="20" text-anchor="middle">예시 영상</text></svg>`;
export const docSvg = t => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="#fff"/><text x="300" y="120" font-family="sans-serif" font-size="34" text-anchor="middle">${t}</text><text x="300" y="180" font-family="sans-serif" font-size="24" fill="#b00" text-anchor="middle">예시 문서 (실제 자료 아님)</text><path d="M80 260h440M80 320h440M80 380h440M80 440h300" stroke="#ccc" stroke-width="3"/></svg>`;
