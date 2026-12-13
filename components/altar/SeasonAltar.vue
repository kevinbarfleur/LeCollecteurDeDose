<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import NoBallsAltarNote from "~/components/noBalls/NoBallsAltarNote.vue";
import AscendancyAltarNote, { type AltarPowerEcho } from "~/components/ascendancy/AscendancyAltarNote.vue";
import PriestSaveDialog from "~/components/ascendancy/PriestSaveDialog.vue";
import type { AscendancyState, ExplorerState } from "~/types/ascendancy";
import type { AnyVaalOutcome, VaalOutcomeNewCard } from "~/types/vaalOutcome";
import { cardByUid, resolveSeasonCard, seasonCards } from "~/utils/staticCardCatalog";
import type { Card, CardTier } from "~/types/card";

const { setsTwitchLogin, setsLiveAltar } = useRuntimeConfig().public;
const { user } = useUserSession();
const { t } = useI18n();
const { data: settings } = useFetch('/api/sets/settings');
const fetchSeason = useRequestFetch();
const twitchId = computed(() => setsTwitchLogin ? user.value?.id : undefined);
const samples = [1214720421, 632870568, 1843623271].flatMap(uid => {
  const card = cardByUid.get(uid);
  return card ? [{ ...card, foil: false }, { ...card, uid: uid + .5, foil: true }] : [];
});

const cards = shallowRef<Card[]>(samples);
const catalogue = shallowRef<Card[]>(seasonCards);
const demo = ref(true);
const loading = ref(Boolean(twitchId.value));
const failed = ref(false);
const canForce = ref(false);
const live = ref(false);
const balance = ref(0);
const canPlayLive = computed(() => Boolean(setsLiveAltar && twitchId.value && settings.value?.altarOpen));
const revision = ref(0);
const retry = ref(0);
const noBalls = useNoBalls();
onMounted(() => { if (twitchId.value) void noBalls.refresh(); });
watch(live, liveMode => { if (liveMode) void noBalls.refresh(); });

onMounted(() => {
  watch(twitchId, () => { live.value = false; });
  watch([twitchId, retry, live], async ([id, , liveMode], _, onCleanup) => {
    let current = true;
    onCleanup(() => { current = false; });
    cards.value = liveMode ? [] : samples;
    catalogue.value = seasonCards;
    demo.value = !liveMode;
    balance.value = 0;
    loading.value = Boolean(id);
    failed.value = false;
    canForce.value = false;
    revision.value++;
    if (!id) return;

    const permission = fetchSeason<{ canForce: boolean }>("/api/sets/altar-permissions")
      .then(({ canForce: granted }) => { if (current) canForce.value = granted; })
      .catch(() => {});
    try {
      const result = await fetchSeason<{ vaalOrbs?: number; cards: Array<{ uid: number; tier: CardTier; normal: number; foil: number; reservedNormal?: number; reservedFoil?: number; streak?: number; descriptor: Card | null }> }>("/api/sets/catalog");
      if (!current) return;
      const available: Card[] = [];
      const owned: Card[] = [];
      for (const row of result.cards) {
        const card = resolveSeasonCard(row);
        if (!card) throw new Error("Unknown card in season");
        available.push(card);
        // Copies set aside for the Temple or a trade cannot be corrupted.
        const normal = row.normal - (row.reservedNormal ?? 0);
        const total = normal + row.foil - (row.reservedFoil ?? 0);
        for (let copy = 0; copy < total; copy++) {
          // The normal copies carry their series of « rien », for the Altar's hint (db/neon/036)
          owned.push({ ...card, uid: card.uid + copy / (total + 1), foil: copy >= normal, vaalStreak: copy < normal ? row.streak ?? 0 : 0 });
        }
      }
      catalogue.value = available;
      balance.value = result.vaalOrbs ?? 0;
      if (owned.length) {
        cards.value = owned;
        demo.value = false;
        revision.value++;
      }
    } catch {
      if (current) failed.value = true;
    } finally {
      if (current) loading.value = false;
    }
    await permission;
  }, { immediate: true });
});

// A real corruption failed on the way (5xx, timeout, network): the Vaal may have been recorded all
// the same. The reserve is read again so that the header never shows a wrong count; the Altar keeps
// its verdict and its reason on screen.
async function resync() {
  if (!twitchId.value || !live.value) return;
  try {
    const result = await fetchSeason<{ vaalOrbs?: number }>("/api/sets/catalog");
    if (live.value) balance.value = result.vaalOrbs ?? 0;
  } catch { /* the reason on the Altar already says to look before trying again */ }
}

