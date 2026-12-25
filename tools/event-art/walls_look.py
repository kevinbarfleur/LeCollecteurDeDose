"""The walls' colours: gilded and kept on the left, burnt, bled on and scraped on the right."""
import os, numpy as np
from scipy import ndimage as nd
from field import *
D0 = os.path.dirname(os.path.abspath(__file__))
for name in ('left', 'right'):
    d = np.load(f'{D0}/wall-{name}.npz'); h, D, groove, over, crack = d['h'], d['D'], d['groove'], d['over'], d['crack']; S = h.shape; left = name == 'left'
    cav = np.clip((h - nd.gaussian_filter(h, 7)) * 200, -1, 1) * .7 + np.clip((h - nd.gaussian_filter(h, 24)) * 60, -1, 1) * .5
    tone = np.clip(.5 + noise(S, 200, 51, 6, .6) * .28, 0, 1)[..., None]
    a, b = (np.array([.034, .032, .034]), np.array([.105, .092, .078])) if left else (np.array([.026, .023, .024]), np.array([.092, .078, .070]))
    col = a * (1 - tone) + b * tone
    if not left:   # the dead head, paler than its wall
        pale = (over * (1 - np.clip(d['leaf'], 0, 1)))[..., None]; col = col * (1 + .75 * pale)
    col = col * (1 + .55 * np.clip(cav, 0, 1) - .62 * np.clip(-cav, 0, 1))[..., None]
    rust = smooth(.4, 1.5, noise(S, 120, 52, 5))[..., None] * (.4 if left else .8); col = col * (1 - rust) + (np.array([.085, .045, .026]) if left else np.array([.070, .014, .010])) * rust
    wear = noise(S, 46, 53, 6, .7) + .35 * np.clip(cav, -1, 1)
    ridge = smooth(.0162, .0140, D) * smooth(.0046, .0068, D) * ~over
    leaf = np.maximum(ridge * smooth(.05, .55, wear) * (1 if left else .45), d['leaf'] * smooth(-.75, -.05, wear) if left else d['leaf'] * smooth(.35, 1.0, wear) * .8)
    g = np.array([.52, .315, .11]) * (.75 + .3 * tone) * (1 - .7 * np.clip(-cav, 0, 1))[..., None]; col = col * (1 - leaf[..., None]) + g * leaf[..., None]
    bone = d['bone'][..., None]; col = col * (1 - bone) + np.array([.36, .28, .18]) * (.7 + .4 * tone) * (1 - .8 * np.clip(-cav, 0, 1))[..., None] * bone
    col = col * (1 - groove[..., None] * .55); col = col * (1 - .6 * np.clip(crack, 0, 1))[..., None]
    np.savez(f'{D0}/wall-{name}-look.npz', h=h, col=np.clip(col, 0, 1).astype(np.float32), metal=(leaf * .92).astype(np.float32), rough=np.clip(.70 - .30 * leaf + noise(S, 14, 55, 4) * .07 - .1 * np.clip(cav, 0, 1), .25, 1).astype(np.float32))
