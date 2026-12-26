"""The niche: a stone panel 1 wide, 1.4 high; its channels, and how far each point of them is from the relic."""
import os, numpy as np
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from PIL import Image
from field import *

W, H = 1400, 1960
out = os.environ.get('OUT', os.path.dirname(os.path.abspath(__file__)))
CLEAN = 'CLEAN' in os.environ   # straight channels, unbroken: for the engraved scene (engraved.py)
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = (X + .5) / W; Y = (Y + .5) / W
wobble = 0 if CLEAN else .0011
Xw = X + noise((H, W), 60, 1) * wobble; V = Y + noise((H, W), 60, 2) * wobble
U = np.abs(Xw - .5)

A = np.minimum.reduce([rect(U, V, 0, .55, a, b) for a, b in ((.302, .200), (.252, .252), (.200, .302))])
rim = np.abs(np.minimum.reduce([rect(U, V, 0, .55, a, b) for a, b in ((.332, .230), (.282, .282), (.230, .332))]))
S = []
# the border, its corners stepped
S.append([(0, .045), (.365, .045), (.365, .078), (.41, .078), (.41, .115), (.455, .115), (.455, 1.285), (.41, 1.285), (.41, 1.322), (.365, 1.322), (.365, 1.355), (0, 1.355)])
# the frets of the sides
for v in (.392, .550, .708):
    S.append([(.332, v + .055), (.372, v + .055), (.372, v - .052), (.428, v - .052), (.428, v + .022), (.400, v + .022), (.400, v - .018)])
    S.append([(.372, v + .055), (.455, v + .055)])
# above: a sun, and steps that climb down from it
S.append([(0, .045), (0, .088)]); S.append([(0, .172), (0, .22)])
S.append([(.042, .130), (.092, .130), (.092, .092), (.150, .092), (.150, .150), (.118, .150)])
S.append([(.150, .150), (.206, .150), (.206, .092), (.318, .092), (.318, .150), (.258, .150), (.258, .122), (.288, .122)])
S.append([(.318, .150), (.365, .150), (.365, .205), (.410, .205), (.410, .165)])
S.append([(.365, .205), (.312, .205), (.312, .270), (.282, .270)])
S.append([(.410, .205), (.410, .260), (.455, .260)])
# below: the trunk, the steps, the cartouche of the name
S.append([(0, .882), (0, .948), (.070, .948), (.070, .985), (.140, .985), (.140, 1.022), (.402, 1.022), (.402, 1.238), (.330, 1.238), (.330, 1.275), (.200, 1.275), (.200, 1.312), (.030, 1.312)])
S.append([(.402, 1.130), (.455, 1.130)])
S.append([(.140, .985), (.210, .985), (.210, .925), (.258, .925), (.258, .962), (.236, .962)])
S.append([(.262, 1.022), (.262, .990), (.318, .990), (.318, .880), (.392, .880), (.392, .955), (.355, .955), (.355, .915)])
S.append([(.392, .880), (.392, .835), (.332, .835), (.332, .763)])
D = rim.copy()
for s in S:
    D = np.minimum(D, line(U, V, s))
D = np.minimum(D, np.abs(np.hypot(U, V - .130) - .042))
D = np.minimum(D, np.abs(U + np.abs(V - 1.312) - .030))
w = .0062
chips = nd.gaussian_filter(np.maximum(0, noise((H, W), 34, 5) - 1.15), 2) * (not CLEAN)
groove = smooth(w + .0016, w - .0030, D - chips * .010)

# the stone
h = noise((H, W), 260, 7, 3) * .0022 + noise((H, W), 26, 8, 6, .62) * .00105
# raised borders along every channel, a shallow second line around them
h += .0050 * smooth(.0165, .0125, D) - .0022 * np.exp(-((D - .0215) / .0016) ** 2)
# the cartouche, sunk and calm; the field between the frets, picked with a point chisel
cart = np.maximum.reduce([U - .375, 1.048 - V, V - 1.250])
inside = smooth(.004, -.004, cart) * smooth(.0165, .024, D)
h -= .0045 * inside
h -= smooth(.026, .034, D) * (1 - inside) * smooth(-.002, .03, A) * (.0055 + .0016 * np.abs(noise((H, W), 9, 12, 2)))
# the sun over the alcove
r = np.hypot(U, V - .130)
h += .009 * smooth(.030, .024, r) + .004 * smooth(.014, .010, r)
# the alcove goes down in steps; at the bottom, a great sun
for at, depth in ((0, .030), (-.024, .034), (-.048, .040), (-.074, .050)):
    h -= depth * smooth(.0018, -.0032, A - at)
