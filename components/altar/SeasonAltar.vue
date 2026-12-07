<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import NoBallsAltarNote from "~/components/noBalls/NoBallsAltarNote.vue";
import AscendancyAltarNote, { type AltarPowerEcho } from "~/components/ascendancy/AscendancyAltarNote.vue";
import type { AscendancyState, ExplorerState } from "~/types/ascendancy";
import type { AnyVaalOutcome, VaalOutcomeNewCard } from "~/types/vaalOutcome";
import { cardByUid, resolveSeasonCard, seasonCards } from "~/utils/staticCardCatalog";
import type { Card, CardTier } from "~/types/card";

const { setsTwitchLogin, setsLiveAltar, altar3d: altar3dEnabled } = useRuntimeConfig().public;
// The 3D Altar, as in the Temple: always in development, in production when NUXT_PUBLIC_ALTAR_3D is set.
const altar3d = import.meta.dev || Boolean(altar3dEnabled);
const { user } = useUserSession();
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
      const result = await fetchSeason<{ vaalOrbs?: number; cards: Array<{ uid: number; tier: CardTier; normal: number; foil: number; reservedNormal?: number; reservedFoil?: number; descriptor: Card | null }> }>("/api/sets/catalog");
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
          owned.push({ ...card, uid: card.uid + copy / (total + 1), foil: copy >= normal });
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

// ---- The ascendancy worn, on the real Altar (Karui shield, Explorer ward, Priest reprieve) ----
const altar = ref<InstanceType<typeof LegacyAltar>>();
const ascendancy = shallowRef<AscendancyState>();
const wards = shallowRef<ExplorerState["wards"]>([]);
const echo = shallowRef<AltarPowerEcho | null>(null);
const redeeming = ref(false);
const redeemError = ref("");
async function loadAscendancy() {
  if (!twitchId.value || !live.value) return;
  try {
    ascendancy.value = await fetchSeason<AscendancyState>("/api/sets/ascendancies");
    wards.value = ascendancy.value.current === "kalguuran_explorer"
      ? (await fetchSeason<ExplorerState>("/api/sets/explorer")).wards : [];
  } catch { ascendancy.value = undefined; }
}
watch([live, twitchId], () => { echo.value = null; void loadAscendancy(); });
function corrupted(result: { outcome: AnyVaalOutcome; noBalls?: import("~/types/noBalls").NoBallsDrop | null; shielded?: string | null; warded?: boolean; reprieveId?: string | null }) {
  noBalls.recordRitual(result.noBalls);
  echo.value = { outcome: result.outcome, shielded: result.shielded, warded: result.warded, reprieveId: result.reprieveId };
  void loadAscendancy();
}
// The new card chosen clears what the last verdict said.
function offering() { if (!redeeming.value) echo.value = null; }
// One request id per reprieve until it succeeds: a retried click buys the card back once.
const redeemRequests = new Map<string, string>();
async function redeem() {
  const held = ascendancy.value?.reprieve;
  if (!held || redeeming.value) return;
  redeeming.value = true;
  redeemError.value = "";
  if (!redeemRequests.has(held.id)) redeemRequests.set(held.id, crypto.randomUUID());
  try {
    const result = await $fetch<{ outcome: AnyVaalOutcome; reprieveId: string | null; vaalOrbs: number; noBalls: import("~/types/noBalls").NoBallsDrop | null; newCard?: VaalOutcomeNewCard }>(
      "/api/sets/ascendancies", { method: "POST", body: { action: "redeem", reprieveId: held.id, requestId: redeemRequests.get(held.id) } });
    redeemRequests.delete(held.id);
    ascendancy.value = { ...ascendancy.value!, reprieve: null };
    echo.value = null;
    // The card comes back from the spiral onto the Altar, and the new Vaal plays on it.
    await altar.value?.priestReturn(held.uid, held.foil, result.outcome, result.newCard, result.vaalOrbs);
    noBalls.recordRitual(result.noBalls);
    echo.value = { outcome: result.outcome, reprieveId: result.reprieveId, redeemed: true };
    await loadAscendancy();
  } catch (cause) {
    redeemError.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? "Le rachat n’a pas abouti. Réessaie : il ne sera payé qu’une fois.";
  } finally { redeeming.value = false; }
}
const cardName = (uid: number) => cardByUid.get(uid)?.name ?? "Une carte";
</script>

<template>
  <LegacyAltar ref="altar" :key="revision" season-practice carved-socket :seal3d="altar3d"
    :season-cards="cards" :season-catalogue="catalogue" :season-demo="demo"
    :season-loading="loading" :season-failed="failed" :season-can-force="canForce"
    :season-live="live" :season-balance="balance" :season-can-play-live="canPlayLive"
    @toggle-live="live = !live" @restart="revision++" @retry="retry++"
    @corrupted="corrupted" @offering="offering">
    <template #altar-note="{ card, live: playing, verdict, drop, orbs }">
      <NoBallsAltarNote :selected="Boolean(card)" :demo="!playing" :verdict="verdict" :drop="drop" :orbs="orbs" />
      <AscendancyAltarNote v-if="playing" :state="ascendancy ? { ...ascendancy, orbs } : undefined"
        :card="card ? { uid: Math.floor(card.uid), foil: Boolean(card.foil) } : null" :wards="wards"
        :echo="verdict ? echo : null" :card-name="cardName" :busy="redeeming" :error="redeemError" @redeem="redeem" />
    </template>
  </LegacyAltar>
</template>
