/**
 * Keeps a sticky side sheet fully readable without giving it its own scroll.
 *
 * A sheet that fits in the window sticks under the header. A taller sheet sticks by its
 * bottom instead: it scrolls with the page until its last line is in view, then holds.
 * The offset is written to `--vault-sidebar-top`, read by `.vault__sidebar` in vault.css.
 */
const BOTTOM_MARGIN = 16;

export function useStickySheet(target: Ref<HTMLElement | null | undefined>) {
  let observer: ResizeObserver | undefined;

  function update() {
    const el = target.value;
    if (!el) return;
    const headerOffset = parseFloat(getComputedStyle(el).getPropertyValue("--vault-sticky-top")) || 110;
    const room = window.innerHeight - el.offsetHeight - BOTTOM_MARGIN;
    el.style.setProperty("--vault-sidebar-top", `${Math.min(headerOffset, room)}px`);
  }

  onMounted(() => {
    observer = new ResizeObserver(update);
    if (target.value) observer.observe(target.value);
    window.addEventListener("resize", update, { passive: true });
    update();
  });

  onBeforeUnmount(() => {
    observer?.disconnect();
    window.removeEventListener("resize", update);
  });
}
