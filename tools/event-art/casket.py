"""The relic: a casket of offering, bound in silk, shut by an idol. blender -b -P casket.py -- closed|open [percent] [samples]"""
import sys, os, math, numpy as np
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D0); sys.path.insert(0, D0 + '/site')
import bpy
from mathutils import Matrix, Vector
from bl import *
from field import *

argv = sys.argv[sys.argv.index('--') + 1:]
OPEN = argv[0] == 'open'; PCT = int(argv[1]) if len(argv) > 1 else 50; SPP = int(argv[2]) if len(argv) > 2 else 96
s = reset(SPP, (1400, 1400)); s.render.resolution_percentage = PCT
rng = np.random.default_rng(7)
SURF = attribute_material('surface'); SILK = attribute_material('silk', sheen=.16); FLESH = attribute_material('flesh', coat=.8, sss=.25)
CLOTH_LID, LID = [], []   # what leaves with the lid


def cavity(h, sigma=5, k=60):
    return np.clip((h - nd.gaussian_filter(h, sigma)) * k, -1, 1)


def lerp(a, b, t): return a * (1 - t) + b * t


def paint(h, gold, seed, k=60, jade=None, bone=None, glow=None, wood_grain=None):
    """Old gold, black wood, jade: with dirt in the hollows and wear on the edges."""
    S = h.shape; c = cavity(h, 5, k) * .6 + cavity(h, 14, k * .6) * .6; hi, lo = np.clip(c, 0, 1)[..., None], np.clip(-c, 0, 1)[..., None]
    n1 = noise(S, 90, seed, 6, .6); n2 = noise(S, 18, seed + 1, 5, .6)
    t = np.clip(.5 + n1 * .3, 0, 1)[..., None]
    wood = lerp(np.array([.020, .012, .009]), np.array([.075, .038, .021]), t if wood_grain is None else np.clip(t * .5 + wood_grain[..., None] * .6, 0, 1))
    wood = wood * (1 - .8 * lo) + np.array([.16, .092, .052]) * hi * .55
    g = lerp(np.array([.27, .150, .050]), np.array([.56, .35, .13]), t)
    tarn = np.clip(smooth(-.35, 1.0, n1 + n2 * .5)[..., None] * .82 + lo * 1.3, 0, 1)
    g = lerp(g, np.array([.045, .028, .014]), tarn) + np.array([.32, .23, .11]) * hi * .6
    col = lerp(wood, g, gold[..., None]); metal = gold * (1 - .75 * tarn[..., 0]); rough = lerp(.62 + n2 * .08, .34 + n2 * .07 + tarn[..., 0] * .32, gold)
    if jade is not None:
        j = lerp(np.array([.007, .024, .018]), np.array([.034, .098, .066]), t) * (1 - .82 * lo) + np.array([.12, .20, .14]) * hi * .55
        j = lerp(j, np.array([.05, .035, .02]), smooth(.7, 1.8, n1)[..., None] * .6)
        col = lerp(col, j, jade[..., None]); metal = metal * (1 - jade); rough = lerp(rough, .33 + n2 * .08, jade)
    if bone is not None:
        b = np.array([.42, .33, .20]) * (.7 + .4 * t) * (1 - .85 * lo); col = lerp(col, b, bone[..., None]); metal = metal * (1 - bone); rough = lerp(rough, .42, bone)
    gl = np.zeros((*S, 3)) if glow is None else glow
    return {'col': np.clip(col, 0, 1), 'metal': np.clip(metal, 0, 1), 'rough': np.clip(rough, .16, 1), 'emit': gl, 'glow': gl}


def fret(a, z, period, half):
    """A running step fret in a band: distance to its line."""
    x = (a / period) % 1.0; y = z / half
    X, Y = x * period, y * half
    p = period
    pts = [(0, -.62 * half), (.80 * p, -.62 * half), (.80 * p, .62 * half), (.22 * p, .62 * half), (.22 * p, -.10 * half), (.52 * p, -.10 * half), (.52 * p, .20 * half)]
    return np.minimum.reduce([line(X, Y, pts), line(X, Y, [(.80 * p, -.62 * half), (p, -.62 * half)])])


def tube(name, half, r, z0, z1, fn, nz, dense=1500, taper=0., lid=False):
    L = half - r + math.pi * r / 4; zs = np.linspace(z0, z1, nz)
    parts = []
    for f in range(4):
        a = np.linspace(-L, L, dense if f in (0, 1) else 90)
        aa = np.abs(a); phi = np.clip((aa - (half - r)) / r, 0, None); sg = np.sign(a)
        x = np.where(aa <= half - r, a, sg * (half - r + r * np.sin(phi))); y = -np.where(aa <= half - r, half, half - r + r * np.cos(phi))
        nx = np.where(aa <= half - r, 0, sg * np.sin(phi)); ny = -np.where(aa <= half - r, 1, np.cos(phi))
        for _ in range(f): x, y, nx, ny = -y, x, -ny, nx
        A2, Z2 = np.meshgrid(a, zs); h, at = fn(A2, Z2, f, L)
        k = (1 + taper * (Z2 - z0) / (z1 - z0))
        P = np.stack([x * k + nx * h, y * k + ny * h, Z2], -1); parts.append((P, at))
    # one skin per face, stitched by a shared column
    for f, (P, at) in enumerate(parts):
        nextP = parts[(f + 1) % 4][0]; P[:, -1] = nextP[:, 0]
    for f, (P, at) in enumerate(parts):
        o = grid(f'{name}{f}', P, at, SURF)
        if lid: LID.append(o)


