<script setup lang="ts">
// One brush for the pointer. The card's own silhouette supplies the grains.
const filter = ref<SVGFilterElement | null>(null);
const field = ref<SVGFEImageElement | null>(null);
const push = ref<SVGFEDisplacementMapElement | null>(null);
const reach = 24;
const probes = [[reach, 0], [-reach, 0], [0, reach], [0, -reach],
  [17, 17], [-17, 17], [17, -17], [-17, -17]];
let dispose: (() => void) | undefined;

onMounted(() => {
  const motion = matchMedia("(any-hover: hover) and (prefers-reduced-motion: no-preference)");
  let stage: HTMLElement | null = null;
  let pointer: { x: number; y: number } | null = null;
  let frame = 0;
  let target = 0;
  let strength = 0;
  let previousTime = 0;
  let dirty = false;

  function release() {
    stage?.removeAttribute("data-dust-brush");
    stage = null;
    strength = 0;
  }

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    dirty = false;
    pointer = null;
    target = 0;
    release();
  }

  function measure(card: HTMLElement, x: number, y: number) {
    const box = card.getBoundingClientRect();
    // Distance to the fraying contour, including the rounded corners.
    const inset = box.width * 10 / 256;
    const corner = box.width * 9 / 256;
    const dx = Math.abs(x - box.left - box.width / 2) - (box.width / 2 - inset - corner);
    const dy = Math.abs(y - box.top - box.height / 2) - (box.height / 2 - inset - corner);
    const distance = Math.abs(Math.hypot(Math.max(0, dx), Math.max(0, dy)) + Math.min(0, Math.max(dx, dy)) - corner);
    const radius = Math.min(49, Math.max(28, box.width * 0.15));
    return { card, box, distance, radius };
  }

  function cardAt(x: number, y: number) {
    const container = document.elementFromPoint(x, y)?.closest(".game-card-container");
    return container?.querySelector<HTMLElement>(".card-tilt-container > .game-card--synthesised:not(.card-skin-off *)");
  }

  function nearCard(x: number, y: number) {
    const modal = document.querySelector(".floating-card-wrapper");
    const direct = modal
      ? modal.querySelector<HTMLElement>(".game-card--synthesised:not(.game-card--phasing)")
      : cardAt(x, y);
    if (direct) return measure(direct, x, y);
    if (modal) return null;
    // In a narrow gutter the pointer can reach two cards. Pick the closer rim.
    const candidates = new Set(probes.map(([dx, dy]) => cardAt(x + dx, y + dy)));
    let nearest: ReturnType<typeof measure> | null = null;
    for (const card of candidates) {
      if (!card) continue;
      const hit = measure(card, x, y);
      if (!nearest || hit.distance < nearest.distance) nearest = hit;
    }
    return nearest;
  }

  function aim(x: number, y: number) {
    const hit = nearCard(x, y);
    target = 0;
    if (!hit || hit.distance >= hit.radius || !filter.value || !field.value) return;
    const { card, box, distance, radius } = hit;

    const plane = card.parentElement!;
    const origin = plane.getBoundingClientRect();
    if (stage !== plane) {
      release();
      stage = plane;
      stage.setAttribute("data-dust-brush", "");
    }
    // The legacy stage fills the screen. Limit the filtered area to the card
    // and its controls, and the actual displacement to the pointer's footprint.
    filter.value.setAttribute("x", String(box.left - origin.left - 72));
    filter.value.setAttribute("y", String(box.top - origin.top - 72));
    filter.value.setAttribute("width", String(box.width + 144));
    filter.value.setAttribute("height", String(box.height + 144));
    field.value.setAttribute("x", String(x - origin.left - radius));
    field.value.setAttribute("y", String(y - origin.top - radius));
    field.value.setAttribute("width", String(2 * radius));
    field.value.setAttribute("height", String(2 * radius));
    target = radius * 0.74 * (1 - (distance / radius) ** 2);
  }

  function tick(now: number) {
    frame = 0;
    if (dirty && pointer) aim(pointer.x, pointer.y);
    dirty = false;
    if (!stage) return;
    if (!stage.isConnected) return clear();
    const dt = Math.min(64, now - previousTime);
    previousTime = now;
    strength += (target - strength) * (1 - Math.exp(-dt / (target ? 65 : 135)));
    if (Math.abs(target - strength) < 0.12) strength = target;
    push.value?.setAttribute("scale", strength.toFixed(2));
    if (!strength && !target) release();
    else if (strength !== target) frame = requestAnimationFrame(tick);
  }

  function schedule() {
    if (!frame) {
      previousTime = performance.now() - 16;
      frame = requestAnimationFrame(tick);
    }
  }

  function move(event: PointerEvent) {
    if (!motion.matches || event.pointerType === "touch" || document.documentElement.dataset.cartes !== "plein") {
      if (stage) clear();
      return;
    }
    pointer = { x: event.clientX, y: event.clientY };
    dirty = true;
    schedule();
  }

  function leave(event: PointerEvent) {
    if (event.relatedTarget) return;
    pointer = null;
    dirty = false;
    target = 0;
    if (stage) schedule();
  }

  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  window.addEventListener("pointermove", move, options);
  window.addEventListener("pointerout", leave, options);
  for (const event of ["pointercancel", "pointerdown", "blur", "resize", "keydown"]) {
    window.addEventListener(event, clear, options);
  }
  document.addEventListener("scroll", clear, { ...options, capture: true });
  document.addEventListener("visibilitychange", clear, options);
  motion.addEventListener("change", clear, options);
  dispose = () => { controller.abort(); clear(); };
});
onBeforeUnmount(() => dispose?.());
</script>

<template>
  <filter id="lc-dust-push" ref="filter" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage ref="field" href="/textures/synth-dust-field.png" x="0" y="0" width="1" height="1" result="field" />
    <!-- Opening the local alpha removes isolated specks and leaves the solid edge. -->
    <feComposite in="SourceAlpha" in2="field" operator="in" result="patch" />
    <feMorphology in="patch" operator="erode" radius="1.5" />
    <feMorphology operator="dilate" radius="2" />
    <feComponentTransfer result="surface"><feFuncA type="linear" slope="12" /></feComponentTransfer>
    <feComposite in="SourceGraphic" in2="field" operator="in" />
    <feComposite in2="surface" operator="out" result="dust" />
    <feComposite in="SourceGraphic" in2="dust" operator="arithmetic" k2="1" k3="-1" result="fixed" />
    <feFlood flood-color="#808080" />
    <feMerge result="vectors"><feMergeNode /><feMergeNode in="field" /></feMerge>
    <feDisplacementMap ref="push" in="dust" in2="vectors" scale="0" xChannelSelector="R" yChannelSelector="G" result="displaced" />
    <feComposite in="fixed" in2="displaced" operator="arithmetic" k2="1" k3="1" />
  </filter>
</template>