// ---- The ascendancy worn, on the real Altar (Karui shield, Explorer ward, Priest spiral) ----
const altar = ref<InstanceType<typeof LegacyAltar>>();
const ascendancy = shallowRef<AscendancyState>();
const wards = shallowRef<ExplorerState["wards"]>([]);
const echo = shallowRef<AltarPowerEcho | null>(null);
async function loadAscendancy() {
  if (!twitchId.value || !live.value) return;
  try {
    ascendancy.value = await fetchSeason<AscendancyState>("/api/sets/ascendancies");
    wards.value = ascendancy.value.current === "kalguuran_explorer"
      ? (await fetchSeason<ExplorerState>("/api/sets/explorer")).wards : [];
  } catch { ascendancy.value = undefined; }
}
watch([live, twitchId], () => { echo.value = null; void loadAscendancy(); });
// Vaal Priest: after a destruction, the spiral asks once the card has crumbled on the Altar.
const spiralReady = ref(true);
let spiralTimer: ReturnType<typeof setTimeout> | undefined;
function corrupted(result: { outcome: AnyVaalOutcome; noBalls?: import("~/types/noBalls").NoBallsDrop | null; shielded?: string | null; warded?: boolean; reprieveId?: string | null }) {
  noBalls.recordRitual(result.noBalls);
  echo.value = { outcome: result.outcome, shielded: result.shielded, warded: result.warded, reprieveId: result.reprieveId };
  if (result.reprieveId) {
    spiralReady.value = false;
    clearTimeout(spiralTimer);
    spiralTimer = setTimeout(() => { spiralReady.value = true; }, 2800);
  }
  void loadAscendancy();
}
onBeforeUnmount(() => clearTimeout(spiralTimer));
// The new card chosen clears what the last verdict said.
function offering() { if (!saving.value) echo.value = null; }
/** The card the spiral holds, while the player has not answered. */
const spiral = computed(() => live.value && spiralReady.value && ascendancy.value?.current === "vaal_priest" ? ascendancy.value.reprieve : null);
/** The saved card, held for the Vaal: the only one the Altar offers until it has gone under it. */
const held = computed(() => live.value && ascendancy.value?.held ? { uid: ascendancy.value.held.uid, foil: ascendancy.value.held.foil } : null);
const saving = ref(false);
const spiralError = ref("");
const fail = (cause: unknown, fallback: string) => (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? fallback;
// One request id per reprieve until it succeeds: a retried click saves the card once.
const saveRequests = new Map<string, string>();
async function save() {
  const reprieve = ascendancy.value?.reprieve;
  if (!reprieve || saving.value) return;
  saving.value = true;
  spiralError.value = "";
  if (!saveRequests.has(reprieve.id)) saveRequests.set(reprieve.id, crypto.randomUUID());
  let result: { uid: number; foil: boolean; vaalOrbs: number };
  try {
    result = await $fetch<{ uid: number; foil: boolean; vaalOrbs: number }>("/api/sets/ascendancies",
      { method: "POST", body: { action: "save", reprieveId: reprieve.id, requestId: saveRequests.get(reprieve.id) }, timeout: 20_000 });
  } catch (cause) {
    spiralError.value = fail(cause, t("altar.season.spiralSaveFailed"));
    saving.value = false;
    return;
  }
  // Paid and recorded: what follows (the card's return, a reload) can no longer say it failed.
  saveRequests.delete(reprieve.id);
  ascendancy.value = { ...ascendancy.value!, reprieve: null };
  echo.value = { outcome: "saved", redeemed: true };
  try {
    // The card comes back from the spiral onto the Altar; it waits there for the player's orb.
    await altar.value?.priestReturn(result.uid, result.foil, undefined, undefined, result.vaalOrbs);
  } catch (error) {
    console.warn("[Altar] The saved card could not come back on screen:", error);
    retry.value++;
  } finally {
    saving.value = false;
    void loadAscendancy();
  }
}
async function release() {
  const reprieve = ascendancy.value?.reprieve;
  if (!reprieve || saving.value) return;
  saving.value = true;
  spiralError.value = "";
  try {
    await $fetch("/api/sets/ascendancies", { method: "POST", body: { action: "release", reprieveId: reprieve.id, requestId: crypto.randomUUID() }, timeout: 20_000 });
  } catch (cause) {
    spiralError.value = fail(cause, t("altar.season.spiralReleaseFailed"));
    saving.value = false;
    return;
  }
  ascendancy.value = { ...ascendancy.value!, reprieve: null };
  echo.value = { outcome: "released" };
  saving.value = false;
  void loadAscendancy();
}
const cardName = (uid: number) => cardByUid.get(uid)?.name ?? t("altar.season.someCard");
</script>

<template>
  <LegacyAltar ref="altar" :key="revision" season-practice carved-socket
    :season-cards="cards" :season-catalogue="catalogue" :season-demo="demo"
    :season-loading="loading" :season-failed="failed" :season-can-force="canForce"
    :season-live="live" :season-balance="balance" :season-can-play-live="canPlayLive"
    :season-only="held"
    @toggle-live="live = !live" @restart="revision++" @retry="retry++" @resync="resync"
    @corrupted="corrupted" @offering="offering">
    <template #altar-note="{ card, live: playing, verdict, drop, orbs }">
      <NoBallsAltarNote :selected="Boolean(card)" :demo="!playing" :verdict="verdict" :drop="drop" :orbs="orbs" />
      <AscendancyAltarNote v-if="playing" :state="ascendancy ? { ...ascendancy, orbs } : undefined"
        :card="card ? { uid: Math.floor(card.uid), foil: Boolean(card.foil) } : null" :wards="wards"
        :echo="echo" :card-name="cardName" />
    </template>
  </LegacyAltar>
  <PriestSaveDialog v-if="spiral" :name="cardName(spiral.uid)" :foil="spiral.foil" :cost="ascendancy?.saveCost ?? 5"
    :orbs="ascendancy?.orbs ?? 0" :expires-at="spiral.expiresAt" :busy="saving" :error="spiralError" @save="save" @release="release" />
</template>
