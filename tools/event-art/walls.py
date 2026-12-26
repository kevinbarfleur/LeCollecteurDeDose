"""The two walls of the choice: the same temple twice, half a screen each (1 wide, 1.25 high).
Left, a colossal head asleep; right, the same head dead, its jaws open. x = 0 is the screen's edge, 1 the rift."""
import os, sys, numpy as np
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from PIL import Image
from field import *

W, H = 1600, 2000
D0 = os.path.dirname(os.path.abspath(__file__))
# CLEAN=1 OUT=<folder>: no worn edges and no heads, only the fields the engraved walls are drawn from (engraved_walls.py)
CLEAN = os.environ.get('CLEAN') == '1'; WORN = 0 if CLEAN else 1
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = (X + .5) / W; Y = (Y + .5) / W
CX = .37                                    # the axis of the head and of its shrine
Xw = X + noise((H, W), 60, 1) * .0010 * WORN; V = Y + noise((H, W), 60, 2) * .0010 * WORN
U = np.abs(Xw - CX)
K = .235                                    # the size of a head's unit
gx, gy = (Xw - CX) / K, (.505 - V) / K      # head coordinates, up
ax = np.abs(gx)
dome = lambda d: np.sqrt(np.clip(1 - d ** 2, 0, 1))
sm = lambda e, w=.02: smooth(w, -w, e)
ell = lambda ex, ey, rx, ry: np.sqrt(((ax - ex) / rx) ** 2 + ((gy - ey) / ry) ** 2)
S2 = (H, W)

# ---------------------------------------------------------------- the shrine, the same on both sides
shrine = np.minimum.reduce([rect(U, V, 0, .505, a, b) for a, b in ((.292, .270), (.262, .325), (.215, .372))])
rim = np.abs(np.minimum.reduce([rect(U, V, 0, .505, a, b) for a, b in ((.312, .280), (.280, .337), (.231, .388))]))
L = []
# the plate of the words
L.append([(0, .893), (0, .935)]); L.append([(0, .935), (.262, .935), (.262, .957), (.300, .957), (.300, 1.150), (.262, 1.150), (.262, 1.174), (0, 1.174)])
L.append([(.312, .785), (.345, .785), (.345, 1.05), (.300, 1.05)])
# side frets
for v in (.300, .455, .610):
    L.append([(.312, v + .050), (.345, v + .050), (.345, v - .050), (.312, v - .050)])
T = []   # not mirrored: towards the rift, where the card stands
for v, k in ((.180, 0), (.350, 1), (.505, 0), (.660, 1), (.835, 0), (1.05, 1)):
    x0 = CX + .345
    T.append([(x0 if v > .24 else CX + .231, v), (.790, v), (.790, v + (.045 if k else -.045)), (.860, v + (.045 if k else -.045)), (.860, v), (1.02, v)])
    T.append([(.790, v), (.825, v), (.825, v + (.018 if k else -.018))])
T.append([(CX + .345, .350), (CX + .345, .785)])
L.append([(.231, .117), (.231, .070), (.120, .070), (.120, .040), (0, .040)]); L.append([(.231, .070), (.330, .070), (.330, .180), (.280, .180)])
L.append([(.060, .040), (.060, .085), (.028, .085), (.028, .066)])
D = rim.copy()
for s in L: D = np.minimum(D, line(U, V, s))
for s in T: D = np.minimum(D, line(Xw, V, s))
w = .0058
groove = smooth(w + .0014, w - .0028, D - nd.gaussian_filter(np.maximum(0, noise(S2, 34, 5) - 1.15), 2) * .010 * WORN) * smooth(-.004, .004, shrine)

