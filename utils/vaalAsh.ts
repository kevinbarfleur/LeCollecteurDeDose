/**
 * Converts the live offering into ash. The mask and the plume share the same
 * erosion times, so grains leave the exact regions that have started to break.
 */
export async function playVaalAsh(card: HTMLElement, slot: HTMLElement): Promise<boolean> {
  const bounds = card.getBoundingClientRect();
  const parent = slot.getBoundingClientRect();
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  if (!width || !height) return false;

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240 }).finished;
    if (!card.isConnected) return false;
    card.style.opacity = "0";
    return true;
  }

  const spreadX = Math.max(0, Math.min(132, bounds.left, innerWidth - bounds.right));
  const spreadY = 128;
  const sceneWidth = width + spreadX * 2;
  const sceneHeight = height + spreadY * 2;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const mask = document.createElement("canvas");
  const maskContext = mask.getContext("2d");
  if (!context || !maskContext) return false;
  const ctx = context, matte = maskContext;

  canvas.width = Math.round(sceneWidth * dpr);
  canvas.height = Math.round(sceneHeight * dpr);
  canvas.className = "vaal-ash";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "absolute",
    width: `${sceneWidth}px`,
    height: `${sceneHeight}px`,
    top: `${bounds.top - parent.top - slot.clientTop - spreadY}px`,
    left: `${bounds.left - parent.left - slot.clientLeft - spreadX}px`,
    pointerEvents: "none",
    zIndex: "5",
  });
  ctx.scale(dpr, dpr);
  ctx.translate(spreadX, spreadY);

  let seed = Math.floor(Math.random() * 0x100000000);
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const sites = Array.from({ length: 4 + Math.floor(random() * 3) }, (_, i) => ({
    x: .06 + random() * .88,
    y: .06 + random() * .88,
    delay: i === 0 ? 0 : .13 + random() * .37,
    pace: .73 + random() * .68,
  }));
  const windAngle = random() * 2 * Math.PI;
  const windX = Math.cos(windAngle), windY = Math.sin(windAngle);
  const windForce = .83 + random() * .48;
  const eddy = random() * 2 * Math.PI;

  function noiseGrid(columns: number, rows: number) {
    const values = Array.from({ length: (columns + 1) * (rows + 1) }, random);
    return (x: number, y: number) => {
      const u = x * columns, v = y * rows;
      const left = Math.floor(u), top = Math.floor(v);
      const sx = u - left, sy = v - top;
      const fx = sx * sx * (3 - 2 * sx), fy = sy * sy * (3 - 2 * sy);
      const first = top * (columns + 1) + left;
      const a = values[first], b = values[first + 1];
      const c = values[first + columns + 1], d = values[first + columns + 2];
      return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
    };
  }

  const broad = noiseGrid(9, 13), detail = noiseGrid(34, 47);
  mask.width = Math.round(width * .79);
  mask.height = Math.round(height * .79);
  const pixels = matte.createImageData(mask.width, mask.height);
  const erosion = new Float32Array(mask.width * mask.height);
  let first = Infinity, last = 0;

  for (let row = 0; row < mask.height; row++) {
    for (let column = 0; column < mask.width; column++) {
      const x = column / mask.width, y = row / mask.height;
      let arrival = Infinity;
      for (const site of sites) {
        const distance = Math.hypot((x - site.x) * .83, y - site.y);
        arrival = Math.min(arrival, site.delay + distance / site.pace);
      }
      const grain = arrival + broad(x, y) * .28 + detail(x, y) * .15 + random() * .055;
      erosion[row * mask.width + column] = grain;
      first = Math.min(first, grain);
      last = Math.max(last, grain);
    }
  }
  const fullDissolve = 1.55;
  const interval = (fullDissolve - .13) / (last - first);
  for (let i = 0; i < erosion.length; i++) erosion[i] = .13 + (erosion[i] - first) * interval;
  const releaseAt = (x: number, y: number) => erosion[Math.floor(y * mask.height) * mask.width + Math.floor(x * mask.width)];

  const sootColors = ["#110e12", "#201b21", "#302830", "#413640", "#59464b", "#846b6d"];
  const emberColors = ["#572426", "#872e2c", "#b7493c", "#ec6a50"];
  const grains = Array.from({ length: 2900 }, () => {
    const x = random(), y = random();
    const hot = random() < .16;
    const fragment = !hot && random() < .08;
    const palette = hot ? emberColors : sootColors;
    const sway = (random() - .5) * (fragment ? 2.9 : 1.8) + (y - .5) * 1.4;
    const bearing = windAngle + sway;
    const speed = (fragment ? 17 + random() * 76 : 25 + random() * 105) * windForce;
    return {
      x: x * width,
      y: y * height,
      born: releaseAt(x, y) + (random() - .46) * .035,
      life: .30 + random() * (fragment ? .67 : 1.06),
      vx: Math.cos(bearing) * speed,
      vy: Math.sin(bearing) * speed - 12,
      curl: (random() - .5) * 54,
      turn: random() * Math.PI * 2,
      size: .34 + random() ** 2 * (fragment ? 2.95 : 1.15),
      tint: palette[Math.floor(random() ** 1.3 * palette.length)],
      fragment, hot,
    };
  }).sort((a, b) => a.born - b.born);
  const wisps = Array.from({ length: 28 }, () => {
    const x = .05 + random() * .90, y = .06 + random() * .88;
    return { x, y, born: releaseAt(x, y), drift: random(), heat: random() < .20, phase: random() * 6.28 };
  });

  // Use a soft grain in the smoke so the darker particles remain visible over the black frame.
  function smokeBrush(ember: boolean) {
    const brush = document.createElement("canvas");
    const size = 88;
    brush.width = size;
    brush.height = size;
    const brushContext = brush.getContext("2d");
    if (!brushContext) return brush;
    const image = brushContext.createImageData(size, size);
    const billows = noiseGrid(5, 6);
    const pores = noiseGrid(17, 19);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const u = x / size, v = y / size;
        const fade = Math.max(0, 1 - Math.hypot(2 * u - 1, 2 * v - 1)) ** 1.12;
        const density = .26 + billows(u, v) * .52 + pores(u, v) * .16 + random() * .10;
        const grey = 35 + density * 34;
        image.data[i] = ember ? 91 + density * 36 : grey;
        image.data[i + 1] = ember ? 18 + density * 10 : grey * .86;
        image.data[i + 2] = ember ? 19 + density * 8 : grey * .94;
        image.data[i + 3] = 255 * fade * density;
      }
    }
    brushContext.putImageData(image, 0, 0);
    return brush;
  }
  const soot = smokeBrush(false), hotSoot = smokeBrush(true);
  const previousMask = { image: card.style.maskImage, size: card.style.maskSize, repeat: card.style.maskRepeat };
  card.style.maskSize = "100% 100%";
  card.style.maskRepeat = "no-repeat";
  slot.appendChild(canvas);

  try {
    return await new Promise<boolean>(resolve => {
      let start: number | undefined;
      let nextMask = .08;
      function render(now: number) {
        if (!card.isConnected) {
          resolve(false);
          return;
        }
        start ??= now;
        const time = (now - start) / 1000;
        if (time >= 2.82) {
          card.style.opacity = "0";
          resolve(true);
          return;
        }

        if (time > fullDissolve + .04) {
          card.style.opacity = "0";
        } else if (time >= nextMask) {
          // Keep the plume on every frame and cap image encoding to 48 Hz.
          nextMask = (Math.floor(time * 48) + 1) / 48;
          for (let i = 0; i < erosion.length; i++) {
            pixels.data[4 * i + 3] = 255 * Math.max(0, Math.min(1, (erosion[i] - time) * 39 + 1));
          }
          matte.putImageData(pixels, 0, 0);
          card.style.maskImage = `url("${mask.toDataURL()}")`;
        }

        ctx.clearRect(-spreadX, -spreadY, sceneWidth, sceneHeight);
        const surge = Math.sin(eddy + time * 2.7);
        for (const wisp of wisps) {
          const elapsed = time - wisp.born;
          if (elapsed < 0 || elapsed > 1.36) continue;
          const progress = elapsed / 1.36;
          const drift = progress ** 1.3 * (37 + wisp.drift * 82) * windForce;
          const x = wisp.x * width + windX * drift + Math.sin(wisp.phase + elapsed * 4) * elapsed * 9;
          const y = wisp.y * height + windY * drift * .68 - elapsed * (13 + wisp.drift * 17);
          const radius = 14 + progress * (33 + wisp.drift * 21);
          ctx.globalAlpha = Math.sin(Math.PI * progress) * (wisp.heat ? .37 : .55);
          ctx.drawImage(wisp.heat ? hotSoot : soot, x - radius, y - radius, radius * 2.12, radius * 1.85);
        }

        for (const grain of grains) {
          const elapsed = time - grain.born;
          if (elapsed < 0) break;
          if (elapsed > grain.life) continue;
          const progress = elapsed / grain.life;
          const drift = elapsed ** 1.24;
          const swing = Math.sin(grain.turn + elapsed * 5.7) * grain.curl * drift * .33;
          const x = grain.x + grain.vx * drift - windY * swing + surge * elapsed * 9;
          const y = grain.y + grain.vy * drift + windX * swing + elapsed ** 2 * (grain.fragment ? 72 : 14);
          ctx.globalAlpha = Math.min(1, elapsed * 60) * (1 - progress) ** (grain.hot ? 1.56 : 1.26);
          ctx.fillStyle = grain.tint;
          const size = grain.size * (1 - .44 * progress);
          if (grain.fragment) {
            const roll = grain.turn + elapsed * 9;
            const armX = Math.cos(roll) * size, armY = Math.sin(roll) * size;
            ctx.beginPath();
            ctx.moveTo(x - armX, y - armY);
            ctx.lineTo(x + armY * .42, y - armX * .42);
            ctx.lineTo(x + armX * 1.18, y + armY * 1.18);
            ctx.lineTo(x - armY * .53, y + armX * .53);
            ctx.fill();
          } else {
            ctx.fillRect(x, y, grain.hot ? size * 1.34 : size, size);
          }
        }

        requestAnimationFrame(render);
      }
      requestAnimationFrame(render);
    });
  } finally {
    canvas.remove();
    card.style.maskImage = previousMask.image;
    card.style.maskSize = previousMask.size;
    card.style.maskRepeat = previousMask.repeat;
  }
}
