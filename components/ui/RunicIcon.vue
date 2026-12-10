<script setup lang="ts">
/**
 * RunicIcon Component
 * Centralized SVG icon component for consistent icon usage across the app.
 */

type IconName =
  | "close"
  | "search"
  | "filter"
  | "play"
  | "pause"
  | "users"
  | "logout"
  | "settings"
  | "twitch"
  | "youtube"
  | "external"
  | "chevron-down"
  | "chevron-up"
  | "check"
  | "question"
  | "grid"
  | "cards"
  | "altar"
  | "bolt"
  | "sliders"
  | "archive"
  | "journal"
  | "shield"
  | "pack"
  | "edit"
  | "menu"
  | "refresh"
  | "gift"
  | "scale"
  | "temple"
  | "market";

type IconSize = "xs" | "sm" | "md" | "lg" | "xl";

const props = withDefaults(
  defineProps<{
    name: IconName;
    size?: IconSize;
    class?: string;
  }>(),
  {
    size: "md",
  }
);

const sizeClasses: Record<IconSize, string> = {
  xs: "w-3 h-3",
  sm: "w-4 h-4",
  md: "w-5 h-5",
  lg: "w-6 h-6",
  xl: "w-8 h-8",
};

const iconSize = computed(() => sizeClasses[props.size]);
</script>

<template>
  <svg
    :class="[iconSize, props.class]"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-if="name === 'grid'" d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
    <path v-else-if="name === 'cards'" d="M8 3h11v16H8zM4 7v15h11M11 8h5m-5 5h4" />
    <path v-else-if="name === 'altar'" d="m12 2 5 6-5 6-5-6 5-6Zm0 4v4M3 16h18m-16 0 2 5h10l2-5" />
    <path v-else-if="name === 'bolt'" d="m13 2-9 11h7l-1 9 10-12h-7l1-8Z" />
    <path v-else-if="name === 'sliders'" d="M5 4v6m0 4v6M12 4v10m0 4v2m7-16v3m0 4v9M2 10h6m1 4h6m1-7h6" />
    <path v-else-if="name === 'archive'" d="M3 5h18v5H3zM5 10v10h14V10m-9 4h4" />
    <path v-else-if="name === 'journal'" d="M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4" />
    <path v-else-if="name === 'shield'" d="m12 2 8 4v6c0 4-2.5 7-8 10-5.5-3-8-6-8-10V6l8-4Zm-3 10 2 2 4-4" />
    <path v-else-if="name === 'pack'" d="M4 6 12 2l8 4v13l-8 3-8-3V6Zm0 0 8 3 8-3m-8 3v13M8 4l8 3" />
    <path v-else-if="name === 'edit'" d="m4 20 1-5L16 4l4 4L9 19l-5 1ZM13 7l4 4" />
    <path v-else-if="name === 'menu'" d="M4 6h16M4 12h16M4 18h16" />
    <path v-else-if="name === 'refresh'" d="M20 5v5h-5M4 19v-5h5m10.5-4A7.5 7.5 0 0 0 6 6.5m-1.5 7A7.5 7.5 0 0 0 18 17.5" />
    <path v-else-if="name === 'scale'" d="M12 3v18M8 21h8M5 6h14M5 6l-3 7a3 3 0 0 0 6 0L5 6Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z" />
    <path v-else-if="name === 'gift'" d="M4 10h16v11H4zM3 6h18v4H3zM12 6v15m0-15C8-1 3 4 8 6m4 0c4-7 9-2 4 0" />
    <path v-else-if="name === 'temple'" d="M2 10 12 3l10 7M4 10h16M3 21h18M6 10v11M10 10v11M14 10v11M18 10v11" />
    <path v-else-if="name === 'market'" d="M3 9 5 4h14l2 5M3 9v1a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 13v8h14v-8M10 21v-5h4v5" />

    <!-- Close (X) -->
    <template v-else-if="name === 'close'">
      <path d="M18 6L6 18M6 6l12 12" />
    </template>

    <!-- Search -->
    <template v-else-if="name === 'search'">
      <circle cx="11" cy="11" r="8" />
      <path d="M21 21l-4.35-4.35" />
    </template>

    <!-- Filter -->
    <template v-else-if="name === 'filter'">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </template>

    <!-- Play -->
    <template v-else-if="name === 'play'">
      <polygon points="5 3 19 12 5 21 5 3" />
    </template>

    <!-- Pause -->
    <template v-else-if="name === 'pause'">
      <rect x="6" y="4" width="4" height="16" />
      <rect x="14" y="4" width="4" height="16" />
    </template>

    <!-- Users -->
    <template v-else-if="name === 'users'">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </template>

    <!-- Logout -->
    <template v-else-if="name === 'logout'">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </template>

    <!-- Settings -->
    <template v-else-if="name === 'settings'">
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"
      />
    </template>

    <!-- Twitch -->
    <template v-else-if="name === 'twitch'">
      <path
        d="M21 2H3v16h5v4l4-4h5l4-4V2zm-10 9V7m5 4V7"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
    </template>

    <!-- YouTube -->
    <template v-else-if="name === 'youtube'">
      <path
        d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"
      />
      <polygon
        points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"
        fill="currentColor"
        stroke="none"
      />
    </template>

    <!-- External Link -->
    <template v-else-if="name === 'external'">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </template>

    <!-- Chevron Down -->
    <template v-else-if="name === 'chevron-down'">
      <polyline points="6 9 12 15 18 9" />
    </template>

    <!-- Chevron Up -->
    <template v-else-if="name === 'chevron-up'">
      <polyline points="18 15 12 9 6 15" />
    </template>

    <!-- Check -->
    <template v-else-if="name === 'check'">
      <polyline points="20 6 9 17 4 12" />
    </template>

    <!-- Question Mark -->
    <template v-else-if="name === 'question'">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </template>
  </svg>
</template>
