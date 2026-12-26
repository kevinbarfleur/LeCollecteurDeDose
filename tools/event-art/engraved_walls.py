"""The walls of the gift's room, engraved: python engraved_walls.py <working folder> <site folder>
After `CLEAN=1 OUT=<working folder> python walls.py` (channels, shrines) and engraved-walls.mjs (the idols).
Dark enamel, gold lines, and shrines that go down step after step, like the niche of the card (engraved.py)."""
import os, sys, numpy as np
from scipy import ndimage as nd
from PIL import Image
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D0)
from field import *
IN, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
d = np.load(f'{IN}/walls.npz'); D, shrine, groove, flow, crack, joint, lift, plate = (d[k] for k in ('D', 'shrine', 'groove', 'flow', 'crack', 'joint', 'lift', 'plate'))
H, W = D.shape
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = (X + .5) / W; Y = (Y + .5) / W; px = 1 / W


def save(a, name, size, **k):
    a = np.clip(a, 0, 1).astype(np.float32); a = np.stack([np.asarray(Image.fromarray(a[..., i]).resize(size, Image.LANCZOS)) for i in range(a.shape[-1])], -1)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', method=6, **k); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')


def load(name): return np.asarray(Image.open(f'{IN}/{name}.png').convert('RGBA').resize((W, H), Image.LANCZOS)).astype(np.float32) / 255


def bleed(a, alpha, t):
    i = nd.distance_transform_edt(alpha < t, return_distances=False, return_indices=True); return a[i[0], i[1]]


ink = lambda dist, half: smooth(half + px, half - px, np.abs(dist))
thread = lambda dist, half, high: high * np.sqrt(np.clip(1 - (dist / half) ** 2, 0, 1))
gold = np.dstack([np.interp(Y, [0, .55, 1.25], c) for c in ((.98, .86, .66), (.86, .66, .40), (.56, .38, .17))])
out = smooth(-.001, .004, shrine)                 # outside the shrine
free = smooth(.030, .034, D) * out * smooth(.004, .010, plate)
cracks = []
for name in ('left', 'right'):
    dead = name == 'right'
    glow = np.exp(-(((X - .62) / .60) ** 2 + ((Y - .56) / .62) ** 2))[..., None]
    col = np.array([.060, .036, .034] if dead else [.056, .046, .038]) + glow * np.array([.095, .034, .026] if dead else [.085, .060, .036])
    lines = np.zeros((H, W), np.float32); ground = np.zeros((H, W), np.float32); h = np.zeros((H, W), np.float32)
    def draw(dist, half, power=1., high=.0045):
        global lines, ground, h
        ground = np.maximum(ground, ink(dist, half + .0020)); lines = np.maximum(lines * (1 - ink(dist, half + .0020)), ink(dist, half) * power); h = np.maximum(h, thread(dist, half * 1.9, high))
    # the wall: blocks, one in two hatched
    block = (lift > .5) * free * smooth(.006, .008, joint)
    slant = np.abs(((X + Y * (1 if not dead else .8)) * 84) % 1 - .5) < .11
    col = col + np.array([.085, .056, .034])[None, None] * (block * slant)[..., None] * .55
    draw(np.where(free > .5, joint, 9.), .0008, .34, .002)
    # the shrine goes down
    STEPS = 9; at = [-.0135 * k * (1 - .02 * k) for k in range(STEPS)]; deep = np.zeros((H, W), np.float32)
    for k, a in enumerate(at): deep = np.where(shrine < a, (k + 1) / STEPS, deep)
    col = col * (1 - .84 * deep)[..., None] + np.array([.13, .030, .012] if dead else [.10, .050, .016]) * (deep ** 2)[..., None] * .34
    for k, a in enumerate(at): draw(shrine - a, .00165 if not k else .0010, 1. if not k else .75 * (1 - k / STEPS) + .16)
    # the plate of the words, two threads
    col = col * (1 - .40 * smooth(.002, -.002, plate))[..., None]; draw(np.where(D > .012, plate + .012, 9.), .0008, .55)
    # channels: a gold thread on each bank
    rail = np.where(shrine > .004, D - .0124, 9.); draw(rail, .00125, .95)
    col = col * (1 - ground[..., None]) + np.array([.018, .012, .009]) * ground[..., None]
    col = col * (1 - .75 * groove[..., None])
    col = col * (1 - lines[..., None]) + gold * lines[..., None] * .80
    h = h - .0075 * groove * (1 - .25 * np.clip(D / .0058, 0, 1) ** 2)
    s = nd.gaussian_filter(h, 1.0); gy, gx = np.gradient(s * W * 1.4); L = np.sqrt(1 + gx * gx + gy * gy); n = np.dstack([-gx / L, -gy / L])
    near = .42 - .40 * nd.gaussian_filter(deep, 1.5)
    save(col, f'wall-{name}', (1280, 1600), quality=90)
    save(np.dstack([.5 + .5 * n, near]), f'wall-{name}-relief', (1024, 1280), quality=86)
    # the idol, apart: it moves in front of its shrine. Cut to its own box, x from 0 to .74, y from .12 to .92
    art = load(f'wall-{name}-art'); A = art[..., 3]; rgb = bleed(art[..., :3], A, .6)
    z = load(f'wall-{name}-height'); z = bleed(z[..., 0], z[..., 3], .97)
    s = nd.gaussian_filter(z, 1.0); gy, gx = np.gradient(s * 34 * 2.2 / 1.9); L = np.sqrt(1 + gx * gx + gy * gy)
    cut = np.s_[int(.12 * W):int(.92 * W), 0:int(.74 * W)]
    save(np.dstack([rgb, A])[cut], f'idol-{name}', (1024, 1107), quality=90, exact=True)
    save(np.dstack([.5 - .5 * gx / L, .5 - .5 * gy / L, nd.gaussian_filter(z, 4)])[cut], f'idol-{name}-relief', (1024, 1107), quality=86)
    # the wall as it stands without WebGL, its idol in place
    still = col * (1 - .6 * nd.gaussian_filter(A, 14))[..., None]
    save(still * (1 - A[..., None]) + rgb * A[..., None], f'still-{name}', (960, 1200), quality=82)
    cracks.append((load(f'wall-{name}-crack')[..., 3], A))
halo = nd.gaussian_filter(groove, 14) * 2.2 + nd.gaussian_filter(groove, 42) * 1.6
save(np.dstack([groove, flow, halo]), 'wall-flow', (800, 1000), quality=90)
# cracks: those of the wall (none in the shrine), then, in the last channel, the idol's own
own = cracks[1][0]; c = crack * out * (1 - .7 * smooth(.004, -.004, plate))
save(np.dstack([c, nd.gaussian_filter(c, 9) * 4, own]), 'wall-crack', (800, 1000), quality=80)
