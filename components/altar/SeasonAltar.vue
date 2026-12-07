<script setup lang="ts">
import LegacyAltar from "~/components/altar/LegacyAltar.vue";
import NoBallsAltarNote from "~/components/noBalls/NoBallsAltarNote.vue";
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
</script>

<template>
  <LegacyAltar :key="revision" season-practice carved-socket :seal3d="altar3d"
    :season-cards="cards" :season-catalogue="catalogue" :season-demo="demo"
    :season-loading="loading" :season-failed="failed" :season-can-force="canForce"
    :season-live="live" :season-balance="balance" :season-can-play-live="canPlayLive"
    @toggle-live="live = !live" @restart="revision++" @retry="retry++"
    @corrupted="result => noBalls.recordRitual(result.noBalls)">
    <template #altar-note="{ card, live: playing, verdict, drop, orbs }">
      <NoBallsAltarNote :selected="Boolean(card)" :demo="!playing" :verdict="verdict" :drop="drop" :orbs="orbs" />
    </template>
  </LegacyAltar>
</template>