wall = noise(S2, 300, 7, 3) * .0030 + noise(S2, 30, 8, 6, .62) * .0012
# great blocks, not quite level
rows = np.floor((V + .02) / .155); off = (rows % 2) * .13; cols = np.floor((Xw + off) / .26)
jy = np.abs(((V + .02) / .155) % 1 - .5) * .155; jx = np.abs(((Xw + off) / .26) % 1 - .5) * .26
joint = np.minimum(.0775 - jy, .13 - jx); lift = np.sin(rows * 12.9898 + cols * 78.233) * 43758.5453 % 1
free = smooth(.030, .040, D) * smooth(.0, .02, shrine) * smooth(-.004, .004, np.minimum(rect(U, V, 0, 1.054, .300, .098), rect(U, V, 0, 1.054, .262, .119)))
wall += free * (lift * .008 - .010 * smooth(.0045, .0005, joint))
wall += .0052 * smooth(.0160, .0120, D) - .0020 * np.exp(-((D - .0205) / .0016) ** 2)
plate = np.minimum(rect(U, V, 0, 1.054, .288, .093), rect(U, V, 0, 1.054, .250, .112)); wall -= .0060 * sm(plate + .004, .004)
wall -= .0165 * groove * (1 - .25 * np.clip(D / w, 0, 1) ** 2)
for at, depth in ((0, .035), (-.020, .045)): wall -= depth * smooth(.0018, -.0032, shrine - at)


# ---------------------------------------------------------------- the heads
def dress(h, leaf, broken):
    """Feathers, a stepped crown, a band of frets, ear spools and a collar."""
    r = np.hypot(gx, gy - .05); th = np.arctan2(gx, gy - .05); n = 25; a = (th / (2 * np.pi) * n + .5) % 1 - .5; idn = np.round(th / (2 * np.pi) * n)
    reach = 1.36 + .05 * np.cos(idn * np.pi) - .10 * smooth(1.1, 2.0, np.abs(th)); lenr = np.clip((r - .70) / (reach - .70), 0, 1)
    half = .5 * r * 2 * np.pi / n; wide = half * (.90 - .55 * smooth(.80, 1.0, lenr)); e = np.abs(a) * r * 2 * np.pi / n - wide
    f = sm(e, .012) * smooth(reach, reach - .03, r) * (np.abs(th) < 2.02)
    fh = .30 + .10 * dome(np.clip(np.abs(a) * r * 2 * np.pi / n / np.maximum(wide, .01), 0, 1)) - .05 * smooth(.016, .004, np.abs(a) * r * 2 * np.pi / n) - .018 * np.abs(np.sin((r + np.abs(a) * 1.6) * 46)) * (lenr > .15) + .10 * dome(np.hypot(a * r * 2 * np.pi / n, r - reach + .15) / .055)
    gone = np.zeros(S2)
    if broken:
        gone = smooth(.35, .55, noise(S2, 130, 61, 4) + .75 * smooth(.2, 1.3, gx) * smooth(.0, .9, gy) - .10); fh = fh - .22 * gone + .05 * gone * noise(S2, 26, 62, 5)
    h = np.where(f > .5, np.maximum(h, fh), h); leaf = np.maximum(leaf, f * (1 - gone) * .9)
    return h, leaf


def crown(h, leaf, broken):
    c = np.minimum.reduce([rect(ax, gy, 0, .69, a, b) for a, b in ((.56, .10), (.40, .24), (.22, .36))]); m = sm(c, .010)
    fd = np.minimum(np.abs(c + .045), np.abs(c + .115)); ch = .66 + .05 * smooth(-.0, -.03, c) - .035 * smooth(.014, .006, fd)
    sun = np.hypot(gx, gy - .80); ch += .07 * smooth(.125, .115, sun) - .06 * smooth(.016, .007, np.abs(sun - .085)) + .05 * dome(sun / .06)
    h = np.where(m > .5, np.maximum(h, ch), h); leaf = np.maximum(leaf, m * .85)
    b = np.abs(gy - .47 - .05 * np.cos(gx * 2.6)) - .105; m = sm(np.maximum(b, ax - .74), .010); x = gx + 5; zz = gy - .47 - .05 * np.cos(gx * 2.6)
    p = .185; q = (x / p) % 1 * p; hz = .075
    fr = np.minimum(line(q, zz, [(0, -.62 * hz), (.80 * p, -.62 * hz), (.80 * p, .62 * hz), (.22 * p, .62 * hz), (.22 * p, -.10 * hz), (.52 * p, -.10 * hz)]), line(q, zz, [(.80 * p, -.62 * hz), (p, -.62 * hz)]))
    bh = .60 * np.sqrt(np.clip(1 - (gx / 1.25) ** 2, 0, 1)) + .13 - .045 * smooth(.016, .007, fr) + .03 * smooth(-.03, -.015, b)
    h = np.where(m > .5, np.maximum(h, bh), h); leaf = np.maximum(leaf, m)
    ear = np.hypot(ax - .83, gy + .10); m = sm(ear - .205, .010)
    eh = .42 + .06 * smooth(.022, .008, np.abs(ear - .16)) + .10 * dome(ear / .085) - .04 * smooth(.02, .008, np.abs(ear - .11)); h = np.where(m > .5, eh, h); leaf = np.maximum(leaf, m * .9)
    for k in range(3):   # pendants
        px = .74 + .09 * k; pl = -.78 + .06 * (k != 1); d = np.maximum(np.abs(ax - px) - .034, np.maximum(gy + .30, pl - gy)); m = sm(d, .008); ph = .30 + .07 * dome((ax - px) / .034) - .03 * smooth(.02, .006, np.abs(((gy + 5) / .12) % 1 - .5) * .12)
        h = np.where(m > .5, np.maximum(h, ph), h); leaf = np.maximum(leaf, m * .8)
    return h, leaf


