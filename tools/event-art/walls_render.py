"""The walls in stone. blender -b -P walls_render.py -- left|right (after walls_look.py)"""
import sys, os, numpy as np
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D0)
import bpy; from bl import *
name = sys.argv[sys.argv.index('--') + 1]
d = np.load(f'{D0}/wall-{name}-look.npz'); h = d['h']; H, W = h.shape
s = reset(160, (W, H), False)
P = np.stack([(np.arange(W) + .5) / W * np.ones((H, 1)), -((np.arange(H)[:, None] + .5) / W) * np.ones((1, W)), h], -1)
grid('wall', P, {'col': d['col'], 'metal': d['metal'], 'rough': d['rough'], 'emit': np.zeros((H, W, 3))}, attribute_material())
camera((.5, -.625, 5), (.5, -.625, 0), ortho=1.25)
world((.55, .62, .8), .16)
# the light comes from the rift, where the card stands, and from above
area((1.55, .10, .75), (.40, -.50, 0), .35, 22, (1, .86, .68))
area((-.7, .5, 1.2), (.37, -.5, 0), .6, 7, (.60, .70, 1))
s.view_settings.exposure = .25
render(f'{D0}/wall-{name}-beauty.png')