def plate(name, half, z, fn, n=1300, lid=False):
    a = np.linspace(-half, half, n); X, Y = np.meshgrid(a, a); h, at = fn(X, Y, half)
    o = grid(name, np.stack([X, Y, z + h], -1), at, SURF)
    if lid: LID.append(o)


# ------------------------------------------------------------------ the coffer
def cracks_glow(S, seed, where):
    c = cells(S, 60, seed, 18); m = smooth(3.0, .4, c) * where
    return m


def body(a, z, f, L):
    zc = (z - .22) / 1.13; aa = np.abs(a); edge = np.minimum(z - .22, 1.35 - z)
    cap = np.maximum(smooth(L - .150, L - .144, aa), np.maximum(smooth(L - .265, L - .259, aa) * smooth(.262, .256, edge), smooth(L - .335, L - .329, aa) * smooth(.172, .166, edge)))
    band = smooth(.112, .106, edge); gold = np.maximum(cap, band)
    pl = ((a + 5.055) / .235) % 1; gap = np.minimum(pl, 1 - pl) * .235
    grain = noise(a.shape, 40, 100 + f, 5, .65); streak = nd.gaussian_filter1d(noise(a.shape, 7, 104 + f, 3), 26, axis=0) * 2.4 + nd.gaussian_filter1d(noise(a.shape, 24, 108 + f, 3), 60, axis=0) * 1.8
    plank = np.floor((a + 5.055) / .235); wood = -.020 * smooth(.012, .002, gap) + .010 * streak * .55 + .004 * grain + .006 * np.sin(plank * 12.9)
    d = fret(a + 5, edge - .053, .150, .040)
    g = .046 + .010 * smooth(.014, .008, np.abs(edge - .102)) - .014 * smooth(.0085, .004, d) * band * (1 - smooth(L - .17, L - .16, aa)) + .0022 * noise(a.shape, 30, 112 + f, 5)
    cd = np.minimum.reduce([np.abs(aa - (L - .128)), np.where(edge < .24, np.abs(aa - (L - .243)), 9), np.where(edge < .15, np.abs(aa - (L - .343)), 9)])
    g = g + cap * (.010 - .008 * smooth(.010, .004, cd))
    for zz in (.052, .19):   # studs
        for off in (.065, .195) if zz < .1 else (.065,):
            rr = np.hypot(aa - (L - off), edge - zz); g = g + .026 * np.sqrt(np.clip(1 - (rr / .034) ** 2, 0, 1))
    # glyph plates in the four quarters
    for zz in (.28, .72):
        qx, qz = aa - .60, zc * 1.13 - zz * 1.13; q = np.maximum(np.abs(qx), np.abs(qz))
        pm = smooth(.128, .122, q); gold = np.maximum(gold, pm)
        gd = line(qx, qz, [(-.085, -.085), (.085, -.085), (.085, .085), (-.045, .085), (-.045, -.040), (.045, -.040), (.045, .040), (.0, .040)])
        gp = .034 + .010 * smooth(.016, .010, np.abs(q - .112)) + .015 * smooth(.017, .010, gd) + .0018 * noise(a.shape, 26, 118, 5)
        g = np.where(pm > .01, np.maximum(gp * pm, g * np.maximum(cap, band)), g)
    h = wood * (1 - gold) + g * gold
    h = h - .018 * smooth(.016, 0, np.minimum(edge, 1))
    glow = None
    if OPEN:
        w = smooth(-.3, .8, noise(a.shape, 260, 130 + f, 2) + (z - .8) * 1.1); m = cracks_glow(a.shape, 140 + f, w); h = h - .02 * nd.gaussian_filter(m, 1)
        glow = np.array([5.5, .55, .12]) * (m ** 1.5)[..., None]
    return h, paint(h, gold, 150 + f, 55, glow=glow, wood_grain=np.clip(.4 + streak * .5, 0, 1))


tube('body', 1.0, .07, .22, 1.35, body, 850, 1500, taper=.05)


def step(z0, z1, seed, per=.19):
    def fn(a, z, f, L):
        H = z1 - z0; m = (z0 + z1) / 2; e = np.minimum(z - z0, z1 - z)
        d = fret(a + 5, z - m, per, H * .34)
        h = .014 * smooth(.026, .018, e) + .017 * smooth(.016, .009, d) * smooth(.028, .036, e) + .002 * noise(a.shape, 26, seed + f, 5)
        corner = smooth(L - .13, L - .124, np.abs(a)); rr = np.hypot(np.abs(a) - (L - .02), z - m); h = h * (1 - corner) + corner * (.020 + .022 * np.sqrt(np.clip(1 - (rr / (H * .34)) ** 2, 0, 1)) - .010 * smooth(.012, .005, np.abs(np.abs(a) - (L - .11))))
        h = h - .02 * smooth(.014, 0, e)
        return h, paint(h, np.ones(a.shape), seed + 20 + f, 60)
    return fn


