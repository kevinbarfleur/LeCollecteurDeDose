/**
 * Whether a `position: sticky` element is currently stuck at the top of the screen.
 * Used to put a solid background behind a sticky bar only when it helps.
 *
 * The browser tells when the bar touches its sticky line (an IntersectionObserver whose top edge sits
 * one pixel below that line), with the bar's position in the same answer. Reading its style and its
 * position at each scroll event instead made the browser lay the page out again in the middle of the
 * Coffre's scroll, right after its window of cards had changed (13 ms a second, the main thread four
 * times slower, measured December 12, 2026).
 */
export function useStuck(target: Ref<HTMLElement | null | undefined>) {
  const stuck = ref(false);
  let observer: IntersectionObserver | undefined;

  function observe() {
    observer?.disconnect();
    observer = undefined;
    const el = target.value;
    if (!el) return;
    const top = parseFloat(getComputedStyle(el).top);
    if (Number.isNaN(top)) {
      stuck.value = false;
      return;
    }
    observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      stuck.value = entry.intersectionRatio < 1
        && entry.boundingClientRect.top <= top + 0.5
        && window.scrollY > 0;
    }, { rootMargin: `${-Math.ceil(top + 1)}px 0px 0px 0px`, threshold: [1] });
    observer.observe(el);
  }

  onMounted(() => {
    observe();
    // The sticky line may change with the layout (a smaller screen moves the bar).
    window.addEventListener("resize", observe, { passive: true });
  });
  watch(target, () => observe());

  onBeforeUnmount(() => {
    observer?.disconnect();
    window.removeEventListener("resize", observe);
  });

  return stuck;
}
