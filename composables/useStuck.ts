/**
 * Indique si un élément `position: sticky` est actuellement collé en haut de l'écran.
 * Sert à poser un fond plein derrière une barre collante seulement quand c'est utile.
 */
export function useStuck(target: Ref<HTMLElement | null | undefined>) {
  const stuck = ref(false);

  function update() {
    const el = target.value;
    if (!el) return;
    const top = parseFloat(getComputedStyle(el).top);
    if (Number.isNaN(top)) {
      stuck.value = false;
      return;
    }
    stuck.value = el.getBoundingClientRect().top <= top + 0.5 && window.scrollY > 0;
  }

  onMounted(() => {
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
  });

  onBeforeUnmount(() => {
    window.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  });

  return stuck;
}
