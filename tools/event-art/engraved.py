"""The engraved scene's textures (after engraved.mjs): python engraved.py <working folder> <site folder>
The relic's pieces on their sheet: what is seen, their relief and their own light. The niche: the same channels as the stone one (niche.py,
run with CLEAN=1 into the working folder), drawn in dark enamel and gold lines, its alcove going down much further."""
import json, os, sys, numpy as np
from scipy import ndimage as nd
from PIL import Image
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D0)
from field import *
IN, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
N = 1024


def load(name, mode='RGBA'): return np.asarray(Image.open(f'{IN}/{name}.png').convert(mode)).astype(np.float32) / 255


def small(a): return np.dstack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((N, N), Image.LANCZOS)) for k in range(a.shape[-1])])


def save(a, name, **k):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', method=6, **k); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')


def bleed(a, alpha, t):
    i = nd.distance_transform_edt(alpha < t, return_distances=False, return_indices=True); return a[i[0], i[1]]


# the sheet of the relic's pieces: art, relief, own light. The drawing is twice the size of the sheet.
SHEET = 2048
def half(a): return np.dstack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((SHEET, SHEET), Image.LANCZOS)) for k in range(a.shape[-1])])

scale = json.load(open(f'{IN}/sheet.json'))['scale'] * 2
art = load('sheet-art'); A = art[..., 3]
save(half(np.dstack([bleed(art[..., :3], A, .6), A])), 'relic', quality=90, exact=True)
light = load('sheet-light'); save(half(light[..., :3] * light[..., 3:]), 'relic-light', quality=86)
h = load('sheet-height'); h = bleed(h[..., 0], h[..., 3], .97)
s = nd.gaussian_filter(h, .21 * scale); gy, gx = np.gradient(s * 3.32 * scale); L = np.sqrt(1 + gx * gx + gy * gy)
save(half(np.dstack([.5 - .5 * gx / L, .5 + .5 * gy / L, nd.gaussian_filter(h, .7 * scale)])), 'relic-relief', quality=90)

# ---------------------------------------------------------------- the niche
d = np.load(f'{IN}/niche.npz'); D, A, groove, flow, crack = d['D'], d['A'], d['groove'], d['flow'], d['crack']; H, W = D.shape
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = (X + .5) / W; Y = (Y + .5) / W; U = np.abs(X - .5)
px = 1 / W
ink = lambda dist, half: smooth(half + px, half - px, np.abs(dist))
gold = np.dstack([np.interp(Y, [0, .62, 1.4], c) for c in ((1, .89, .62), (.92, .70, .42), (.72, .42, .17))])

# the enamel: warm black, a breath lighter in the middle; darker step after step in the alcove
glow = np.exp(-((U / .62) ** 2 + ((Y - .55) / .72) ** 2))
col = np.array([.050, .041, .036]) + glow[..., None] * np.array([.075, .050, .030])
lines = np.zeros((H, W), np.float32); ground = np.zeros((H, W), np.float32)
def draw(dist, half, power=1.):
    global lines, ground
    ground = np.maximum(ground, ink(dist, half + .0021)); lines = np.maximum(lines * (1 - ink(dist, half + .0021)), ink(dist, half) * power)

field = smooth(-.002, .004, A)
deep = np.zeros((H, W), np.float32)
STEPS = 13
at = [-.0165 * k * (1 - .012 * k) for k in range(STEPS)]
for k, a in enumerate(at):
    deep = np.where(A < a, (k + 1) / STEPS, deep)
col = col * (1 - .74 * deep)[..., None] + np.array([.10, .035, .012]) * (deep ** 3)[..., None] * .5
for k, a in enumerate(at):
    draw(A - a, .00115 if k else .0019, 1 if not k else .85 * (1 - k / STEPS) ** .7 + .22)
# channels: a gold thread on each bank, black between them until the liquid comes
rail = np.where(A > .004, D - .0128, 9.)
draw(rail, .00135, .92)
cart = np.maximum.reduce([U - .375, 1.048 - Y, Y - 1.250])
plate = smooth(.003, -.003, cart); col *= (1 - .45 * plate)[..., None]
draw(np.where(D > .017, cart + .010, 9.), .0008, .55)
# the field between the frets: a fine hatching, as an engraver darkens a ground
hatch = (np.abs(((X + Y) * 92) % 1 - .5) < .10) * smooth(.022, .026, D) * field * (1 - plate)
# the small sun over the alcove
r = np.hypot(U, Y - .130)
draw(r - .0245, .0013, .95); draw(r - .0095, .0013, .95)
col = col * (1 - ground[..., None]) + np.array([.018, .012, .009]) * ground[..., None]
col = col * (1 - .75 * groove[..., None]) + np.array([.10, .062, .030]) * (hatch * .30)[..., None]
col = col * (1 - lines[..., None]) + gold * lines[..., None] * .82
save(small(col), 'niche', quality=92)

# its relief: rounded threads, flat enamel, and the way down
thread = lambda dist, half, high: high * np.sqrt(np.clip(1 - (dist / half) ** 2, 0, 1))
h = thread(rail, .0026, .0040) + thread(r - .0245, .0026, .004) + thread(r - .0095, .0026, .004) + thread(A, .0032, .0045)
for k, a in enumerate(at[1:], 1): h = np.maximum(h, thread(A - a, .0021, .0030))
h -= .0075 * groove * (1 - .25 * np.clip(D / .0062, 0, 1) ** 2)
s = nd.gaussian_filter(h, 1.0); gy, gx = np.gradient(s * W * 1.5); L = np.sqrt(1 + gx * gx + gy * gy)
save(small(np.dstack([.5 - .5 * gx / L, .5 + .5 * gy / L, np.clip(nd.gaussian_filter(deep, 1.2) + .02, 0, 1)])), 'niche-relief', quality=92)
halo = nd.gaussian_filter(groove, 16) * 2.2 + nd.gaussian_filter(groove, 45) * 1.6
save(small(np.dstack([groove, flow, np.clip(halo, 0, 1)])), 'niche-flow', lossless=True)
save(small(np.dstack([crack, np.clip(nd.gaussian_filter(crack, 9) * 4, 0, 1), lines])), 'niche-crack', quality=85)
