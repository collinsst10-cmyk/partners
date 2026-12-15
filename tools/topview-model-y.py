# 대표 직접 점검용 Model Y 정수직 탑뷰 렌더러(구형 2020~2024 / 주니퍼 2025~): 높이 지도 → 법선 → 스튜디오 조명. 단위 mm, 차 앞이 위
# 사용: pip install numpy pillow scipy; python3 tools/topview-model-y.py 1.2 out.png 640 [--gen2] → WebP(q88)로 바꿔 assets/inspect/model-y-1.webp(구형)·model-y-2.webp(주니퍼)
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator

S = float(sys.argv[1]) if len(sys.argv) > 1 else 0.5      # px/mm (렌더 해상도)
OUT = sys.argv[2] if len(sys.argv) > 2 else 'out.png'
FINAL_W = int(sys.argv[3]) if len(sys.argv) > 3 else 0
L, HW, M = 4751.0, 1064.5, 10.0
G2 = '--gen2' in sys.argv                                  # 주니퍼: 앞뒤 일자 라이트 바, 각진 코, 보닛 라인이 앞으로 모임
Wp, Hp = int(round((2 * HW + 2 * M) * S)), int(round((L + 2 * M) * S))
ys = (np.arange(Wp) + .5) / S - HW - M
xs = (np.arange(Hp) + .5) / S - M
Y, X = np.meshgrid(ys.astype(np.float32), xs.astype(np.float32))
AY = np.abs(Y)

def P(pts): return PchipInterpolator(*zip(*pts), extrapolate=False)
def f(pts, x=X):
    p = P(pts); a, b = pts[0], pts[-1]
    r = p(np.clip(x, a[0], b[0])); return r.astype(np.float32)
def curve(pts, n=600):
    pts = np.array(pts, float); t = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    tt = np.linspace(0, t[-1], n); return np.c_[PchipInterpolator(t, pts[:, 0])(tt), PchipInterpolator(t, pts[:, 1])(tt)]
def to_px(pts): return [((y + HW + M) * S, (x + M) * S) for x, y in pts]
def mask(polys):
    im = Image.new('L', (Wp, Hp), 0); d = ImageDraw.Draw(im)
    for p in polys: d.polygon(to_px(p), fill=255)
    return np.asarray(im, np.float32) / 255
def sym(half): half = [tuple(p) for p in half]; return [half + [(x, -y) for x, y in reversed(half)]]   # 중심선에서 시작·끝나는 반쪽 → 닫힌 도형
def both(poly): return [poly, [(x, -y) for x, y in poly]]                                             # 한쪽 도형 → 좌우
def band(ptsA, ptsB): a, b = curve(ptsA), curve(ptsB); return [tuple(p) for p in a] + [tuple(p) for p in b[::-1]]
def lines(segs, w):
    im = Image.new('L', (Wp, Hp), 0); d = ImageDraw.Draw(im)
    for s in segs: d.line(to_px(s), fill=255, width=max(1, int(round(w * S))), joint='curve')
    return ndi.gaussian_filter(np.asarray(im, np.float32) / 255, 0.7 * max(1, S * 2))
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def win(x, a, b, s): return sstep(a - s, a + s, x) * (1 - sstep(b - s, b + s, x))
def blur(a, mm): return ndi.gaussian_filter(a, mm * S)
def edt(m): return ndi.distance_transform_edt(m > .5).astype(np.float32) / S

# ---------- 평면 윤곽 ----------
NOSE = [(0, 0), (8, 235), (30, 440), (90, 620), (200, 758), (360, 842), (600, 893)] if G2 else [(0, 0), (8, 190), (38, 390), (105, 570), (215, 715), (380, 815), (600, 884)]
TAIL = [(4300, 940), (4490, 902), (4625, 835), (4712, 690), (4745, 450), (4750, 200), (4751, 0)] if G2 else [(4300, 938), (4480, 893), (4610, 808), (4700, 650), (4741, 430), (4750, 200), (4751, 0)]
OUTL = NOSE + [(850, 934), (1000, 946), (1250, 936), (1700, 925), (2400, 927), (3100, 942), (3550, 960), (3800, 968), (4100, 958)] + TAIL
body = mask(sym(curve(OUTL)))
dO = edt(body)
Wx = np.maximum(body.sum(1, keepdims=True) / (2 * S), 1)

