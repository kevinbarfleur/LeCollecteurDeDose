"""Shared height-field tools: distances to strokes, noise, cracks."""
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree


def seg(X, Y, a, b):
    ax, ay = a; bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy + 1e-12), 0, 1)
    return np.hypot(X - ax - t * dx, Y - ay - t * dy)


def line(X, Y, pts):
    d = np.full(X.shape, 9, np.float32)
    for a, b in zip(pts, pts[1:]):
        d = np.minimum(d, seg(X, Y, a, b))
    return d


def rect(X, Y, cx, cy, hx, hy):
    qx, qy = np.abs(X - cx) - hx, np.abs(Y - cy) - hy
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(shape, cell, seed, octaves=5, gain=.5):
    rng = np.random.default_rng(seed)
    out = np.zeros(shape, np.float32); amp = 1.; tot = 0.
    for _ in range(octaves):
        h, w = int(shape[0] / cell) + 5, int(shape[1] / cell) + 5
        g = rng.standard_normal((h, w)).astype(np.float32)
        yy = np.arange(shape[0], dtype=np.float32) / cell + 1
        xx = np.arange(shape[1], dtype=np.float32) / cell + 1
        out += amp * nd.map_coordinates(g, np.meshgrid(yy, xx, indexing='ij'), order=3 if cell > 3 else 1, mode='reflect')
        tot += amp * amp; amp *= gain; cell = max(1.0, cell / 2)
    return out / np.sqrt(tot)


def cells(shape, n, seed, warp=0):
    """Distance to the walls between random cells: cracks."""
    rng = np.random.default_rng(seed); H, W = shape
    pts = rng.random((n, 2)) * [H * 1.2, W * 1.2] - [H * .1, W * .1]
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    if warp:
        Y = Y + noise(shape, 90, seed + 1) * warp; X = X + noise(shape, 90, seed + 2) * warp
    d, _ = cKDTree(pts).query(np.stack([Y.ravel(), X.ravel()], 1), k=2, workers=-1)
    return (d[:, 1] - d[:, 0]).reshape(shape).astype(np.float32)
