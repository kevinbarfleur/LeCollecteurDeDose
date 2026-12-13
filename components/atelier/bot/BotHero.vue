<script setup lang="ts">
// Atelier (development only): the banner of the bot's tab. It replaces the two panels of today (the
// app's own « Bot sur ce PC », drawn apart from the site, and « Connexion Twitch »): one place that says
// the state in plain words, its four checks, where the bot runs, and the one button that matters.
// The console of this PC stays, folded: the detailed journal below tells what the bot did; the console
// is only needed when the bot does not even start (a missing setting, an unreachable database).
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import BotPowerButton from './BotPowerButton.vue'
import { CONSOLE_LINES, type BotView } from './botStates'

defineProps<{ view: BotView }>()
defineEmits<{ press: [] }>()
const consoleOpen = ref(false)
</script>

<template>
  <RunicBox padding="md" :wear="false" class="admin-panel hero" :data-tone="view.tone">
    <div class="hero__main">
      <div class="hero__seal" aria-hidden="true">
        <span class="hero__ring" />
        <AdminEmblem id="bot" :size="58" :dim="view.tone === 'off' || view.tone === 'alarm'" />
      </div>

      <div class="hero__state">
        <h2>{{ view.headline }}</h2>
        <p class="hero__detail">{{ view.detail }}</p>
        <ul class="hero__checks">
          <li v-for="check in view.checks" :key="check.label" :data-ok="check.ok === null ? 'none' : check.ok">
            <i aria-hidden="true" />
            <span>{{ check.label }}</span>
            <small>{{ check.detail }}</small>
          </li>
        </ul>
      </div>

      <div class="hero__action">
        <BotPowerButton v-if="view.action" :kind="view.action.kind" :label="view.action.label" @press="$emit('press')" />
        <p v-else class="hero__note">{{ view.note }}</p>
      </div>
    </div>

    <p v-if="view.problem" class="hero__problem" role="alert">
      <strong>{{ view.problem.text }}</strong>
      <button type="button" class="hero__link">{{ view.problem.fix }}</button>
    </p>

    <footer class="hero__foot">
      <dl class="hero__facts">
        <div><dt>Chaîne</dt><dd>#les_doseurs</dd></div>
        <div><dt>Compte</dt><dd>lecollecteurdedose</dd></div>
        <div><dt>Application</dt><dd>0.4.17</dd></div>
        <div><dt>PC</dt><dd>{{ view.state === 'elsewhere' ? 'BUREAU-MAXIME' : 'Purifying-desktop' }}<small v-if="view.state !== 'elsewhere' && view.state !== 'web'"> (ce PC)</small></dd></div>
      </dl>
      <div v-if="view.state !== 'web'" class="hero__tools">
        <button type="button" class="hero__tool" :aria-expanded="consoleOpen" @click="consoleOpen = !consoleOpen">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4l4 4-4 4M8.5 12H13" /></svg>
          Console de ce PC
          <small v-if="view.tone === 'alarm'">1 erreur</small>
        </button>
        <button type="button" class="hero__tool">
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.2" /><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4" /></svg>
          Configuration
        </button>
      </div>
    </footer>

    <div v-if="consoleOpen" class="hero__console" role="log" aria-label="Console de ce PC">
      <p v-for="line in CONSOLE_LINES" :key="line.at + line.text" :data-level="line.level">
        <time>{{ line.at }}</time><span>{{ line.text }}</span>
      </p>
      <p v-if="view.tone === 'alarm'" data-level="error">
        <time>04:02:11</time><span>Réglage manquant dans la configuration : TWITCH_BOT_OAUTH_TOKEN</span>
      </p>
    </div>
  </RunicBox>
</template>