rr = np.hypot(U, V - .55); th = np.arctan2(U, V - .55)
rays = np.abs(((th / np.pi * 14) % 1) - .5) * 2
sun = .010 * smooth(.006, 0, np.abs(rr - .150)) + .010 * smooth(.006, 0, np.abs(rr - .110)) + .008 * smooth(.09, .085, rr)
sun += .012 * smooth(.35, .55, rays) * smooth(.158, .164, rr) * smooth(.214, .206, rr)
h += sun * smooth(-.076, -.082, A)
# channels, cut deep with a round bottom; cracks and broken edges
h -= .0165 * groove * (1 - .25 * np.clip(D / w, 0, 1) ** 2)
c1 = cells((H, W), 26, 21, 26); where = smooth(.0, 1.0, noise((H, W), 300, 22, 2))
c2 = cells((H, W), 190, 31, 16); near = smooth(26, 0, c1) * smooth(-.2, .8, noise((H, W), 150, 33, 2))
crack = np.maximum(smooth(3.4, .6, c1) * where, smooth(2.2, .4, c2) * near * where) * smooth(-.10, -.02, A)
h -= .010 * nd.gaussian_filter(crack, .8)
broke = nd.gaussian_filter(np.maximum(0, noise((H, W), 48, 41, 4) - 1.7), 3)
h -= np.minimum(.012, broke * .012) * smooth(-.01, .0, A)

# how far the metal runs before it reaches each point of the channels (from under the relic)
k = 2
m = groove[::k, ::k] > .25; hh, ww = m.shape
# only what is joined to the network: a chipped edge can leave a puddle on its own
lab, _ = nd.label(m, np.ones((3, 3))); m = lab == np.argmax(np.bincount(lab.ravel())[1:]) + 1
groove = groove * nd.zoom(nd.binary_dilation(m, iterations=3).astype(np.float32), k, order=1)[:H, :W]
idx = np.full(m.shape, -1); idx[m] = np.arange(m.sum()); I, J, C = [], [], []
for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
    a = idx[:hh - dy, max(0, -dx):ww - max(0, dx)]; b = idx[dy:, max(0, dx):ww + min(0, dx)]
    ok = (a >= 0) & (b >= 0); I.append(a[ok]); J.append(b[ok]); C.append(np.full(ok.sum(), np.hypot(dy, dx)))
n = int(m.sum())
G = coo_matrix((np.concatenate(C), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr()
yy, xx = np.nonzero(m)
src = np.nonzero((np.abs(xx * k / W - .5) < .02) & (np.abs(yy * k / W - .882) < .012))[0]
dist = dijkstra(G, directed=False, indices=src, min_only=True)
bad = ~np.isfinite(dist)
print('channel pixels', n, 'unreached', bad.sum(), 'longest', dist[~bad].max() * k / W)
if bad.any():
    print([(round(float(abs(x * k / W - .5)), 3), round(float(y * k / W), 3)) for x, y in list(zip(xx[bad], yy[bad]))[::max(1, bad.sum() // 12)]])
dist[bad] = dist[~bad].max()
flow = np.zeros(m.shape, np.float32); flow[yy, xx] = dist / dist.max()
to = nd.distance_transform_edt(~m, return_distances=False, return_indices=True)
flow = nd.zoom(nd.gaussian_filter(flow[to[0], to[1]], 1.2), k, order=1)[:H, :W]
np.savez(out + '/niche.npz', h=h.astype(np.float32), groove=groove, flow=flow, crack=crack, A=A, D=D)
s = nd.gaussian_filter(h, 1); gy, gx = np.gradient(s * W)
L = np.clip((.5 - .5 * (gx + gy)) / np.sqrt(1 + gx * gx + gy * gy), 0, 1)
Image.fromarray((np.hstack([L, flow * groove, crack]) * 255).clip(0, 255).astype(np.uint8)).resize((1500, 700)).save(out + '/niche-preview.png')

