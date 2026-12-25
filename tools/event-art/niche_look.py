"""The stone's colours: basalt, dust in the hollows, worn edges, what is left of the gold leaf."""
import os, numpy as np
from scipy import ndimage as nd
from field import *
D0 = os.path.dirname(os.path.abspath(__file__)); d = np.load(D0 + '/niche.npz'); h, D, A, groove = d['h'], d['D'], d['A'], d['groove']; S = h.shape
wide = np.where(A < 0, h, h); cav = np.clip((h - nd.gaussian_filter(wide, 7)) * 240, -1, 1)
tone = np.clip(.5 + noise(S, 200, 51, 6, .6) * .28, 0, 1)[..., None]
col = np.array([.030, .030, .034]) * (1 - tone) + np.array([.098, .086, .074]) * tone
col *= (1 + .55 * np.clip(cav, 0, 1) - .55 * np.clip(-cav, 0, 1))[..., None]
rust = smooth(.4, 1.5, noise(S, 120, 52, 5))[..., None] * .5
col = col * (1 - rust) + np.array([.085, .045, .026]) * rust
# leaf: on the raised borders, mostly gone
ridge = smooth(.0168, .0145, D) * smooth(.0050, .0072, D)
leaf = ridge * smooth(.05, .55, noise(S, 46, 53, 6, .7) + .25 * np.clip(cav, 0, 1)) * smooth(-.004, .004, A)
r = np.hypot(np.abs((np.arange(S[1]) + .5) / S[1] - .5)[None], ((np.arange(S[0]) + .5) / S[1])[:, None] - .13)
leaf = np.maximum(leaf, smooth(.032, .028, r) * smooth(-.6, .1, noise(S, 40, 54, 6, .7)))
col = col * (1 - leaf[..., None]) + np.array([.50, .30, .105]) * leaf[..., None] * (.75 + .3 * tone)
dark = groove[..., None] * .55; col = col * (1 - dark)
np.savez(D0 + '/niche_look.npz', h=h, col=np.clip(col, 0, 1).astype(np.float32), metal=(leaf * .95).astype(np.float32), rough=np.clip(.72 - .30 * leaf + noise(S, 14, 55, 4) * .07 - .1 * np.clip(cav, 0, 1), .25, 1).astype(np.float32), leaf=leaf.astype(np.float32))