def collar(h, leaf):
    r = np.hypot(gx * .92, gy + .15)
    for i, R in enumerate((1.14, 1.26, 1.375)):
        th = np.arctan2(gx * .92, -(gy + .15)); n = 26 + 4 * i; a = ((th / np.pi * n) % 1 - .5) * np.pi * R / n; d = np.hypot(a * 1.05, r - R) / .054; m = sm((d - 1) * .054, .006) * (gy < -.80)
        h = np.where(m > .5, np.maximum(h, .34 - .05 * i + .13 * dome(d)), h); leaf = np.maximum(leaf, m * (i != 1))
    return h, leaf


def sleeper():
    h = np.full(S2, -.20, np.float32); leaf = np.zeros(S2, np.float32); h, leaf = dress(h, leaf, False); h, leaf = collar(h, leaf)
    face = (np.abs(ax / .70) ** 2.35 + np.abs((gy + .20) / (.98)) ** 2.2) ** (1 / 2.25); f = .74 * np.clip(1 - face ** 2.3, 0, 1) ** .52 + .06
    # brow, orbits, lids shut on heavy eyes
    f -= .100 * np.exp(-((ell(.30, .02, .30, .19) - .55) / .55) ** 2) * smooth(.40, .20, gy)
    brow = line(ax, gy, [(.07, .185), (.22, .285), (.40, .270), (.56, .165)]); f += .070 * np.sqrt(np.clip(1 - (brow / .105) ** 2, 0, 1))
    lid = ell(.305, .015, .215, .135); f += .120 * dome(lid); sl = gy - (-.055 + .42 * (ax - .305) ** 2); inl = sm(lid - .98, .04)
    f -= .060 * smooth(.022, .005, np.abs(sl)) * inl; f -= .020 * smooth(.016, .004, np.abs(lid - .74)) * (gy > .03)
    f -= .012 * np.abs(np.sin(ax * 90)) * smooth(.045, .02, np.abs(sl + .045)) * inl
    # nose, with its ornament; cheeks; a closed, content mouth
    wn = np.interp(gy, [-.36, -.22, .0, .22], [.165, .125, .080, .060]); f += .235 * np.sqrt(np.clip(1 - (ax / wn) ** 2, 0, 1)) * np.interp(gy, [-.40, -.33, -.24, .24, .32], [0, .9, 1, .25, 0])
    f += .115 * dome(np.hypot(ax - .150, (gy + .305) * 1.12) / .092); f -= .06 * dome(np.hypot(ax - .078, (gy + .372) * 1.6) / .045)
    f += .075 * dome(np.hypot((ax - .43), (gy + .34) * .85) / .26)
    line_ = -.605 + .10 * smooth(.10, .36, ax) + .018 * np.cos(ax * 16) * (ax < .2); up = np.sqrt(np.clip(1 - ((gy - line_ - .055) / .062) ** 2, 0, 1)) * smooth(.345, .25, ax); lo = np.sqrt(np.clip(1 - ((gy - line_ + .068) / .078) ** 2, 0, 1)) * smooth(.300, .18, ax)
    f += .085 * up + .095 * lo - .055 * smooth(.020, .004, np.abs(gy - line_)) * smooth(.40, .33, ax); f -= .040 * dome(np.hypot(ax - .405, gy + .50) / .07)
    f += .085 * dome(np.hypot(gx, (gy + .93) * 1.25) / .21) - .035 * dome(np.hypot(ax * .7, gy + .775) / .08)
    m = sm(face - 1, .010); h = np.where(m > .5, f, h); leaf = leaf * (1 - m)
    orn = np.maximum(np.abs(np.hypot(ax, gy + .385) - .135) - .034, gy + .40); mo = sm(orn, .008); h = np.where(mo > .5, .97 + .03 * smooth(0, -.03, orn), h); leaf = np.maximum(leaf, mo)
    h, leaf = crown(h, leaf, False)
    return h, leaf, np.zeros(S2), np.zeros(S2)


