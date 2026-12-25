import sys, os, numpy as np
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D0)
import bpy; from bl import *
d = np.load(D0 + '/niche_look.npz'); h = d['h']; H, W = h.shape
s = reset(200, (W, H), False)
P = np.stack([(np.arange(W) + .5) / W * np.ones((H, 1)), -((np.arange(H)[:, None] + .5) / W) * np.ones((1, W)), h * 1.25], -1)
grid('niche', P, {'col': d['col'], 'metal': d['metal'], 'rough': d['rough'], 'emit': np.zeros((H, W, 3))}, attribute_material())
camera((.5, -.7, 5), (.5, -.7, 0), ortho=1.4)
world((.55, .62, .8), .22)
area((-.9, .9, 1.5), (.5, -.6, 0), .5, 34, (1, .84, .64))
area((1.9, -1.9, 1.1), (.5, -.8, 0), .8, 7, (.55, .66, 1))
s.view_settings.exposure = .2
render(D0 + '/niche-beauty.png')
