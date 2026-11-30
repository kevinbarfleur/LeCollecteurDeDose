<script setup lang="ts">
const { t } = useI18n();
const { loggedIn, user, clear } = useUserSession();
const season = useRuntimeConfig().public.cardSets;

// Repli sur l'initiale quand l'avatar Twitch est absent ou ne charge pas
const avatarFailed = ref(false);
const showAvatarImage = computed(() => !!user.value?.avatar && !avatarFailed.value);
const avatarInitial = computed(() =>
  (user.value?.displayName || user.value?.login || "?").trim().charAt(0).toUpperCase()
);
watch(() => user.value?.avatar, () => { avatarFailed.value = false; });

const handleLogout = async () => {
  if (!season) await $fetch("/api/auth/logout", { method: "POST" });
  await clear();
  navigateTo("/");
};
</script>

<template>
  <div class="twitch-auth">
    <div v-if="loggedIn && user" class="twitch-auth__user">
      <img
        v-if="showAvatarImage"
        :src="user.avatar"
        alt=""
        class="twitch-auth__avatar"
        @error="avatarFailed = true"
      />
      <span v-else class="twitch-auth__avatar twitch-auth__avatar--initial" aria-hidden="true">
        {{ avatarInitial }}
      </span>
      <span class="twitch-auth__name">{{ user.displayName }}</span>
      <RunicButton
        variant="danger"
        size="sm"
        icon="logout"
        class="twitch-auth__logout-btn"
        :title="t('auth.logout')"
        @click="handleLogout"
      >
        <span class="sr-only">{{ t("auth.logout") }}</span>
      </RunicButton>
    </div>

    <RunicButton
      v-else
      :href="season ? '/auth/twitch/start' : '/auth/twitch'"
      :external="season"
      variant="twitch"
      size="sm"
      icon="twitch"
    >
      {{ t("auth.login") }}
    </RunicButton>
  </div>
</template>

<style scoped>
.twitch-auth__user {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.twitch-auth__avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(175, 96, 37, 0.6);
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.6);
  object-fit: cover;
  flex-shrink: 0;
}

.twitch-auth__avatar--initial {
  display: grid;
  place-items: center;
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 700;
  color: #e8dcc6;
  background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a);
}

.twitch-auth__name {
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  color: #d6cfc4;
  display: none;
}

@media (min-width: 640px) {
  .twitch-auth__name {
    display: block;
  }
}

.twitch-auth__logout-btn {
  padding: 0.5rem !important;
}

.twitch-auth__logout-btn :deep(.runic-button__text) {
  display: none;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