def dead():
    h = np.full(S2, -.20, np.float32); leaf = np.zeros(S2, np.float32); h, leaf = dress(h, leaf, True); h, leaf = collar(h, leaf)
    face = (np.abs(ax / np.interp(gy, [-1.4, -1.05, -.55, -.10, .3], [.40, .47, .55, .72, .72])) ** 2.4 + np.abs((gy + .36) / 1.13) ** 2.6) ** (1 / 2.5); f = .72 * np.clip(1 - face ** 2.4, 0, 1) ** .50 + .06
    # sockets, a brow that frowns, no nose, cheekbones over hollows
    brow = line(ax, gy, [(.04, .115), (.24, .245), (.46, .270), (.62, .150)]); f += .115 * np.sqrt(np.clip(1 - (brow / .115) ** 2, 0, 1))
    so = ell(.315, -.015, .225, .200); f += .050 * np.exp(-((so - 1.08) / .16) ** 2); f = np.where(so < 1.06, f - .52 * smooth(1.05, .70, so), f)
    na = np.maximum(ax - np.interp(gy, [-.42, -.34, -.10], [.085, .115, .020]), np.maximum(gy + .09, -.41 - gy)); f += .045 * np.exp(-((na - .035) / .035) ** 2); f -= .34 * smooth(.012, -.030, na) * (1 - .75 * smooth(.016, .004, ax))
    zy = line(ax, gy, [(.34, -.36), (.52, -.27), (.70, -.13)]); f += .130 * np.sqrt(np.clip(1 - (zy / .100) ** 2, 0, 1)); f -= .150 * dome(np.hypot((ax - .56) / .17, (gy + .66) / .30))
    # the jaws, wide open, and what they hold
    mc, mrx, mry = -.865, .345, .300; mo = np.sqrt((ax / mrx) ** 2 + ((gy - mc) / mry) ** 2); f += .070 * np.exp(-((mo - 1.18) / .16) ** 2); f = np.where(mo < 1.10, f - .62 * smooth(1.08, .84, mo), f)
    ang = np.arctan2(gx / mrx, (gy - mc) / mry); nt = 18; ta = ((ang / (2 * np.pi) * nt) % 1 - .5) * 2; tl = np.where(np.abs(np.round(ang / (2 * np.pi) * nt - .5) + .5) % 9 == 1.5, .62, .42) * (np.abs(np.cos(ang)) > .34)
    rr = np.maximum(mo, 1e-3); tooth = sm(np.abs(ta) - .80 * np.sqrt(np.clip((rr - (1.10 - tl)) / np.maximum(tl, .01) * 1.7, 0, 1)), .10) * (rr < 1.12) * (rr > 1.10 - tl) * (tl > 0); th = .46 + .15 * dome(ta) - .12 * smooth(1.0, .55, rr); f = np.where(tooth > .5, np.maximum(f, th), f)
    m = sm(face - 1, .010); h = np.where(m > .5, f, h); leaf = leaf * (1 - m); h, leaf = crown(h, leaf, True)
    c1 = cells(S2, 34, 71, 30); where = smooth(-.3, .7, noise(S2, 300, 72, 2) + .5 * smooth(.1, 1.0, gx)); crack = np.maximum(smooth(4.2, .7, c1), smooth(2.4, .5, cells(S2, 240, 73, 18)) * smooth(34, 0, c1)) * where
    chip = nd.gaussian_filter(np.maximum(0, noise(S2, 70, 74, 5) - 1.25), 3); h = h - np.minimum(.12, chip * .16)
    return h, leaf, crack, tooth * (tooth > .5)


