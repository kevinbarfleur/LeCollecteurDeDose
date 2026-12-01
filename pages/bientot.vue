<script setup lang="ts">
import { seasonLaunchDate, seasonLaunchLabel } from "~/utils/seasonLaunch";
definePageMeta({ layout: false });

const config = useRuntimeConfig().public;
const route = useRoute();
const { loggedIn, user, clear } = useUserSession();
const { data } = await useFetch<{ allowed: boolean }>("/api/sets/prelaunch", {
  key: "collector-prelaunch-access",
});
const allowed = computed(() => Boolean(data.value?.allowed));
const authFailed = computed(() => route.query.error === "auth_failed");

useHead({
  title: "Nouvelle collection le " + seasonLaunchLabel + " · Le Collecteur de Dose",
  meta: [{ name: "description", content: "La nouvelle collection de cartes arrive le " + seasonLaunchLabel + " pour la sortie de Path of Exile 2 en version 1.0." }],
});

async function changeAccount() {
  await clear();
  await navigateTo("/auth/twitch/start", { external: true });
}
</script>

<template>
  <main class="launch" aria-labelledby="launch-title">
    <section class="launch__panel">
      <RunicOrnament position="tl" seed="launch-tl" class="launch__corner launch__corner--tl" />
      <RunicOrnament position="tr" seed="launch-tr" class="launch__corner launch__corner--tr" />
      <RunicOrnament position="bl" seed="launch-bl" class="launch__corner launch__corner--bl" />
      <RunicOrnament position="br" seed="launch-br" class="launch__corner launch__corner--br" />

      <img src="/images/logo.png" alt="" class="launch__mascot" width="108" height="108" />
      <p class="launch__brand">Le Collecteur de Dose</p>
      <h1 id="launch-title" class="launch__title">
        Nouvelle collection
        <time :datetime="seasonLaunchDate">{{ seasonLaunchLabel }}</time>
      </h1>
      <p class="launch__subtitle">Pour la sortie de <em>Path of Exile 2</em> en version 1.0.</p>

      <div v-if="config.setsTwitchLogin" class="launch__access">
        <RunicButton v-if="allowed" to="/" variant="primary" size="sm">Entrer sur le site</RunicButton>
        <RunicButton v-else-if="loggedIn" variant="ghost" size="sm" @click="changeAccount">
          Se reconnecter avec Twitch
        </RunicButton>
        <RunicButton v-else href="/auth/twitch/start" :external="false" variant="ghost" size="sm" icon="twitch">
          Connexion Twitch
        </RunicButton>
        <p v-if="loggedIn && !allowed && user?.id" class="launch__account">
          Ton identifiant Twitch <code>{{ user.id }}</code>
        </p>
        <p v-if="authFailed" class="launch__error" role="status">La connexion Twitch a échoué. Tu peux réessayer.</p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.launch {
  display: grid;
  place-items: center;
  min-height: 100svh;
  box-sizing: border-box;
  padding: clamp(1rem, 6vw, 4rem);
  background:
    radial-gradient(ellipse 74% 64% at 50% 31%, #2a1c14 0%, #141010 48%, transparent 86%),
    linear-gradient(152deg, #0d0c0d, #09090c);
  color: #ebdbc1;
  text-align: center;
}

.launch__panel {
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  width: min(100%, 49rem);
  padding: clamp(2rem, 8vw, 4.5rem) clamp(1rem, 6vw, 3.5rem);
  border: 1px solid #66482e;
  border-radius: 8px;
  background: radial-gradient(ellipse at 50% 20%, #281d17, #100e10 76%);
  box-shadow: inset 0 0 5rem #0706099c, 0 1.8rem 5rem #0008;
}

.launch__panel::before {
  content: "";
  position: absolute;
  inset: 7px;
  z-index: -1;
  border: 1px solid #a974462a;
  border-radius: 4px;
  pointer-events: none;
}

.launch__corner {
  position: absolute;
  width: clamp(2.3rem, 7vw, 4.3rem);
  height: clamp(2.3rem, 7vw, 4.3rem);
  pointer-events: none;
}

.launch__corner--tl { top: 5px; left: 5px; }
.launch__corner--tr { top: 5px; right: 5px; }
.launch__corner--bl { bottom: 5px; left: 5px; }
.launch__corner--br { bottom: 5px; right: 5px; }

.launch__mascot {
  width: clamp(4.75rem, 13vw, 6.75rem);
  height: auto;
  margin: 0 auto .7rem;
  filter: drop-shadow(0 .4rem .9rem #090507);
}

.launch__brand {
  margin: 0 0 1.1rem;
  color: #c7a17b;
  font: 700 clamp(.63rem, 2vw, .85rem) "Cinzel", Georgia, serif;
  letter-spacing: .13em;
}

.launch__title {
  margin: 0;
  font: 700 clamp(1.5rem, 5.1vw, 3.1rem) / 1.14 "Cinzel", Georgia, serif;
}

.launch__title time {
  display: block;
  margin-top: .38rem;
  color: #e4ac67;
}

.launch__subtitle {
  margin: 1.15rem 0 0;
  color: #cbbba8;
  font: 400 clamp(1rem, 3vw, 1.24rem) / 1.35 "Crimson Text", Georgia, serif;
}

.launch__access { margin-top: 2rem; }
.launch__account {
  margin: .25rem 0 0;
  color: #c3ae91;
  font-size: .85rem;
}

.launch__account code { margin-left: .35rem; color: #ebdbc1; user-select: all; }

.launch__error { margin-top: .7rem; color: #e6aa97; }
</style>