<style scoped>
.hero { --tone: #7fcf8e; position: relative; overflow: hidden; }
.hero[data-tone="busy"] { --tone: #e3b062; }
.hero[data-tone="off"] { --tone: #8d8478; }
.hero[data-tone="alarm"] { --tone: #ef7a62; }
.hero[data-tone="away"] { --tone: #8fb6dc; }
.hero::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 50% 120% at 6% 40%, color-mix(in srgb, var(--tone) 12%, transparent), transparent 70%);
  pointer-events: none;
}

.hero__main {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: clamp(16px, 2.4vw, 34px);
}

/* The bot's seal: its emblem in a ring that breathes in its colour */
.hero__seal { position: relative; display: grid; place-items: center; width: 104px; aspect-ratio: 1; }
.hero__ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(circle, #2a2019, #110d0a 70%);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--tone) 55%, #3a2a1c), 0 0 0 7px #0f0c0a, 0 0 0 8px #5d4229, 0 0 40px color-mix(in srgb, var(--tone) 35%, transparent);
}
.hero[data-tone="ok"] .hero__ring,
.hero[data-tone="away"] .hero__ring { animation: hero-breathe 3.4s ease-in-out infinite; }
.hero[data-tone="busy"] .hero__ring { animation: hero-breathe 1.2s ease-in-out infinite; }
@keyframes hero-breathe { 50% { box-shadow: 0 0 0 2px color-mix(in srgb, var(--tone) 80%, #3a2a1c), 0 0 0 7px #0f0c0a, 0 0 0 8px #5d4229, 0 0 60px color-mix(in srgb, var(--tone) 55%, transparent); } }
.hero__seal > :not(.hero__ring) { position: relative; }

.hero__state { display: grid; gap: 6px; min-width: 0; }
.hero__badge {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border: 1px solid color-mix(in srgb, var(--tone) 45%, #3a2a1c);
  border-radius: 3px;
  background: color-mix(in srgb, var(--tone) 12%, #120e0b);
  color: color-mix(in srgb, var(--tone) 75%, #fff);
  font: 700 .6rem/1 var(--admin-display);
  letter-spacing: .14em;
  text-transform: uppercase;
}
.hero__badge i { width: 7px; aspect-ratio: 1; border-radius: 50%; background: var(--tone); box-shadow: 0 0 8px var(--tone); }
.hero__state h2 { font: 700 clamp(1.3rem, 2vw, 1.7rem)/1.15 var(--admin-display); letter-spacing: .03em; }
.hero__detail { color: var(--admin-muted); font: italic 1rem/1.35 var(--admin-body); }

.hero__checks { display: flex; flex-wrap: wrap; gap: 6px 8px; margin: 6px 0 0; padding: 0; list-style: none; }
.hero__checks li {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 5px 10px 5px 8px;
  border: 1px solid #4a3725;
  border-radius: 4px;
  background: #120e0bcc;
  font: 600 .74rem/1 var(--admin-display);
  letter-spacing: .03em;
}
.hero__checks li small { color: var(--admin-muted); font: italic .86rem/1 var(--admin-body); letter-spacing: 0; }
.hero__checks li i { width: 7px; aspect-ratio: 1; border-radius: 50%; align-self: center; background: #6f675d; }
.hero__checks li[data-ok="true"] i { background: #7fcf8e; box-shadow: 0 0 6px #7fcf8e; }
.hero__checks li[data-ok="false"] i { background: #e3b062; box-shadow: 0 0 6px #e3b062; }

.hero__action { display: grid; justify-items: center; min-width: 150px; }
.hero__note {
  max-width: 220px;
  padding: 10px 12px;
  border: 1px dashed color-mix(in srgb, var(--tone) 40%, #3a2a1c);
  border-radius: 4px;
  color: var(--admin-muted);
  font: italic .95rem/1.3 var(--admin-body);
  text-align: center;
}

.hero__problem {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-top: 16px;
  padding: 10px 14px;
  border: 1px solid #8a4636;
  border-left: 3px solid #ef7a62;
  border-radius: 4px;
  background: #2a1512cc;
}
.hero__problem strong { color: #f7c2b2; font: 600 1rem/1.3 var(--admin-body); }
.hero__link {
  padding: 0;
  border: 0;
  background: none;
  color: #f2b49e;
  font: 700 .7rem/1 var(--admin-display);
  letter-spacing: .1em;
  text-decoration: underline;
  text-transform: uppercase;
  cursor: pointer;
}

.hero__foot {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--admin-border);
}
.hero__facts { display: flex; flex-wrap: wrap; gap: 6px 26px; }
.hero__facts div { display: grid; gap: 3px; }
.hero__facts dt { color: var(--admin-gold-dim); font: 700 .56rem/1 var(--admin-display); letter-spacing: .2em; text-transform: uppercase; }
.hero__facts dd { margin: 0; color: var(--admin-text); font: 1rem/1.1 var(--admin-body); }
.hero__facts dd small { color: var(--admin-muted); font-style: italic; }
.hero__tools { display: flex; gap: 8px; }
.hero__tool {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 0 11px;
  border: 1px solid #5a4029;
  border-radius: 4px;
  background: #17120ecc;
  color: var(--admin-text);
  font: 600 .7rem/1 var(--admin-display);
  letter-spacing: .06em;
  cursor: pointer;
}
.hero__tool:hover { border-color: #8a643f; background: #241b14; }
.hero__tool svg { width: 14px; fill: none; stroke: var(--admin-gold); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.hero__tool small { padding: 2px 5px; border-radius: 3px; background: #6b2a1f; color: #ffd1c2; font: 700 .58rem/1 var(--admin-display); }
.hero__tool[aria-expanded="true"] { border-color: #8a643f; background: #2a1f16; }

.hero__console {
  position: relative;
  display: grid;
  max-height: 210px;
  margin-top: 12px;
  overflow: auto;
  padding: 8px 0;
  border: 1px solid #3a2a1c;
  border-radius: 4px;
  background: #0c0a09;
  font: .8rem/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace;
}
.hero__console p { display: grid; grid-template-columns: 76px 1fr; gap: 10px; padding: 1px 14px; color: #cfc4b2; }
.hero__console time { color: #7d7264; }
.hero__console [data-level="warning"] span { color: #e3b062; }
.hero__console [data-level="error"] { background: #2a1512; }
.hero__console [data-level="error"] span { color: #f29a82; }

@media (max-width: 980px) {
  .hero__main { grid-template-columns: auto minmax(0, 1fr); }
  .hero__action { grid-column: 1 / -1; justify-items: start; }
}
@media (prefers-reduced-motion: reduce) { .hero__ring { animation: none !important; } }
</style>
