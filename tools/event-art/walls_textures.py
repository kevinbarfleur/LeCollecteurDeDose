"""The walls for the site: their picture, their relief, and the channels both share."""
import sys, os, numpy as np
from scipy import ndimage as nd
from PIL import Image
D0 = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]


def save(a, name, size, **k):
    a = np.clip(a, 0, 1).astype(np.float32); a = np.stack([np.asarray(Image.fromarray(a[..., i]).resize(size, Image.LANCZOS)) for i in range(3)], -1)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{name}.webp', method=6, **k); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')


for name in ('left', 'right'):
    d = np.load(f'{D0}/wall-{name}.npz'); h = d['h']; W = h.shape[1]
    save(np.asarray(Image.open(f'{D0}/wall-{name}-beauty.png').convert('RGB')) / 255, f'wall-{name}', (1280, 1600), quality=80)
    s = nd.gaussian_filter(h, 1.6); gy, gx = np.gradient(s * W); L = np.sqrt(1 + gx * gx + gy * gy)
    save(np.dstack([.5 - .5 * gx / L, .5 - .5 * gy / L, (nd.gaussian_filter(h, 3) + .12) / .32]), f'wall-{name}-relief', (800, 1000), quality=76)
g = d['groove']; halo = nd.gaussian_filter(g, 14) * 2.2 + nd.gaussian_filter(g, 42) * 1.6; c = d['crack']
save(np.dstack([g, d['flow'], halo]), 'wall-flow', (800, 1000), quality=90)
save(np.dstack([c, nd.gaussian_filter(c, 9) * 4, d['over'].astype(np.float32)]), 'wall-crack', (800, 1000), quality=72)
