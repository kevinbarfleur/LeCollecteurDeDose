<script setup lang="ts">
interface Props {
  to?: string;
  href?: string;
  external?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "twitch" | "youtube" | "danger";
  size?: "xs" | "sm" | "md" | "lg";
  icon?:
    | "twitch"
    | "youtube"
    | "collection"
    | "catalogue"
    | "arrow-right"
    | "external"
    | "logout"
    | "document"
    | "settings"
    | "close"
    | "record"
    | "play"
    | "edit";
  iconOnly?: boolean;
  type?: "button" | "submit" | "reset";
  runeLeft?: string;
  runeRight?: string;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: "primary",
  size: "md",
  external: true,
  iconOnly: false,
  type: "button",
  runeLeft: "◆",
  runeRight: "◆",
  disabled: false,
});

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

// Determine which component to render
const componentTag = computed(() => {
  if (props.to) return resolveComponent("NuxtLink");
  if (props.href) return "a";
  return "button";
});

const componentProps = computed(() => {
  if (props.to) return { to: props.to };
  if (props.href) {
    if (props.external) {
      return { href: props.href, target: "_blank", rel: "noopener noreferrer" };
    }
    return { href: props.href };
  }
  return { type: props.type, disabled: props.disabled };
});

const handleClick = (event: MouseEvent) => {
  if (!props.disabled) {
    emit("click", event);
  }
};
</script>

<template>
  <component
    :is="componentTag"
    v-bind="componentProps"
    class="runic-button"
    :class="[
      `runic-button--${variant}`,
      `runic-button--${size}`,
      { 'runic-button--disabled': disabled },
      { 'runic-button--has-icon': icon },
      { 'runic-button--icon-only': iconOnly },
    ]"
    @click="handleClick"
  >
    <!-- Icon -->
    <svg
      v-if="icon === 'twitch'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path
        d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z"
      />
    </svg>
    <svg
      v-else-if="icon === 'youtube'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path
        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
      />
    </svg>
    <svg
      v-else-if="icon === 'collection'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
      />
    </svg>
    <svg
      v-else-if="icon === 'catalogue'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
      />
    </svg>
    <svg
      v-else-if="icon === 'arrow-right'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M14 5l7 7m0 0l-7 7m7-7H3"
      />
    </svg>
    <svg
      v-else-if="icon === 'external'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
      />
    </svg>
    <svg
      v-else-if="icon === 'logout'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
      />
    </svg>
    <svg
      v-else-if="icon === 'document'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    </svg>
    <svg
      v-else-if="icon === 'settings'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
      />
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
      />
    </svg>
    <svg
      v-else-if="icon === 'close'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M6 18L18 6M6 6l12 12"
      />
    </svg>
    <svg
      v-else-if="icon === 'record'"
      class="runic-button__icon runic-button__icon--record"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <circle cx="12" cy="12" r="8" />
    </svg>
    <svg
      v-else-if="icon === 'play'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
    <svg
      v-else-if="icon === 'edit'"
      class="runic-button__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
      />
    </svg>

    <!-- Left Rune (only if no icon) -->
    <span
      v-if="runeLeft && !icon"
      class="runic-button__rune runic-button__rune--left" aria-hidden="true"
    >
      {{ runeLeft }}
    </span>

    <!-- Text (hidden when iconOnly) -->
    <span v-if="!iconOnly" class="runic-button__text">
      <slot />
    </span>

    <!-- Right Rune -->
    <span
      v-if="runeRight && !icon"
      class="runic-button__rune runic-button__rune--right" aria-hidden="true"
    >
      {{ runeRight }}
    </span>
  </component>
</template>

<style scoped>
/* ==========================================================================
   RunicButton : une plaque de matière (fer forgé ou pierre taillée selon
   data-materiau). Biseau clair en haut, ombre en bas, filet métallique,
   texte gravé. Au survol, le filet chauffe et une braise court sous la plaque.
   ========================================================================== */
.runic-button {
  --b-h: 44px;
  --b-px: 22px;
  --b-fs: 0.8125rem;
  --b-rim: var(--mat-rim);
  --b-face: var(--mat-face);
  --b-face-hover: var(--mat-face-hover);
  --b-text: var(--mat-text);
  --b-text-hover: var(--mat-text-hover);

  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.65em;
  min-height: var(--b-h);
  padding: 0 var(--b-px);
  font-family: "Cinzel", serif;
  font-weight: 700;
  font-size: var(--b-fs);
  letter-spacing: 0.12em;
  line-height: 1;
  text-transform: uppercase;
  text-decoration: none;
  white-space: nowrap;
  color: var(--b-text);
  text-shadow: var(--mat-engrave);
  background: var(--mat-ornament), var(--b-face);
  border: 1px solid var(--mat-outline);
  border-radius: var(--mat-radius);
  box-shadow:
    inset 0 0 0 1px var(--b-rim),
    inset 0 2px 0 var(--mat-edge-light),
    inset 0 -2px 0 var(--mat-edge-dark),
    0 2px 0 rgba(0, 0, 0, 0.55),
    0 8px 18px -8px rgba(0, 0, 0, 0.85);
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    color 0.2s ease,
    box-shadow 0.25s ease,
    filter 0.25s ease,
    transform 0.1s ease;
}

/* Texture de la matière, sous le texte */
.runic-button::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--mat-texture) 0 0 / var(--mat-texture-size);
  mix-blend-mode: var(--mat-texture-blend);
  opacity: var(--mat-texture-opacity);
  pointer-events: none;
}