# ---------------------------------------------------------------- how far the liquid runs, from under the chin
k = 2; m = groove[::k, ::k] > .25; hh, ww = m.shape; lab, _ = nd.label(m, np.ones((3, 3))); m = lab == np.argmax(np.bincount(lab.ravel())[1:]) + 1
groove = groove * nd.zoom(nd.binary_dilation(m, iterations=3).astype(np.float32), k, order=1)[:H, :W]
idx = np.full(m.shape, -1); n = int(m.sum()); idx[m] = np.arange(n); I, J, C = [], [], []
for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
    a = idx[:hh - dy, max(0, -dx):ww - max(0, dx)]; b = idx[dy:, max(0, dx):ww + min(0, dx)]; ok = (a >= 0) & (b >= 0); I.append(a[ok]); J.append(b[ok]); C.append(np.full(ok.sum(), np.hypot(dy, dx)))
G = coo_matrix((np.concatenate(C), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr(); yy, xx = np.nonzero(m)
src = np.nonzero((np.abs(xx * k / W - CX) < .02) & (np.abs(yy * k / W - .893) < .014))[0]; dist = dijkstra(G, directed=False, indices=src, min_only=True); print('channels', n, 'longest', dist.max() * k / W)
flow = np.zeros(m.shape, np.float32); flow[yy, xx] = dist / dist.max(); to = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); flow = nd.zoom(nd.gaussian_filter(flow[to[0], to[1]], 1.2), k, order=1)[:H, :W]

if CLEAN:
    c0 = cells(S2, 30, 91, 28); crack = np.maximum(smooth(3.8, .6, c0), smooth(2.2, .4, cells(S2, 260, 93, 16)) * smooth(30, 0, c0)) * smooth(-.2, .8, noise(S2, 320, 92, 2) + .35)
    np.savez(os.path.join(os.environ.get('OUT', D0), 'walls.npz'), D=D, shrine=shrine, groove=groove, flow=flow, crack=crack.astype(np.float32), joint=joint, lift=lift, plate=plate); sys.exit()
inside = smooth(.002, -.004, shrine + .020)
prev = []
for name, make in (('left', sleeper), ('right', dead)):
    g, leaf, crack, bone = make()
    head = g * K * .62 - .080; head += (noise(S2, 22, 81, 6, .62) * .0010 + noise(S2, 200, 82, 3) * .0016) * (g > -.15)
    over = (g > -.15) & (V < .93); h = np.where(over, np.maximum(np.where(shrine < .004, head, wall), np.where(g > .0, head, -9)), wall)
    if name == 'right':
        c0 = cells(S2, 30, 91, 28); cw = np.maximum(smooth(3.8, .6, c0), smooth(2.2, .4, cells(S2, 260, 93, 16)) * smooth(30, 0, c0)) * smooth(-.2, .8, noise(S2, 320, 92, 2) + .35); crack = np.where(over, crack, cw); crack *= 1 - sm(plate, .01) * .7
        broke = nd.gaussian_filter(np.maximum(0, noise(S2, 90, 94, 5) - 1.35), 3) * ~over; h = h - np.minimum(.022, broke * .02)
    h = h - .012 * nd.gaussian_filter(crack.astype(np.float32), .8)
    np.savez(f'{D0}/wall-{name}.npz', h=h.astype(np.float32), groove=groove, flow=flow, crack=crack.astype(np.float32), leaf=leaf.astype(np.float32), bone=bone.astype(np.float32), over=over, D=D, plate=plate)
    s = nd.gaussian_filter(h, 1); dy, dx = np.gradient(s * W * 1.0); lx = -.7 if name == 'left' else -.7; prev.append(np.clip((.55 + (.7 * dx - .45 * dy) * -1 * lx / .7 * -1) / np.sqrt(1 + dx * dx + dy * dy), 0, 1))
prev[1] = prev[1][:, ::-1]
Image.fromarray((np.hstack(prev) * 255).astype(np.uint8)).resize((1600, 1000)).save(D0 + '/walls-preview.png')
