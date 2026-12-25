<script setup lang="ts">
// The gift of an event, over any page of the site (app.vue): shown to a player signed in whose gift
// waits, and again at each visit until they choose. It never comes over a booster about to be opened
// (pages/ouverture), a Temple being played, nor the administration: it waits for the next page.
import { eventCard, type GiftChoice } from '~/utils/eventCards'

const GiftScreen = defineAsyncComponent(() => import('~/components/event/GiftScreen.vue'))
const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig().public
const { user } = useUserSession()
// The router's own route, as in app.vue
const route = useRouter().currentRoute
const taken = useGiftsTaken()
const BUSY = /^\/(ouverture|o|temple|admin|auth|bientot|maintenance|atelier)([/-]|$)/
// A tab left open hears of a gift launched meanwhile, at most this often, as the player moves on (the
// event's own page, pages/event, always asks)
const ASK_AGAIN = 5 * 60_000

const gift = ref<string | null>(null)
const open = ref(false)
const card = computed(() => (gift.value ? eventCard(gift.value, 'keep') : undefined))
const vaaled = computed(() => (gift.value ? eventCard(gift.value, 'vaal') : undefined))
let asked = 0

async function look() {
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar || !user.value || open.value || BUSY.test(route.value.path)) return
  // A booster waits: its page comes first (pages/collection.vue sends the player there)
  if (route.value.query.ouverture || sessionStorage.getItem('collecteur:opening')) return
  if (!gift.value) {
    if (Date.now() - asked < ASK_AGAIN && !route.value.path.startsWith('/event/')) return
    asked = Date.now()
    try { gift.value = (await $fetch<{ gift: string | null }>('/api/sets/gift')).gift } catch { return }
    if (BUSY.test(route.value.path)) return
  }
  open.value = Boolean(card.value && vaaled.value)
}
onMounted(() => {
  watch([() => user.value?.id, () => route.value.path], ([id], [before]) => {
    if (id !== before) { gift.value = null; asked = 0 }
    void look()
  }, { immediate: true })
})

// The page under the gift rests: neither drawn, nor scrolled, nor reached by the keyboard
function rest(on: boolean) {
  document.documentElement.classList.toggle('has-event-gift', on)
  const page = document.getElementById('__nuxt')
  if (page) page.inert = on
}
watch(open, rest)
onBeforeUnmount(() => rest(false))

async function claim(choice: GiftChoice) {
  try {
    const answer = await $fetch<{ choice: GiftChoice }>('/api/sets/gift', { method: 'POST', body: { gift: gift.value, choice } })
    return answer.choice
  } catch (error) {
    // Closed while it was on screen: nothing to choose any more
    if ((error as { statusCode?: number }).statusCode === 410) { open.value = false; gift.value = null }
    throw error
  }
}
async function close() {
  taken.value++
  await navigateTo('/collection')
  open.value = false
  gift.value = null
}
</script>

<template>
  <Teleport to="body">
    <GiftScreen v-if="open && card && vaaled" :card="card" :vaaled-card="vaaled" :claim="claim" @close="close" />
  </Teleport>
</template>

<style>
.has-event-gift, .has-event-gift body { overflow: hidden; background: #070605; }
.has-event-gift #__nuxt { visibility: hidden; }
</style>