def top(seed, inner):
    def fn(x, y, half):
        q = np.maximum(np.abs(x), np.abs(y)); e = half - q
        gold = np.maximum(smooth(.085, .079, e), smooth(inner + .05, inner + .044, q))
        pl = ((x + 5) / .21) % 1; gap = np.minimum(pl, 1 - pl) * .21
        st = nd.gaussian_filter1d(noise(x.shape, 9, seed, 3), 26, axis=0) * 2.2
        h = (-.012 * smooth(.012, .002, gap) + .005 * st) * (1 - gold) + gold * (.018 + .002 * noise(x.shape, 24, seed + 1, 5)) - .022 * smooth(.016, 0, e)
        return h, paint(h, gold, seed + 2, 60, wood_grain=np.clip(.4 + st * .5, 0, 1))
    return fn


tube('plinth', 1.09, .06, .10, .225, step(.10, .225, 300, .17), 170, 1500)
plate('plinth-top', 1.08, .223, top(310, .9), 500)
for i, (h, z0, z1, nxt) in enumerate(((1.13, 1.36, 1.63, .86), (.87, 1.63, 1.83, .56), (.57, 1.83, 2.00, 0.))):
    tube(f'lid{i}', h, .06, z0, z1, step(z0, z1, 330 + 40 * i, (.25, .20, .18)[i]), 260, 1300, lid=True)
    plate(f'lidtop{i}', h - .012, z1 - .004, top(350 + 40 * i, nxt), 900, lid=True)
plate('lid-under', 1.12, 1.362, lambda x, y, h: (np.zeros(x.shape), paint(np.zeros(x.shape), np.zeros(x.shape), 345)), 60, lid=True)

# feet: clawed bronze balls
def foot(cx, cy):
    th = np.linspace(0, 2 * np.pi, 220); ph = np.linspace(0, np.pi, 160); T, P = np.meshgrid(th, ph)
    face = np.arctan2(cy, cx); claw = np.abs(((T - face) / (2 * np.pi) * 7) % 1 - .5) * 2
    R = .135 * (1 + .16 * smooth(.35, .9, claw) * smooth(.3, 1.6, P)); X = R * np.sin(P) * np.cos(T) + cx; Y = R * np.sin(P) * np.sin(T) + cy; Z = .085 + R * np.cos(P) * .95
    grid('foot', np.stack([X, Y, Z], -1), paint(R, np.ones(R.shape), 410, 30), SURF)
for cx in (-.93, .93):
    for cy in (-.93, .93): foot(cx, cy)