/* Braise qui court sous la plaque au survol */
.runic-button::after {
  content: "";
  position: absolute;
  left: 12%;
  right: 12%;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, transparent, var(--bronze-glow), transparent);
  box-shadow: 0 0 12px 1px var(--ember);
  opacity: 0;
  transform: scaleX(0.6);
  transition: opacity 0.25s ease, transform 0.35s ease;
  pointer-events: none;
}

.runic-button:hover:not(.runic-button--disabled) {
  color: var(--b-text-hover);
  background: var(--mat-ornament), var(--b-face-hover);
  box-shadow:
    inset 0 0 0 1px var(--mat-rim-hover),
    inset 0 2px 0 var(--mat-edge-light),
    inset 0 -2px 0 var(--mat-edge-dark),
    0 2px 0 rgba(0, 0, 0, 0.55),
    0 10px 22px -8px rgba(0, 0, 0, 0.9),
    0 0 18px -8px var(--ember);
}

.runic-button:hover:not(.runic-button--disabled)::after {
  opacity: 0.9;
  transform: scaleX(1);
}

.runic-button:active:not(.runic-button--disabled) {
  transform: translateY(1px);
  box-shadow:
    inset 0 0 0 1px var(--b-rim),
    inset 0 3px 8px rgba(0, 0, 0, 0.75),
    0 1px 0 rgba(0, 0, 0, 0.55);
}

.runic-button:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: 3px;
}

/* ---------- Variantes ---------- */
.runic-button--primary {
  --b-face: var(--mat-primary-face);
  --b-face-hover: var(--mat-primary-face-hover);
  --b-rim: var(--mat-primary-rim);
  --b-text: var(--mat-primary-text);
  --b-text-hover: #fff3dc;
}

.runic-button--primary:hover:not(.runic-button--disabled) {
  box-shadow:
    inset 0 0 0 1px var(--bronze-glow),
    inset 0 2px 0 rgba(255, 230, 190, 0.3),
    inset 0 -2px 0 var(--mat-edge-dark),
    0 2px 0 rgba(0, 0, 0, 0.55),
    0 10px 24px -8px rgba(0, 0, 0, 0.9),
    0 0 26px -6px var(--ember);
}

.runic-button--danger {
  --b-face: var(--mat-danger-face);
  --b-face-hover: var(--mat-danger-face);
  --b-rim: var(--mat-danger-rim);
  --b-text: var(--mat-danger-text);
  --b-text-hover: #fff0ea;
}

.runic-button--danger:hover:not(.runic-button--disabled) {
  filter: brightness(1.15);
}

/* Twitch et YouTube : la plaque reste dans la palette, la marque vit dans l'icône */
.runic-button--twitch .runic-button__icon {
  color: #a970ff;
}

.runic-button--youtube .runic-button__icon {
  color: #ff4e45;
}

/* Fantôme : pas de plaque, seulement le texte et la braise */
.runic-button--ghost {
  --b-text: var(--text-dim);
  --b-text-hover: var(--bronze-glow);
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}

.runic-button--ghost::before {
  display: none;
}

.runic-button--ghost:hover:not(.runic-button--disabled) {
  background: rgba(175, 96, 37, 0.07);
  box-shadow: none;
}

.runic-button--ghost:active:not(.runic-button--disabled) {
  box-shadow: none;
}

/* ---------- Tailles ---------- */
/* Les petites plaques n'ont pas la place pour les ornements */
.runic-button--xs,
.runic-button--sm,
.runic-button--icon-only {
  background: var(--b-face);
}

.runic-button--xs:hover:not(.runic-button--disabled),
.runic-button--sm:hover:not(.runic-button--disabled),
.runic-button--icon-only:hover:not(.runic-button--disabled) {
  background: var(--b-face-hover);
}

.runic-button--xs {
  --b-h: 28px;
  --b-px: 10px;
  --b-fs: 0.6875rem;
  letter-spacing: 0.08em;
}

.runic-button--sm {
  --b-h: 36px;
  --b-px: 14px;
  --b-fs: 0.75rem;
}

.runic-button--md {
  --b-h: 44px;
  --b-px: 22px;
  --b-fs: 0.8125rem;
}

.runic-button--lg {
  --b-h: 54px;
  --b-px: 32px;
  --b-fs: 0.9375rem;
  letter-spacing: 0.14em;
}

/* ---------- Contenu ---------- */
.runic-button__text {
  display: inline-flex;
  align-items: center;
  gap: 0.5em;
}

.runic-button__icon {
  width: 1.15em;
  height: 1.15em;
  flex-shrink: 0;
  filter: drop-shadow(0 1px 0 rgba(0, 0, 0, 0.8));
}

.runic-button--lg .runic-button__icon {
  width: 1.25em;
  height: 1.25em;
}

.runic-button__rune {
  font-size: 0.55em;
  color: var(--bronze-light);
  opacity: 0.55;
  text-shadow: none;
  transition: opacity 0.25s ease, text-shadow 0.25s ease, transform 0.25s ease;
}

.runic-button:hover:not(.runic-button--disabled) .runic-button__rune {
  opacity: 1;
  text-shadow: 0 0 8px var(--ember);
}

.runic-button:hover:not(.runic-button--disabled) .runic-button__rune--left {
  transform: translateX(-2px);
}

.runic-button:hover:not(.runic-button--disabled) .runic-button__rune--right {
  transform: translateX(2px);
}

.runic-button--icon-only {
  width: var(--b-h);
  padding: 0;
}

/* ---------- Désactivé ---------- */
.runic-button--disabled,
.runic-button:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  filter: grayscale(0.5);
}

@media (prefers-reduced-motion: reduce) {
  .runic-button,
  .runic-button::after,
  .runic-button__rune {
    transition: none;
  }
}
</style>
