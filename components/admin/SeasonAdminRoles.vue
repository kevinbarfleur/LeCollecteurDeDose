<script setup lang="ts">
import type { SeasonAdminAccount } from '~/types/seasonAdmin'

const emit = defineEmits<{ change: [] }>()
const { data, status, error, refresh } = await useFetch<{ actor: string; accounts: SeasonAdminAccount[] }>('/api/sets/admin/roles')
const twitchId = ref('')
const draft = ref<SeasonAdminAccount>()
const selectedHeading = ref<HTMLElement>()
const note = ref('')
const searching = ref(false)
const saving = ref(false)
const feedback = ref('')
const failure = ref('')
const retry = shallowRef<{ id: string; fingerprint: string }>()
const idValid = computed(() => /^[0-9]{1,25}$/.test(twitchId.value.trim()))
const roleLabel = { owner: 'Propriétaire', configured: 'Admin configuré', admin: 'Admin', player: 'Joueur' }

function canEdit(account: SeasonAdminAccount) {
  return account.role !== 'owner' && account.role !== 'configured' && account.twitchId !== data.value?.actor
}

async function select(account: SeasonAdminAccount) {
  draft.value = account
  note.value = account.note
  feedback.value = failure.value = ''
  await nextTick()
  selectedHeading.value?.focus()
}

async function lookup() {
  if (!idValid.value || saving.value || searching.value) return
  searching.value = true
  draft.value = undefined
  feedback.value = failure.value = ''
  try {
    const { accounts } = await $fetch<{ accounts: SeasonAdminAccount[] }>('/api/sets/admin/roles', { query: { twitchId: twitchId.value.trim() } })
    if (accounts[0]) select(accounts[0])
    else failure.value = 'Compte introuvable. Demande à cette personne de se connecter avec Twitch sur le site.'
  } catch {
    failure.value = 'Impossible de vérifier le compte Twitch pour le moment.'
  } finally {
    searching.value = false
  }
}

