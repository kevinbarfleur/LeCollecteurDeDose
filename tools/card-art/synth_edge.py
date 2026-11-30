"""Bake the synthesised silhouette and its matching light into two CSS sprite sheets.

Run with Python and Pillow. Both sheets share a clockwise perimeter and clock,
so the light follows a grain even after it breaks away from the card.
"""

from bisect import bisect_right
from math import ceil, cos, hypot, pi, sin, tau
from pathlib import Path
from random import Random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

WIDTH, HEIGHT = 256, 360
COLUMNS, ROWS = 8, 6
SCALE = 4
INSET, RADIUS = 10, 9
OUTPUT = Path(__file__).resolve().parents[2] / "public" / "textures"

# Follow a rounded rectangle at constant speed, including the four corners.
STRAIGHT_X = WIDTH - 2 * (INSET + RADIUS)
STRAIGHT_Y = HEIGHT - 2 * (INSET + RADIUS)
ARC = pi * RADIUS / 2
ENDS = []
for length in (STRAIGHT_X, ARC, STRAIGHT_Y, ARC) * 2:
    ENDS.append((ENDS[-1] if ENDS else 0) + length)
PERIMETER = ENDS[-1]


def edge_point(distance, phase):
    distance %= PERIMETER
    part = bisect_right(ENDS, distance)
    local = distance - (ENDS[part - 1] if part else 0)
    left, top = INSET + RADIUS, INSET + RADIUS
    right, bottom = WIDTH - left, HEIGHT - top
    if part % 2:
        cx, cy = ((right, top), (right, bottom), (left, bottom), (left, top))[part // 2]
        angle = (part // 2 - 1) * pi / 2 + local / RADIUS
        nx, ny = cos(angle), sin(angle)
        x, y = cx + RADIUS * nx, cy + RADIUS * ny
    else:
        x, y, nx, ny = (
            (left + local, INSET, 0, -1),
            (WIDTH - INSET, top + local, 1, 0),
            (right - local, HEIGHT - INSET, 0, 1),
            (INSET, bottom - local, -1, 0),
        )[part // 2]
    a = tau * distance / PERIMETER
    # Independent waves eat into adjacent patches at different times.
    offset = (1.8 * sin(13 * a + phase) + 1.05 * sin(27 * a - 2 * phase)
              + 0.85 * sin(43 * a - phase) + 0.62 * sin(107 * a + phase)
              + 0.55 * sin(191 * a))
    return x + nx * offset, y + ny * offset, nx, ny


def draw_frame(particles, time):
    size = (WIDTH * SCALE, HEIGHT * SCALE)
    body = Image.new("L", size)
    light = Image.new("L", size)
    dust = Image.new("L", size)
    phase = tau * time
    samples = ceil(PERIMETER * 2)
    outline = []
    for i in range(samples):
        x, y, _, _ = edge_point(PERIMETER * i / samples, phase)
        outline.append((round(x * SCALE), round(y * SCALE)))
    ImageDraw.Draw(body).polygon(outline, fill=255)
    ImageDraw.Draw(light).line(outline + outline[:1], fill=115, width=round(1.4 * SCALE))
    light = light.filter(ImageFilter.GaussianBlur(SCALE))
    grains = ImageDraw.Draw(dust)
    for distance, start, cycles, travel, curl, radius, brightness in particles:
        age = (start + time * cycles) % 1
        # Take off from the contour as it was at birth. A grain already in
        # flight keeps its trajectory while its patch of card grows back.
        x, y, nx, ny = edge_point(distance, phase - tau * age / cycles)
        along = curl * age + 2.4 * sin(pi * age) * sin(distance + tau * age)
        outward = -1.8 + travel * age ** 1.15
        x = (x + nx * outward - ny * along) * SCALE
        y = (y + ny * outward + nx * along) * SCALE
        r = radius * (1 - 0.5 * age) * SCALE
        alpha = round(brightness * min(1, age / 0.1, (1 - age) / 0.35))
        grains.ellipse((x - r, y - r, x + r, y + r), fill=alpha)
    return [ImageChops.lighter(layer, dust).resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
            for layer in (body, light)]


def save_pointer_field():
    # SVG displacement samples backwards: red/green point towards the cursor.
    # Alpha feathers the patch; a small curl breaks perfect radial symmetry.
    size = 96
    field = Image.new("RGBA", (size, size))
    for y in range(size):
        for x in range(size):
            dx, dy = ((v + 0.5) * 2 / size - 1 for v in (x, y))
            r = hypot(dx, dy)
            strength = 0.47 * max(0, 1 - r * r) ** 2 / max(r, 0.52)
            curl = 0.16 * sin(5 * dx - 4 * dy)
            red = round(127.5 - 255 * strength * (dx - curl * dy))
            green = round(127.5 - 255 * strength * (dy + curl * dx))
            alpha = round(255 * min(1, max(0, (1 - r) * 5)))
            field.putpixel((x, y), (red, green, 128, alpha))
    field.save(OUTPUT / "synth-dust-field.png", optimize=True)


def main():
    rng = Random(2911)
    pockets = [rng.uniform(0, PERIMETER) for _ in range(68)]
    particles = []
    for i in range(1500):
        distance = rng.uniform(0, PERIMETER) if i % 3 else rng.gauss(rng.choice(pockets), 5)
        particles.append((distance, rng.random(), rng.choice((1, 1, 2, 3)),
                          rng.uniform(4, 15), rng.uniform(-8, 8),
                          0.20 + 0.68 * rng.random() ** 1.9, rng.uniform(140, 250)))
    sheets = [Image.new("L", (WIDTH * COLUMNS, HEIGHT * ROWS)) for _ in range(2)]
    for frame in range(COLUMNS * ROWS):
        origin = (frame % COLUMNS * WIDTH, frame // COLUMNS * HEIGHT)
        for sheet, tile in zip(sheets, draw_frame(particles, frame / (COLUMNS * ROWS))):
            sheet.paste(tile, origin)
    for name, alpha in zip(("synth-edge", "synth-edge-light"), sheets):
        image = Image.new("RGBA", alpha.size, "white")
        # Sixteen coverage levels keep the two shared downloads small.
        image.putalpha(alpha.point([17 * round(i / 17) for i in range(256)]))
        image.save(OUTPUT / f"{name}.webp", lossless=True, method=6)
    save_pointer_field()


if __name__ == "__main__":
    main()