# ---------- 하체(보닛·어깨·데크) 높이 ----------
Zc = f(([(0, 560), (85, 700), (125, 808), (220, 835)] if G2 else [(0, 640), (120, 722), (200, 795)]) + [ (500, 890), (900, 965), (1250, 1030), (2000, 1045), (3000, 1070), (3700, 1105), (4250, 1150), (4430, 1168), (4480, 1120), (4530, 900), (4620, 800), (4751, 650)])
Z = Zc - 75 * (AY / Wx) ** 2.2
Rr = f([(0, 150), (900, 120), (1500, 96), (3400, 96), (4200, 130), (4751, 160)]); t = np.clip(dO / Rr, 0, 1); Z -= 430 * (1 - np.sqrt(1 - (1 - t) ** 2))
Z += 24 * np.exp(-((AY - .78 * Wx) / 110) ** 2) * win(X, 380, 1330, 170)                      # 펜더 능선

Z += 7 * np.exp(-((AY - np.interp(X, [250, 1190], [320, 470])) / 60) ** 2) * win(X, 360, 1130, 160)   # 보닛 캐릭터 라인

# ---------- 캐빈(유리·루프): 앞·뒤·옆 세 면의 최소값 ----------
bW = f([(1190, 790), (1420, 826), (1700, 836), (2400, 838), (3100, 834), (3600, 816), (3900, 784), (4150, 738), (4330, 684), (4415, 625)])     # 벨트라인 반폭
tW = f([(1190, 575), (2075, 585), (2250, 628), (2600, 638), (3000, 624), (3400, 592), (3700, 550), (4415, 530)])                               # 루프 가장자리 반폭
xb = 1190 + .00033 * Y * Y; xt = 2075 + .00017 * Y * Y; xrt = 3705 - .00010 * Y * Y; xrb = 4415 - .00012 * Y * Y
sf = np.clip((X - xb) / (xt - xb), 0, 1); sr = np.clip((xrb - X) / (xrb - xrt), 0, 1); ss = np.clip((bW - AY) / (bW - tW), 0, 1)
e = 1e-4; p = 9
sm = ((sf + e) ** -p + (sr + e) ** -p + (ss + e) ** -p) ** (-1 / p)
sm = np.clip(sm, 0, 1); prof = 1 - (1 - sm) ** 1.55
Zroof = f([(1180, 1490), (2080, 1568), (2400, 1622), (2800, 1620), (3200, 1594), (3600, 1548), (3700, 1528), (4420, 1490)]) - 40 * (AY / 600) ** 2
Zbelt = Zc - 25
Z = np.maximum(Z, Zbelt + (Zroof - Zbelt) * prof)

# ---------- 사이드미러 ----------
MIR = [(x + 130, y) for x, y in [(1618, 902), (1608, 960), (1616, 1020), (1646, 1056), (1700, 1064), (1742, 1044), (1756, 985), (1750, 930), (1740, 902)]]
mir = (blur(mask(both(MIR)), 10) > .5).astype(np.float32); dM = edt(mir)
stalk = mask(both([(1772, 880), (1772, 915), (1856, 915), (1856, 880)]))
Z = np.where(mir > 0, np.maximum(Z, 985 + 45 * np.sqrt(1 - (1 - np.clip(dM / 26, 0, 1)) ** 2)), Z)
alpha = np.clip(body + mir + stalk, 0, 1)

Z = blur(Z, 7)
dZx, dZy = np.gradient(Z, 1 / S)
def normal(k):
    nz = 1 / np.sqrt(1 + (k * dZx) ** 2 + (k * dZy) ** 2); return -k * dZx * nz, -k * dZy * nz, nz
nx, ny, nz = normal(1)
ex, ey, ez = normal(2.4)                                                                    # 완만한 곡면이 읽히게 음영용 법선만 강조