# ------------------------------------------------------------------ the idol
def idol(cx, cy, cz, R, n=1500):
    g = np.linspace(-1.06, 1.06, n); x, y = np.meshgrid(g, g); r = np.hypot(x, y); ux = np.abs(x); th = np.arctan2(x, y)
    sm = lambda e, w=.02: smooth(w, -w, e)
    ell = lambda ex, ey, rx, ry: np.sqrt(((ux - ex) / rx) ** 2 + ((y - ey) / ry) ** 2)
    dome = lambda d: np.sqrt(np.clip(1 - d ** 2, 0, 1))
    h = .30 * np.sqrt(np.clip(1 - (r / .92) ** 2, 0, 1)); gold = np.zeros(x.shape); bone = np.zeros(x.shape); glow = np.zeros((*x.shape, 3))
    # brows, lids, nose, cheeks
    inner = .20 if not OPEN else .13; outer = .33 if not OPEN else .40
    brow = line(ux, y, [(.09, inner), (.30, (inner + outer) / 2 + .055), (.56, outer - .06)]); h += .105 * np.sqrt(np.clip(1 - (brow / .085) ** 2, 0, 1))
    sock = ell(.31, .06, .245, .165); h -= .055 * np.clip(1 - (sock - 1) ** 2 / .10, 0, 1) * (sock > .7)
    lid = ell(.31, .055, .205, .130)
    if not OPEN:
        h += .100 * dome(lid); slit = np.abs(y - (.055 - .062 + .55 * (ux - .31) ** 2)); inl = sm(lid - .97, .03)
        h -= .055 * smooth(.020, .006, slit) * inl; h -= .018 * smooth(.014, .004, np.abs(lid - .72)) * (y > .05)
    else:
        h -= .150 * sm(lid - .93, .05); eye = ell(.31, .055, .125, .105); h += .125 * dome(eye); pup = np.hypot(ux - .31, y - .055)
        e = sm(eye - 1, .04); glow += np.array([12, 1.5, .25]) * (e * (.45 + .55 * smooth(.13, .02, pup)))[..., None]
        h += .030 * smooth(.05, .0, np.abs(lid - 1.04))
    w = np.interp(y, [-.19, -.06, .20], [.135, .095, .050]); bridge = np.sqrt(np.clip(1 - (ux / w) ** 2, 0, 1)) * smooth(-.205, -.120, y) * smooth(.27, .10, y)
    h += bridge * np.interp(y, [-.17, .24], [.215, .070]); h = np.maximum(h, h + .095 * dome(np.hypot((ux - .130) / 1.0, (y + .125) * 1.15) / .072) * (1 - bridge * .6))
    h += .075 * dome(np.hypot(ux - .50, (y + .15)) / .20)
    # the grin
    tp = -.300 + .55 * ux ** 2; bt = -.640 + .92 * ux ** 2; gape = .075 if OPEN else 0.; bt = bt - gape * np.clip(1 - (ux / .5) ** 2, 0, 1)
    mouth = np.maximum(y - tp, bt - y); lip = np.abs(mouth); inside = sm(mouth + .004, .010)
    h += .070 * np.sqrt(np.clip(1 - (np.clip(mouth, -1, 1) - .030) ** 2 / .045 ** 2, 0, 1)) * (ux < .62)
    h -= .055 * inside; mid = (tp + bt) / 2; half = (tp - bt) / 2 - gape * .5 * np.clip(1 - (ux / .5) ** 2, 0, 1)
    tx = (ux / .108) % 1; tooth = np.minimum(tx, 1 - tx) * .108; row = np.where(y > mid, tp - y, y - bt)
    t = inside * smooth(.004, .016, tooth) * smooth(half + .002, half - .012, row); h += t * (.060 + .030 * np.sqrt(np.clip(1 - ((row / np.maximum(half, .02)) * 1.0 - .45) ** 2 / .5, 0, 1))); bone = np.maximum(bone, t)
    if OPEN: glow += np.array([7, .7, .12]) * (inside * (1 - t) * smooth(.03, .0, np.abs(y - mid) - gape * .6))[..., None]
    # the ornament under the nose, the diadem, the ear spools
    dia = np.maximum(np.abs(y - .47 - .06 * np.cos(ux * 4)) - .075, r - .80); m = sm(dia, .010); fd = fret(x + 5, y - .47 - .06 * np.cos(ux * 4), .16, .055)
    h += .030 * np.abs(np.cos(th * 15)) ** .6 * smooth(.012, .03, y - .545 - .06 * np.cos(ux * 4)); h += m * (.060 + .016 * smooth(.014, .006, fd) + .014 * smooth(-.024, -.012, dia)); gold = np.maximum(gold, m)
    # the crown of rays
    ring = sm(.790 - r, .012); k = 26; ra = np.abs((th / (2 * np.pi) * k) % 1 - .5) * 2
    tip = np.interp(ra, [0, 1], [1.045, .955]); rim_ = ring * smooth(.008, -.010, r - tip)
    hr = .105 + .022 * smooth(.014, .006, np.abs(r - .815)) + .022 * smooth(.014, .006, np.abs(r - .905)) - .030 * smooth(.16, .02, ra) * (r > .905) + .020 * dome(np.hypot(((th / (2 * np.pi) * k) % 1 - .5) * 2 * np.pi * .86 / k, r - .86) / .030)
    h = np.where(ring > .5, hr, h); gold = np.maximum(gold, ring)
    ear = np.hypot(ux - .80, y + .02); m = sm(ear - .150, .008); h = np.where(m > .5, .175 + .035 * smooth(.02, .008, np.abs(ear - .115)) + .06 * dome(ear / .06) - .02 * smooth(.02, .008, np.abs(ear - .078)), h); gold = np.maximum(gold, m)
    # a red stone in the diadem
    gem = np.hypot(ux, y - .53) / .085; m = sm((gem - 1) * .085, .006); h = np.where(m > .5, .30 + .10 * dome(gem) + .05 * 0, h)
    h += .0022 * noise(x.shape, 30, 430, 6, .6)
    at = paint(h, gold, 431, 22, jade=np.clip(1 - gold - bone, 0, 1), bone=bone, glow=glow)
    red = m[..., None]; at['col'] = lerp(at['col'], np.array([.30, .008, .012]), red); at['metal'] = at['metal'] * (1 - m); at['rough'] = lerp(at['rough'], .12, m)
    if OPEN: at['emit'] = at['emit'] + np.array([3.2, .25, .08]) * red; at['glow'] = at['emit']
    keep = (np.minimum(tip, 9) > r) | (ear < .150)
    P = np.stack([cx + x * R, cy - .02 - h * R * .95, cz + y * R], -1)
    idx = np.arange(n * n).reshape(n, n); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1); q = q[keep[:-1, :-1]]
    mesh('idol', P.reshape(-1, 3), q, {k: np.asarray(v).reshape(n * n, -1) for k, v in at.items()}, SURF)
    # its thickness
    T = np.linspace(0, 2 * np.pi, 900); prof = np.interp(np.abs((T / (2 * np.pi) * k) % 1 - .5) * 2, [0, 1], [1.045, .955]); dd = np.linspace(-.105, .12, 30)
    Pr = np.stack([cx + R * prof * np.sin(T) * np.ones((30, 1)), cy - .02 - dd[:, None] * R * .95 * np.ones((1, 900)), cz + R * prof * np.cos(T) * np.ones((30, 1))], -1)
    grid('idol-edge', Pr, paint(np.zeros((30, 900)), np.ones((30, 900)), 440), SURF)
idol(0, -1.085, .775, .585)

# ------------------------------------------------------------------ the silk
def catmull(pts, n):
    p = np.asarray(pts, float); t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .5)]); from_ = np.linspace(0, t[-1], n)
    from scipy.interpolate import CubicSpline
    q = CubicSpline(t, p, bc_type='natural')(from_); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); e = np.linspace(0, L[-1], n)
    return np.stack([np.interp(e, L, q[:, i]) for i in range(3)], 1)


