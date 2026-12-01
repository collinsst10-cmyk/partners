// 사진 크기 최적화. 색·흠집을 바꾸는 보정은 하지 않는다. 캔버스로 다시 저장하면서 촬영 위치 등 EXIF 정보는 제거된다.
export const SIZES = { s: 480, m: 1080, l: 2048 };
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  const u = URL.createObjectURL(file);
  try { const i = new Image(); i.src = u; await i.decode(); return i; }
  catch { throw new Error(`${file.name || '사진'}: 이 브라우저에서 열 수 없는 형식입니다. JPG로 변환해 올려 주세요.`); }
  finally { setTimeout(() => URL.revokeObjectURL(u), 10000); }
}
const dims = i => [i.naturalWidth || i.width, i.naturalHeight || i.height];
function draw(img, max, bg) {
  const [w, h] = dims(img), k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(img, 0, 0, c.width, c.height); return c;
}
export function rotate(img) { // 시계 방향 90도
  const [w, h] = dims(img), c = document.createElement('canvas'); c.width = h; c.height = w;
  const x = c.getContext('2d'); x.translate(h, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0); return c;
}
export async function fileHash(file) { try { const b = await crypto.subtle.digest('SHA-256', await file.arrayBuffer()); return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); } catch { return ''; } }
const toBlob = (c, t = 'image/jpeg', q = .85) => new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new Error('사진을 변환하지 못했습니다')), t, q));
export async function sizesFrom(src, sizes = SIZES) {
  const img = src instanceof Blob ? await decode(src) : src, out = {};
  // 큰 사진에서 단계적으로 줄여 선명도를 지킨다
  const L = draw(img, sizes.l, '#fff');
  // 화면용(s, m)은 WebP로 가볍게, 확대용(l)은 상태 확인을 위해 고화질 JPG로 둔다. WebP를 만들 수 없는 브라우저(사파리)에서는 JPG로 저장한다
  for (const [k, n] of Object.entries(sizes)) {
    const c = k === 'l' ? L : draw(L, n); let b = k === 'l' ? null : await toBlob(c, 'image/webp', .82);
    if (b?.type !== 'image/webp') b = await toBlob(c, 'image/jpeg', k === 'l' ? .86 : .82);
    out[k] = b;
  }
  img.close?.();
  return { blobs: out, w: L.width, h: L.height };
}
export async function single(file, max, png) { const i = await decode(file), b = await toBlob(draw(i, max, png ? '' : '#fff'), png ? 'image/png' : 'image/jpeg', .86); i.close?.(); return b; }
// 화면 배경용 사진. WebP를 만들 수 없는 브라우저에서는 JPG로 저장한다
export async function webp(file, max) { const i = await decode(file), c = draw(i, max, '#05070D'); i.close?.(); const b = await toBlob(c, 'image/webp', .82); return b.type === 'image/webp' ? b : toBlob(c, 'image/jpeg', .82); }
export const localUrls = blobs => Object.fromEntries(Object.entries(blobs).map(([k, b]) => [k, URL.createObjectURL(b)]));
export { decode, draw, toBlob };