# ---------- 재질 영역 ----------
rnd = lambda m, mm=12: (blur(m.astype(np.float32), mm) > .5).astype(np.float32)
front, rear, side = (sf <= np.minimum(sr, ss)), (sr < np.minimum(sf, ss)), (ss < np.minimum(sf, sr))
wind = rnd(front & (sf > .045) & ((ss - sf > .075) | (AY < tW - 58)) & (X < xt + 8))
roofg = rnd((AY < tW - 58) & (X > xt + 8) & (X < 3668 - .0001 * Y * Y))
rg = f([(3640, 490), (3900, 518), (4200, 542), (4340, 545)])
rearg = rnd((X > 3660 - .0001 * Y * Y) & (sr > .07) & (AY < rg) & (X < 4400))
dl = np.interp(X, [3600, 3960], [0, 1]); cut = tW + 40 + (bW - tW - 40) * np.clip(dl, 0, 1) ** 1.3
sideg = rnd(side & (ss > .06) & (ss < .90) & (sf - ss > .07) & (AY > cut) & (X < 3965), 8)
fr = rnd(np.clip(wind + roofg, 0, 1), 26); wind, roofg = wind * fr + (fr - np.clip(wind + roofg, 0, 1)) * (X < xt + 8), roofg
glass = np.clip(fr + rearg + sideg, 0, 1)
cowl = rnd((X > xb - 50) & (X < xb + .045 * (xt - xb) + 6) & (AY < 800), 6)
HL_IN = [(290, 500), (350, 548), (470, 625), (600, 705), (730, 790), (815, 872)]
HL_OUT = [(290, 500), (300, 640), (372, 745), (480, 815), (600, 858), (710, 884), (815, 892)]
head = rnd(mask(both(band(HL_IN, HL_OUT))), 9) * (not G2)
bar = (rnd((dO > 114) & (dO < 130) & (X < 430) & (body > .5), 3) if G2 else np.zeros_like(X))        # 앞 라이트 바
TL_A = [(4462, 500), (4476, 640), (4468, 760), (4425, 850), (4340, 912)]
TL_B = [(4436, 500), (4428, 640), (4412, 750), (4374, 826), (4316, 880)]
if G2:                                                                                       # 뒤 일자 램프 하우징(스포일러 아래)
    TL_A = [(4542, 0), (4538, 400), (4516, 650), (4468, 800), (4385, 882), (4335, 906)]
    TL_B = [(4500, 0), (4496, 400), (4476, 640), (4430, 772), (4358, 842), (4324, 866)]
tail = rnd(mask(both(band(TL_A, TL_B))), 8)

# ---------- 유리 너머 실내(아주 어둡게) ----------
def rrect(x0, x1, y0, y1): return ((X > x0) & (X < x1) & (AY > y0) & (AY < y1)).astype(np.float32)
inner = np.full_like(X, .010)
inner = np.maximum(inner, .030 * ((X > xb + 70) & (X < 1830 - .00022 * Y * Y) & (AY < 730)))             # 대시보드
inner = np.maximum(inner, .034 * rrect(2230, 2790, 150, 590)); inner = np.maximum(inner, .046 * rrect(2760, 2930, 190, 550))   # 앞좌석·등받이
inner = np.maximum(inner, .058 * rrect(2850, 2935, 270, 470))                                            # 헤드레스트
inner = np.maximum(inner, .034 * rrect(3300, 3780, 0, 640)); inner = np.maximum(inner, .046 * rrect(3740, 3880, 0, 650))
inner = np.maximum(inner, .058 * rrect(3800, 3885, 300, 480))
inner = blur(inner, 34)
trans = wind * .8 + roofg * .14 + rearg * .3 + sideg * .2

# ---------- 조명 ----------
def env(rx, ry, rz):
    box = sstep(.55, .98, rz) * (1 - .45 * sstep(.0, .45, np.abs(ry))) * (1 - .45 * sstep(-.25, .45, rx))   # 머리 위 소프트박스(좌우·뒤로 갈수록 약하게)
    return .06 + .80 * box + .30 * sstep(.84, .93, rz) * (1 - .5 * sstep(-.2, .4, rx)) + .16 * sstep(.05, .7, rz) * (1 - sstep(.55, .98, rz))
def refl(nx, ny, nz): return 2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1
E = env(*refl(nx, ny, nz)); Ee = env(*refl(ex, ey, ez))
ao = 1 - np.clip((blur(Z, 70) - Z) / 240, 0, .5)
fres = .045 + .955 * (1 - nz) ** 5

diff = .15 + .85 * np.clip(ez, 0, 1) ** 1.2
diff *= 1 - .10 * np.clip(-ex, 0, 1) - .05 * np.clip(ex, 0, 1)                                # 앞뒤로 살짝 다른 밝기
lum = diff * ao * .93 + fres * Ee * .45
tintS, tintL = np.array([.84, .87, .94], np.float32), np.array([1.0, 1.0, 1.0], np.float32)   # 그늘은 차갑게
k = np.clip(lum / .9, 0, 1)[..., None]
paint = lum[..., None] * (tintS + (tintL - tintS) * k)