def silk(name, C, side, hw, seed, pleat=None, crease=.014, lid=False, end=None, start=None, M=150, close=False):
    """C (n,3) centre line; side (n,3) towards the ribbon's edge; hw (n,) half width; pleat (n,) how gathered."""
    n = len(C); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    side = np.asarray(side, float) * np.ones((n, 1)); side = side - (side * T).sum(1)[:, None] * T; side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9
    N = np.cross(T, side); u = np.linspace(-1, 1, M); S2 = (n, M)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); per = L[-1] / n
    pleat = np.zeros(n) if pleat is None else pleat
    long = nd.gaussian_filter1d(noise(S2, 34, seed, 3, .5), 190, axis=0, mode='nearest') * 5.0; diag = nd.gaussian_filter1d(noise(S2, 90, seed + 1, 3, .45), 34, axis=0) * 1.5
    fold = np.cos(u[None] * 9.5 + nd.gaussian_filter1d(rng.standard_normal(n), 60)[:, None] * 9 + seed) * .6 + np.cos(u[None] * 17 + seed * 2.1) * .4
    h = crease * (long * .85 + diag * .45) + pleat[:, None] * fold * .040 + .006 * u[None] ** 4 * long
    wave = 1 + noise((n, 1), 40, seed + 3, 4)[:, :1] * .018
    W2 = hw[:, None] * u[None] * wave
    trim = smooth(.70, .73, np.abs(u))[None] * smooth(.93, .90, np.abs(u))[None] * np.ones((n, 1)); key = np.abs(((L[:, None] / .055) % 1) - .5) * 2; mot = trim * smooth(.30, .45, np.abs(key - np.abs((np.abs(u[None]) - .815) / .115)))
    h = h + .0035 * mot
    P = C[:, None] + side[:, None] * W2[..., None] + N[:, None] * h[..., None]
    c = np.clip((h - nd.gaussian_filter(h, 16)) * 60, -1, 1); thread = noise(S2, 2.5, seed + 5, 2) * .10 + nd.gaussian_filter1d(noise(S2, 2, seed + 6, 1), 14, axis=0) * .30
    t = np.clip(.52 + diag * .10 + long * .03 + c * .26 + thread, 0, 1)[..., None]; col = lerp(np.array([.050, .0016, .0035]), np.array([.27, .009, .012]), t)
    stain = smooth(.7, 1.7, noise(S2, 60, seed + 7, 5))[..., None]; col = lerp(col, np.array([.040, .006, .006]), stain * .6)
    worn = mot * smooth(-1.0, .3, noise(S2, 30, seed + 8, 5) + .3); col = lerp(col, np.array([.50, .31, .11]) * (.6 + .5 * t), worn[..., None])
    at = {'col': np.clip(col, 0, 1), 'metal': worn * .85, 'rough': np.clip(.74 - .30 * worn + thread * .3, .3, 1), 'emit': np.zeros((*S2, 3)), 'glow': np.zeros((*S2, 3))}
    keep = np.ones(S2, bool); tear = nd.gaussian_filter1d(rng.standard_normal(M), 2) * .10 + nd.gaussian_filter1d(rng.standard_normal(M), 9) * .22
    strands = []
    if end: cut = L[-1] - end * (1 - np.abs(u)) * .9 - .03 - np.abs(tear) * .55; keep &= L[:, None] < cut[None]; strands.append((cut, 1))
    if start: cut2 = .03 + np.abs(tear[::-1]) * .5; keep &= L[:, None] > cut2[None]; strands.append((cut2, -1))
    idx = np.arange(n * M).reshape(n, M); q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1)[keep[:-1, :-1]]
    o = mesh(name, P.reshape(-1, 3), q, {k: v.reshape(n * M, -1) for k, v in at.items()}, SILK)
    md = o.modifiers.new('thick', 'SOLIDIFY'); md.thickness = .010; md.offset = -1
    if lid: LID.append(o)
    # threads that came loose: where it is torn, and here and there along the edges
    runs = []
    for cut, way in strands:
        for j in range(0, M, 2):
            i = int(np.searchsorted(L, cut[j])); i = min(max(i, 1), n - 2); p = P[i, j].copy(); d = T[i] * way; ln = rng.uniform(.05, .20); run = [p - d * .02]
            for _ in range(7): d = d + rng.normal(0, .20, 3) + np.array([0, 0, -.07]); d /= np.linalg.norm(d); p = p + d * ln / 7; run.append(p.copy())
            runs.append(run)
    for _ in range(int(L[-1] * 26)):
        i = rng.integers(4, n - 5); j = (0, M - 1)[rng.integers(2)]
        if not keep[i, j]: continue
        p = P[i, j].copy(); d = side[i] * (1 if j else -1) * .8 + T[i] * rng.normal(0, .8) + N[i] * .2; run = [p.copy()]
        for _ in range(5): d = d + rng.normal(0, .35, 3); d /= np.linalg.norm(d); p = p + d * rng.uniform(.006, .016); run.append(p.copy())
        runs.append(run)
    if runs:
        cu = bpy.data.curves.new(name + '-threads', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .0030; cu.bevel_resolution = 1
        for run in runs:
            sp = cu.splines.new('POLY'); sp.points.add(len(run) - 1)
            for pt, v, rad in zip(sp.points, run, np.linspace(1, .4, len(run))): pt.co = (*v, 1); pt.radius = rad
        cu.materials.append(THREAD); ob = bpy.data.objects.new(name + '-threads', cu); bpy.context.collection.objects.link(ob)
        if lid: LID.append(ob)


def plain(name, color, rough, metal=0, emit=None, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m
THREAD = plain('thread', (.17, .012, .012), .6)

taper = lambda z: 1 + .05 * (z - .22) / 1.13
def round_path(pts, n, soft):
    p = np.asarray(pts, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); e = np.linspace(0, L[-1], n)
    q = np.stack([np.interp(e, L, p[:, i]) for i in range(3)], 1); return nd.gaussian_filter1d(q, soft / (L[-1] / n), axis=0, mode='nearest')
BW = .175
# around the coffer
hz = .785; hh = 1.0 * taper(hz) + .062; r0 = .12; ring = []
for k in range(4):
    for ph in np.linspace(-np.pi / 4, np.pi / 4, 9):
        v = np.array([(hh - r0) + r0 * np.sqrt(2) * 0 + r0 * np.cos(ph), 0]); ang = k * np.pi / 2
        cx, cy = (hh - r0), (hh - r0) * np.sign(ph) if ph else 0
        x, y = hh - r0 + r0 * np.cos(ph + 0), 0
    c = np.array([[1, -1], [1, 1], [-1, 1], [-1, -1]][k]) * (hh - r0)
    for ph in np.linspace(0, np.pi / 2, 10): a = ph - np.pi / 2 + k * np.pi / 2; ring.append([c[0] + r0 * np.cos(a), c[1] + r0 * np.sin(a), hz])
ring = np.array(ring + ring[:1]); C = round_path(ring, 2600, .02); silk('band', C, (0, 0, 1), np.full(2600, BW * .86), 500, crease=.011)
# over it: up the sides, over the steps of the lid
lidp = [(1.20, 1.37), (1.215, 1.52), (1.20, 1.655), (.955, 1.675), (.945, 1.75), (.925, 1.855), (.66, 1.875), (.645, 1.95), (.62, 2.028), (0, 2.04)]
bodp = [(1.10, .11), (1.13, .24), (1.0 * taper(.4) + .062, .34), (1.0 * taper(.8) + .068, .8), (1.0 * taper(1.3) + .066, 1.30)]
for ax, sg, sd in ((1, -1, 1), (0, 1, 2), (0, -1, 3), (1, 1, 4)):
    way = lambda q: [((0, sg * a, z) if ax else (sg * a, 0, z)) for a, z in q]; wide = (1, 0, 0) if ax else (0, 1, 0)
    if OPEN:
        lift = [(bodp[-1][0] + .02, 1.38), (bodp[-1][0] + .10, 1.47), (bodp[-1][0] + .22, 1.50)]
        silk(f'up{sd}', round_path(way(bodp + lift), 900, .03), wide, np.full(900, BW), 510 + sd, end=.12)
        silk(f'lidband{sd}', round_path(way([(1.24, 1.16), (1.20, 1.27)] + lidp), 1100, .03), wide, np.full(1100, BW), 520 + sd, lid=True, start=True)
    else: silk(f'up{sd}', round_path(way(bodp + lidp), 1900, .03), wide, np.full(1900, BW), 510 + sd)

# the bow
K = np.array([0, -.06, 2.13])
def loop(name, az, length, height, width, seed, droop=.16, twist=0., lean=0.):
    n = 1100; q = np.linspace(0, 1, n); d = np.array([math.cos(az), math.sin(az), 0]); out = np.sin(np.pi * q) ** .80
    r = length * out; z = height * (np.sin(np.pi * q) ** 1.1 * (.16 + .84 * smooth(.18, .92, q)) * 1.15) - droop * r * r
    C = K + d * r[:, None] * 1.0 + np.array([0, 0, 1]) * z[:, None] + np.array([-d[1], d[0], 0]) * (lean * out * (q - .5))[:, None]
    up = np.array([0, 0, 1]); side = np.array([-d[1], d[0], 0]) + up * (twist * np.sin(np.pi * q))[:, None]
    g = 1 - smooth(0, .62, out); hw = lerp(width, width * .34, g); silk(name, C, side, hw, seed, pleat=.25 + .75 * g, crease=.022, lid=True, M=190)
loop('loopL', math.radians(196), 1.02, .62, .235, 541, twist=.25)
loop('loopR', math.radians(-14), 1.00, .60, .235, 543, twist=-.30)
loop('loopl', math.radians(236), .70, .46, .20, 545, droop=.2, twist=.35)
loop('loopr', math.radians(304), .66, .42, .20, 547, droop=.2, twist=-.3)
loop('loopb', math.radians(75), .72, .66, .22, 549, twist=.2)
T, Pp = np.meshgrid(np.linspace(0, 2 * np.pi, 400), np.linspace(.02, np.pi - .02, 240)); f = np.cos(Pp * 11 + np.sin(T * 2) * .8) * .5 + np.cos(Pp * 19 + T) * .3 + noise(T.shape, 40, 560, 4) * .5; R = 1 + .075 * f
Kp = np.stack([K[0] + .205 * R * np.cos(Pp) * 1.0, K[1] - .02 + .185 * R * np.sin(Pp) * np.cos(T), K[2] + .045 + .165 * R * np.sin(Pp) * np.sin(T)], -1); c = np.clip(.45 + f * .4, 0, 1)[..., None]
z3 = np.zeros((*T.shape, 3)); LID.append(grid('knot', Kp, {'col': lerp(np.array([.04, .0025, .005]), np.array([.25, .013, .015]), c), 'metal': np.zeros(T.shape), 'rough': np.full(T.shape, .74), 'emit': z3, 'glow': z3}, SILK))
def tail(name, pts, seed, width=.19, end=.17):
    n = 1500; C = catmull(pts, n); q = np.linspace(0, 1, n); g = 1 - smooth(0, .16, q); side = np.array([1, .15, 0]) + np.stack([0 * q, np.sin(q * 6 + seed) * .35, np.sin(q * 5 + seed) * .22], 1)
    silk(name, C, side, lerp(width, width * .36, g) * (1 + .05 * np.sin(q * 9)), seed, pleat=.12 + .9 * g, crease=.026, lid=True, end=end, M=180)
if not OPEN:
    tail('tail1', [K + (-.06, -.10, .03), (-.26, -.46, 2.10), (-.40, -.74, 1.95), (-.50, -.98, 1.80), (-.66, -1.235, 1.665), (-.74, -1.29, 1.42), (-.76, -1.235, 1.08), (-.80, -1.215, .74), (-.78, -1.235, .46)], 571)
    tail('tail2', [K + (.07, -.10, .03), (.27, -.45, 2.10), (.44, -.72, 1.96), (.56, -.97, 1.80), (.66, -1.235, 1.665), (.76, -1.285, 1.44), (.79, -1.23, 1.14), (.82, -1.225, .90)], 575)
else:
    tail('tail1', [K + (-.06, -.10, .03), (-.28, -.50, 2.12), (-.46, -.86, 2.02), (-.66, -1.22, 1.78), (-.86, -1.46, 1.46), (-1.12, -1.50, 1.24), (-1.36, -1.42, 1.22)], 571)
    tail('tail2', [K + (.07, -.10, .03), (.34, -.46, 2.13), (.66, -.78, 2.05), (.96, -1.10, 1.90), (1.20, -1.30, 1.66), (1.42, -1.34, 1.46), (1.62, -1.24, 1.42)], 575)

# ------------------------------------------------------------------ vaaled
if OPEN:
    # the lid, thrown up; what was inside; what grew out of it
    M4 = Matrix.Translation((.04, .10, 2.30)) @ Matrix.Rotation(math.radians(-9), 4, 'X') @ Matrix.Rotation(math.radians(11), 4, 'Y') @ Matrix.Rotation(math.radians(-7), 4, 'Z') @ Matrix.Translation((0, 0, -1.36))
    for o in LID: o.matrix_world = M4 @ o.matrix_world
    # the heart: a ball of red stone, veined
    n = 700; T, Pp = np.meshgrid(np.linspace(0, 2 * np.pi, n), np.linspace(0, np.pi, n // 2)); vv = cells(T.shape, 90, 600, 22); ve = smooth(14, 1, vv); lob = noise(T.shape, 120, 601, 3)
    lob = lob * np.sin(Pp); edge_fix = smooth(0, .4, T) * smooth(2 * np.pi, 2 * np.pi - .4, T); R = .43 * (1 + .05 * lob * edge_fix + .055 * ve * np.sin(Pp))
    hc = np.array([.02, -.06, 1.70]); P3 = np.stack([R * np.sin(Pp) * np.cos(T + np.pi / 2), R * np.sin(Pp) * np.sin(T + np.pi / 2), R * np.cos(Pp)], -1) + hc
    core = np.clip(1 - ve, 0, 1)[..., None]; em = np.array([1.9, .13, .03]) * core * (.35 + .9 * smooth(-.6, 1.2, noise(T.shape, 70, 603, 4))[..., None])
    grid('heart', P3, {'col': lerp(np.array([.30, .012, .012]), np.array([.10, .004, .006]), core), 'metal': np.zeros(T.shape), 'rough': np.full(T.shape, .22), 'emit': em, 'glow': em}, FLESH)
    n = 60; g = np.linspace(-.93, .93, n); X, Y = np.meshgrid(g, g); e = np.ones((n, n, 1)) * np.array([.75, .05, .012]); grid('well', np.stack([X, Y, np.full((n, n), 1.16)], -1), {'col': np.zeros((n, n, 3)) + .02, 'metal': np.zeros((n, n)), 'rough': np.ones((n, n)), 'emit': e, 'glow': e}, SURF)
    cu = bpy.data.curves.new('growth', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 3; cu.materials.append(plain('growth', (.17, .006, .010), .24, coat=.7))
    def grow(p, d, rad, steps, pull, depth):
        run, rr = [p.copy()], [rad]
        for i in range(steps):
            f = i / steps; d = d + rng.normal(0, .23, 3) + np.asarray(pull(p, f)) ; d /= np.linalg.norm(d); p = p + d * .042; run.append(p.copy()); rr.append(max(.0022, rad * (1 - f) ** .8 * (1 + .25 * math.sin(i * 1.7))))
            if depth and rng.random() < .17: grow(p.copy(), d + rng.normal(0, .8, 3), rr[-1] * .62, int((steps - i) * rng.uniform(.4, .9)) + 3, pull, depth - 1)
        sp = cu.splines.new('POLY'); sp.points.add(len(run) - 1)
        for pt, v, q in zip(sp.points, run, rr): pt.co = (*v, 1); pt.radius = q
    def over(p, f):   # out of the box, over the rim, down along the sides
        o = max(abs(p[0]), abs(p[1])); w = np.array([p[0], p[1], 0]) / (np.hypot(p[0], p[1]) + 1e-6)
        if p[2] < 1.42 and o < 1.05: return (0, 0, .5)
        if o < 1.13: return w * .30 + np.array([0, 0, -.02])
        return -w * (.35 if o > 1.17 else .0) + np.array([0, 0, -.22])
    for i in range(46):
        t = rng.uniform(-1, 1) * .9; side_ = rng.choice(4, p=[.42, .34, .12, .12]); x, y = [(t, -.88), (.88, t), (t, .88), (-.88, t)][side_]; grow(np.array([x, y, 1.2]), np.array([0, 0, 1.]), rng.uniform(.013, .034), int(rng.integers(16, 34)), over, 2)
    def up(p, f):
        w = np.array([p[0], p[1], 0]); r_ = np.hypot(p[0], p[1]); return np.array([0, 0, .16]) + (w / (r_ + 1e-6)) * (.22 if r_ < .5 else -.10 if r_ > .9 else .05)
    for i in range(34):
        a = rng.uniform(0, 2 * np.pi); r_ = rng.uniform(.3, .82); grow(np.array([r_ * math.cos(a), r_ * math.sin(a), 1.18]), np.array([0, 0, 1.]), rng.uniform(.012, .030), int(rng.integers(18, 34)), up, 2)
    ob = bpy.data.objects.new('growth', cu); bpy.context.collection.objects.link(ob)
    # shards of the seal, hanging in the air
    for i in range(26):
        a = rng.uniform(-2.6, .9); r_ = rng.uniform(1.18, 1.62); p = np.array([r_ * math.cos(a), r_ * math.sin(a), rng.uniform(1.25, 2.6)]); sz = rng.uniform(.018, .070)
        v = rng.normal(0, 1, (9, 3)); v = v / np.linalg.norm(v, axis=1)[:, None] * rng.uniform(.6, 1, (9, 1)) * sz * np.array([1, 1, .45]); import bmesh
        bm = bmesh.new(); [bm.verts.new(q + p) for q in v]; bmesh.ops.convex_hull(bm, input=bm.verts); me = bpy.data.meshes.new('shard'); bm.to_mesh(me); bm.free(); me.materials.append(SHARD_G if i % 3 else SHARD_J) if 'SHARD_G' in globals() else me.materials.append(plain('shard', (.42, .26, .09) if i % 3 else (.03, .09, .06), .4, .9 if i % 3 else 0))
        o = bpy.data.objects.new('shard', me); bpy.context.collection.objects.link(o)

# ------------------------------------------------------------------ light, and what is kept of it
mid = 1.12 if not OPEN else 1.62
cam = camera((3.75, -9.5, mid + 3.25), (-.05, 0, mid + (.10 if not OPEN else .02)), lens=100 if not OPEN else 80)
key = [area((-4.2, -5.2, 6.4), (0, 0, 1.2), 1.6, 760, (1, .87, .70)), area((5.6, 2.2, 4.2), (0, 0, 1.4), 1.6, 620, (.52, .62, 1)), area((-5, 4.5, 3.0), (0, 0, 1.4), 2, 420, (1, .55, .38)), area((2.5, -8, .8), (0, 0, 1.0), 4, 70, (.8, .82, 1))]
world((.5, .55, .7), .10)
s.view_settings.exposure = .35; s.view_settings.look = 'AgX - Medium High Contrast'
if OPEN:
    from bpy_extras.object_utils import world_to_camera_view as see
    import json; bpy.context.view_layer.update(); at = lambda x, y, h: list(see(s, cam, Vector((x * .585, -1.105 - h * .585 * .95, .775 + y * .585))))[:2]
    json.dump({'eyes': [at(-.31, .055, .30), at(.31, .055, .30)], 'edge': [at(-.31 + .125, .055, .24), at(-.31, .055 + .105, .24)]}, open(D0 + '/eyes.json', 'w'))
tag = D0 + '/' + argv[0]; mode = argv[3] if len(argv) > 3 else 'all'

if mode in ('all', 'key'):
    if OPEN:   # the inner light is its own picture
        for m in (SURF, SILK, FLESH): m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0
    render(tag + '-key.png')
if mode in ('all', 'glow'):
    for l in key: l.hide_render = True
    world((0, 0, 0), 0); s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = 0
    if OPEN:
        for m in (SURF, SILK, FLESH): m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .30
        area((0, -3.4, -1.7), (0, 0, .9), 2.4, 120, (1, .07, .025)); area((-3.4, -.6, -.4), (0, 0, 1.4), 1.4, 60, (1, .06, .02)); area((3.8, -.2, -.4), (0, 0, 1.4), 1.4, 70, (1, .06, .02))
        point((.0, -.5, 1.62), 26, (1, .17, .05), .3); point((.55, -.1, 1.55), 16, (1, .13, .04), .25); point((-.5, 0, 1.6), 14, (1, .13, .04), .25)
    else:      # the light of the metal running under it
        area((0, -3.2, -1.9), (0, 0, .9), 2.6, 210, (1, .50, .13)); area((-3.4, -.6, -.6), (0, 0, 1), 1.4, 120, (1, .52, .16)); area((3.6, -.2, -.6), (0, 0, 1), 1.4, 120, (1, .52, .16))
    render(tag + '-glow.png')
if mode in ('all', 'data', 'normal'):
    s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.device = 'CPU'; dist = (Vector(cam.location) - Vector((0, 0, mid))).length
    for kind in ('normal', 'depth') if mode != 'normal' else ('normal',):
        bpy.context.view_layer.material_override = data_material(kind, dist - 1.9, dist + 1.9); render(f'{tag}-{kind}.png', raw=True)
print('done', argv)



