"""From the renders to the site's textures: square, 1024, a power of two (mipmaps in WebGL 1)."""
import sys, os, json, numpy as np
from scipy import ndimage as nd
from PIL import Image
D0 = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
N = 1024


def save(a, name, **k):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', method=6, **k); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')


def load(p):
    i = Image.open(p); a = np.asarray(i).astype(np.float32); return a / (65535 if a.max() > 255 else 255)


def size(a, n=N): return np.stack([np.asarray(Image.fromarray(a[..., k]).resize((n, n), Image.LANCZOS)) for k in range(a.shape[-1])], -1)


def bleed(rgb, alpha, t=.6):
    """The colours of the edge carried outside it, so that filtering never brings black in."""
    i = nd.distance_transform_edt(alpha < t, return_distances=False, return_indices=True); return rgb[i[0], i[1]]


for v in ('closed', 'open') if len(sys.argv) < 3 else [v for v in sys.argv[2].split(',') if v != 'niche']:
    key, glow, nor, dep = (load(f'{D0}/{v}-{k}.png') for k in ('key', 'glow', 'normal', 'depth')); al = key[..., 3]
    ys, xs = np.nonzero(al > .04); cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2; half = max(np.ptp(ys), np.ptp(xs)) / 2 * 1.035
    y0, x0, n = int(round(cy - half)), int(round(cx - half)), int(round(half * 2)); H, W = al.shape
    pad = 200; crop = lambda a: np.pad(a, ((pad, pad), (pad, pad), (0, 0)))[y0 + pad:y0 + pad + n, x0 + pad:x0 + pad + n]
    A = crop(al[..., None])[..., 0]
    k = size(np.dstack([bleed(crop(key[..., :3]), A), A])); save(k, f'merry-vaalmas-{v}', quality=90, exact=True)
    g = crop(glow[..., :3] * glow[..., 3:]); save(size(g), f'merry-vaalmas-{v}-light', quality=86)
    nz = crop(nor[..., :3]); d = crop(dep[..., :1]); r = bleed(np.dstack([nz[..., :2], d]), A, .97); r = np.stack([nd.gaussian_filter(r[..., 0], .7), nd.gaussian_filter(r[..., 1], .7), nd.gaussian_filter(r[..., 2], 3)], -1)
    print('depth', np.percentile(d[A > .9], [2, 50, 98])); save(size(r), f'merry-vaalmas-{v}-relief', quality=90)
    if v == 'open' and os.path.exists(D0 + '/eyes.json'):
        e = json.load(open(D0 + '/eyes.json')); f = lambda p: [round((p[0] * W - x0) / n, 4), round(((1 - p[1]) * H - y0) / n, 4)]; print('eyes', [f(p) for p in e['eyes']], 'edge', [f(p) for p in e['edge']])

if len(sys.argv) < 3 or 'niche' in sys.argv[2]:
    d = np.load(D0 + '/niche.npz'); look = np.load(D0 + '/niche_look.npz'); b = load(D0 + '/niche-beauty.png')[..., :3]; save(size(b), 'niche', quality=88)
    h = d['h']; W = h.shape[1]; s = nd.gaussian_filter(h, 1.1); gy, gx = np.gradient(s * W * 1.5); L = np.sqrt(1 + gx * gx + gy * gy)
    deep = np.clip((.004 - nd.gaussian_filter(h, 1.5)) / .165, 0, 1)
    save(size(np.dstack([.5 - .5 * gx / L, .5 + .5 * gy / L, deep]).astype(np.float32)), 'niche-relief', quality=78)
    g = d['groove']; halo = nd.gaussian_filter(g, 16) * 2.2 + nd.gaussian_filter(g, 45) * 1.6
    save(size(np.dstack([g, d['flow'], np.clip(halo, 0, 1)]).astype(np.float32)), 'niche-flow', lossless=True)
    c = d['crack']; save(size(np.dstack([c, np.clip(nd.gaussian_filter(c, 9) * 4, 0, 1), look['leaf']]).astype(np.float32)), 'niche-crack', quality=80)