async function changeRole(active: boolean) {
  const account = draft.value
  if (!account || !canEdit(account) || saving.value) return
  const label = account.login ? '@' + account.login : 'Twitch ' + account.twitchId
  if (account.role === 'player' && !await confirm({
    title: 'Donner les droits admin',
    message: label + ' pourra gérer le jeu, les joueurs et les autres admins.',
    confirmText: 'Donner les droits', cancelText: 'Annuler',
  })) return
  if (!active && !await confirm({
    title: 'Retirer les droits admin',
    message: label + ' perdra l’accès à l’administration dès la prochaine requête.',
    confirmText: 'Retirer les droits', cancelText: 'Annuler',
  })) return
  saving.value = true
  failure.value = feedback.value = ''
  try {
    const change = !active ? 'revoke' : account.role === 'player' ? 'grant' : 'edit'
    const values = { twitchId: account.twitchId, change, note: active ? note.value.trim() : '' }
    const fingerprint = JSON.stringify(values)
    if (retry.value?.fingerprint !== fingerprint) retry.value = { fingerprint, id: crypto.randomUUID() }
    await $fetch('/api/sets/admin/roles', { method: 'POST', body: { ...values, requestId: retry.value.id } })
    retry.value = undefined
    draft.value = undefined
    twitchId.value = ''
    feedback.value = !active ? 'Droits admin retirés.' : account.role === 'player' ? 'Droits admin accordés.' : 'Note enregistrée.'
    await refresh()
    emit('change')
  } catch (error) {
    failure.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Modification indisponible. Tu peux réessayer.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="season-roles">
    <section class="role-panel">
      <h3>Accorder un accès</h3>
      <p>La personne se connecte avec Twitch, puis te transmet l’identifiant affiché sur la page d’attente.</p>
      <form class="role-form" @submit.prevent="lookup">
        <label>Identifiant Twitch
          <input v-model="twitchId" inputmode="numeric" pattern="[0-9]{1,25}" maxlength="25"
            placeholder="Identifiant numérique" required :disabled="saving || searching">
        </label>
        <button type="submit" :disabled="!idValid || saving || searching">{{ searching ? 'Recherche…' : 'Vérifier le compte' }}</button>
      </form>
      <p v-if="failure" class="role-feedback" role="alert">{{ failure }}</p>
      <p v-if="feedback" class="role-feedback" role="status">{{ feedback }}</p>
    </section>

    <section v-if="draft" class="role-panel" aria-label="Compte sélectionné">
      <h3 ref="selectedHeading" tabindex="-1">{{ draft.login ? '@' + draft.login : 'Compte Twitch' }}</h3>
      <p>{{ roleLabel[draft.role] }} · <code>{{ draft.twitchId }}</code></p>
      <form v-if="canEdit(draft)" @submit.prevent="changeRole(true)">
        <label>Note interne facultative
          <input v-model="note" maxlength="120" :disabled="saving" placeholder="Par exemple, modération du live">
        </label>
        <div class="role-actions">
          <button type="submit" class="role-primary" :disabled="saving || (draft.role === 'admin' && note.trim() === draft.note)">
            {{ draft.role === 'player' ? 'Donner les droits admin' : 'Enregistrer la note' }}
          </button>
          <button v-if="draft.role === 'admin'" type="button" class="role-remove" :disabled="saving" @click="changeRole(false)">Retirer les droits</button>
          <button type="button" :disabled="saving" @click="draft = undefined">Fermer</button>
        </div>
      </form>
      <div v-else>
        <p>Ce rôle est protégé depuis ton compte.</p>
        <button type="button" @click="draft = undefined">Fermer</button>
      </div>
    </section>

    <section class="role-panel">
      <h3>Comptes administrateurs</h3>
      <p v-if="error">La liste est indisponible. <button type="button" @click="refresh()">Réessayer</button></p>
      <p v-else-if="status === 'pending' && !data">Chargement des comptes…</p>
      <ul v-else class="role-list">
        <li v-for="account in data?.accounts" :key="account.twitchId">
          <div>
            <strong>{{ account.login ? '@' + account.login : 'Compte Twitch' }}</strong>
            <p><code>{{ account.twitchId }}</code><span v-if="account.note"> · {{ account.note }}</span></p>
          </div>
          <span class="role-badge">{{ roleLabel[account.role] }}{{ account.twitchId === data?.actor ? ' · toi' : '' }}</span>
          <button v-if="canEdit(account)" type="button" :disabled="saving || searching"
            :aria-label="'Modifier le rôle de ' + (account.login ?? account.twitchId)" @click="select(account)">Modifier</button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.season-roles {
  --role-border: rgba(144, 111, 73, .36);
  display: grid;
  gap: .75rem;
  color: #e6d9c6;
}
.role-panel {
  min-width: 0;
  padding: clamp(.85rem, 2vw, 1.2rem);
  border: 1px solid var(--role-border);
  border-radius: .45rem;
  background: linear-gradient(150deg, #1d1712, #121211 65%);
}
.role-panel h3 { margin: 0 0 .4rem; color: #efe3cc; font-size: 1.05rem; }
.role-panel p { margin: .25rem 0 .6rem; color: #c3b39f; font-size: .9rem; }
.role-form, .role-actions { display: flex; flex-wrap: wrap; align-items: flex-end; gap: .55rem; }
.role-actions { margin-top: .65rem; }
.role-panel label { display: grid; gap: .3rem; max-width: 30rem; font-size: .85rem; }
.role-form label { flex: 1 1 13rem; }
.role-panel input, .role-panel button { box-sizing: border-box; min-height: 2.45rem; border: 1px solid var(--role-border); border-radius: .3rem; }
.role-panel input { width: 100%; padding: .5rem .65rem; background: #100e0d; color: inherit; }
.role-panel button { padding: .4rem .7rem; background: #241a12; color: #efd9b7; font-weight: 600; cursor: pointer; }
.role-panel button:hover:not(:disabled) { border-color: #bf9562; }
.role-panel button:disabled { opacity: .48; cursor: default; }
.role-panel .role-primary { background: linear-gradient(#684522, #3e2715); }
.role-panel .role-remove { color: #f3b1a3; }
.role-panel .role-feedback { margin: .65rem 0 0; color: #efc7a2; }
.role-list { margin: .55rem 0 0; padding: 0; list-style: none; }
.role-list li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: .55rem;
  padding: .65rem 0;
  border-top: 1px solid var(--role-border);
  overflow-wrap: anywhere;
}
.role-list p { margin: .16rem 0 0; }
.role-badge { width: fit-content; padding: .2rem .42rem; border: 1px solid var(--role-border); border-radius: .25rem; color: #d3b489; font-size: .73rem; }
@media (max-width: 540px) {
  .role-list li { grid-template-columns: minmax(0, 1fr) auto; }
  .role-list li > div { grid-column: 1 / -1; }
  .role-form button { margin-right: auto; }
}
</style>