gl = (inner * trans)[..., None] * np.array([.95, .98, 1.0], np.float32) + .006 + (fres * Ee * 1.25)[..., None] * np.array([.90, .95, 1.0], np.float32)
blk = np.stack([np.full_like(nz, .022)] * 3, -1) + (fres * E * .2)[..., None]
dH = edt(head)
hin = ndi.distance_transform_edt(1 - (lines([curve(HL_IN), curve(HL_IN) * [1, -1]], 4) > .3)).astype(np.float32) / S
hb = .016 + .050 * sstep(0, 55, dH) * sstep(120, 30, hin)                                     # 렌즈 안쪽 반사판
for cx, cy, r in ((455, 705, 30), (585, 790, 27)):                                            # 프로젝터 렌즈 2개
    d = np.hypot(X - cx, AY - cy); hb = np.where(d < r, .012 + .16 * np.exp(-((d - r + 6) / 4) ** 2) + .08 * np.exp(-(np.hypot(X - cx + 8, AY - cy + 8) / 6) ** 2), hb)
hl = hb[..., None] * np.array([.95, .98, 1.0], np.float32) + (fres * E * .9)[..., None] + (.80 * np.exp(-((hin - 15) / 5.5) ** 2) * (dH > 6))[..., None]
hl = hl * sstep(0, 7, dH)[..., None]
dT = edt(tail)
tl = np.array([.17, .006, .010], np.float32) * (.45 + .9 * sstep(0, 18, dT))[..., None] + np.array([.5, .05, .04], np.float32) * (np.exp(-((dT - 16) / 4) ** 2) * .5)[..., None] + (fres * E * 1.4)[..., None]

img = paint
if G2: tl = np.array([.016, .016, .018], np.float32) + (fres * E * .5)[..., None] + np.array([.30, .014, .016], np.float32) * (np.exp(-((dT - 17) / 4) ** 2) * (AY < 700))[..., None]
seam = lines([[(3662 - .0001 * y * y, y) for y in np.linspace(-490, 490, 30)], [(2083 + .00017 * y * y, y) for y in np.linspace(-520, 520, 30)]], 5)
gl = gl + (.035 * seam)[..., None]                                                           # 유리 이음선
barc = np.broadcast_to(np.array([.93, .96, 1.0], np.float32), gl.shape)
for m, c in ((cowl, blk), (stalk * (1 - mir), blk), (glass, gl), (head, hl), (tail, tl), (bar, barc)):
    m = m[..., None]; img = img * (1 - m) + c * m

# ---------- 패널 라인 ----------
if G2:
    hc = curve([(1335, 705), (900, 662), (500, 612), (140, 566)]); segs = [hc, hc * [1, -1]]
else:
    hc = curve([(1335, 745), (1000, 757), (720, 736), (600, 690), (480, 618), (380, 540), (300, 450), (232, 330), (200, 170), (193, 0)]); segs = [hc, hc * [1, -1]]
for x0 in (1545, 2640):
    for sg in (1, -1): segs.append([(x0, sg * 842), (x0, sg * 975)])
rd = curve([(3560, 822), (3590, 880), (3680, 935), (3740, 980)]); segs += [rd, rd * [1, -1]]
lg = curve([(3668, 560), (3740, 600), (3900, 668), (4200, 742), (4330, 790), (4400, 845)]); segs += [lg, lg * [1, -1]]
ln = lines(segs, 7) * (1 - glass) * (1 - head) * (1 - tail) * (1 - bar)
img = img * (1 - .72 * np.clip(ln, 0, 1))[..., None]

img = np.clip(img, 0, 1) ** (1 / 2.2)
rgba = np.dstack([img, alpha[..., None]])
im = Image.fromarray((np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA'); im = im.crop(im.getchannel('A').getbbox()); Wp, Hp = im.size
if FINAL_W: im = im.resize((FINAL_W, round(FINAL_W * Hp / Wp)), Image.LANCZOS)
im.save(OUT)
if '--bg' in sys.argv:
    bg = Image.new('RGBA', im.size, (16, 17, 19, 255)); bg.alpha_composite(im); bg.convert('RGB').save(OUT.replace('.png', '-bg.png'))
print(im.size)
