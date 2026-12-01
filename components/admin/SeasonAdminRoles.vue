<script setup lang="ts">
import type { SeasonAdminAccount } from '~/types/seasonAdmin'

const emit = defineEmits<{ change: [] }>()
const { data, status, error, refresh } = useFetch<{ actor: string; accounts: SeasonAdminAccount[] }>('/api/sets/admin/roles', {
  lazy: true, server: false, deep: false,
})
const twitchId = ref('')
const draft = ref<SeasonAdminAccount>()
const dialog = ref<HTMLDialogElement>()
const confirmation = ref<'grant' | 'revoke' | null>(null)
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
  if (dialog.value && !dialog.value.open) dialog.value.showModal()
}

function close() {
  if (saving.value) return
  dialog.value?.close()
  draft.value = undefined
  confirmation.value = null
  failure.value = ''
}

function prepareRole(active: boolean) {
  if (!draft.value || !canEdit(draft.value) || saving.value) return
  if (draft.value.role === 'player' || !active) confirmation.value = active ? 'grant' : 'revoke'
  else void changeRole(true)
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
  saving.value = true
  failure.value = feedback.value = ''
  try {
    const change = !active ? 'revoke' : account.role === 'player' ? 'grant' : 'edit'
    const values = { twitchId: account.twitchId, change, note: active ? note.value.trim() : '' }
    const fingerprint = JSON.stringify(values)
    if (retry.value?.fingerprint !== fingerprint) retry.value = { fingerprint, id: crypto.randomUUID() }
    await $fetch('/api/sets/admin/roles', { method: 'POST', body: { ...values, requestId: retry.value.id } })
    retry.value = undefined
    dialog.value?.close()
    confirmation.value = null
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
    <RunicBox padding="sm" :wear="false" class="admin-panel">
      <h2>Accorder un accès</h2>
      <p class="admin-muted">La personne se connecte avec Twitch, puis te transmet l’identifiant affiché sur la page d’attente.</p>
      <form class="admin-inline" @submit.prevent="lookup">
        <div class="admin-field admin-grow">
          <label for="admin-twitch-id">Identifiant Twitch</label>
          <RunicInput v-model="twitchId" size="sm" :clearable="false" placeholder="Identifiant numérique"
            :input-attrs="{ id: 'admin-twitch-id', inputmode: 'numeric', pattern: '[0-9]{1,25}', maxlength: 25, required: true, disabled: saving || searching }" />
        </div>
        <RunicButton size="sm" type="submit" rune-left="" rune-right="" :disabled="!idValid || saving || searching">{{ searching ? 'Recherche…' : 'Vérifier le compte' }}</RunicButton>
      </form>
      <p v-if="failure && !draft" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
      <p v-if="feedback" class="admin-feedback" role="status">{{ feedback }}</p>
    </RunicBox>

    <RunicBox padding="sm" :wear="false" class="admin-panel">
      <h2>Comptes administrateurs</h2>
      <div v-if="error" class="admin-inline"><p>La liste est indisponible.</p><RunicButton size="xs" variant="secondary" rune-left="" rune-right="" @click="refresh()">Réessayer</RunicButton></div>
      <p v-else-if="status === 'pending' && !data" role="status">Chargement des comptes…</p>
      <ul v-else class="admin-log admin-log--accounts">
        <li v-for="account in data?.accounts" :key="account.twitchId">
          <span class="admin-emblem"><RunicIcon name="shield" size="sm" /></span>
          <div class="admin-account-detail">
            <strong>{{ account.login ? '@' + account.login : 'Compte Twitch' }}</strong>
            <small>{{ account.twitchId }}<span v-if="account.note"> · {{ account.note }}</span></small>
          </div>
          <span class="admin-state">{{ roleLabel[account.role] }}{{ account.twitchId === data?.actor ? ' · toi' : '' }}</span>
          <RunicButton v-if="canEdit(account)" size="xs" variant="secondary" rune-left="" rune-right="" :disabled="saving || searching"
            :aria-label="'Modifier le rôle de ' + (account.login ?? account.twitchId)" @click="select(account)">Modifier</RunicButton>
        </li>
      </ul>
    </RunicBox>

    <dialog ref="dialog" class="admin-dialog" aria-labelledby="admin-role-title" @cancel.prevent="close">
      <template v-if="draft">
        <header class="admin-dialog__heading">
          <div>
            <p class="admin-eyebrow">Accès administrateur</p>
            <h2 id="admin-role-title">{{ draft.login ? '@' + draft.login : 'Compte Twitch' }}</h2>
          </div>
          <RunicButton size="xs" variant="secondary" icon="close" icon-only aria-label="Fermer" :disabled="saving" @click="close" />
        </header>
        <div class="admin-dialog__body">
          <p>{{ roleLabel[draft.role] }} · <code>{{ draft.twitchId }}</code></p>
          <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
          <template v-if="confirmation">
            <h3>{{ confirmation === 'grant' ? 'Donner les droits admin' : 'Retirer les droits admin' }}</h3>
            <p>{{ confirmation === 'grant'
              ? 'Ce compte pourra gérer le jeu, les joueurs et les autres admins.'
              : 'Ce compte perdra l’accès à l’administration dès la prochaine requête.' }}</p>
          </template>
          <form v-else-if="canEdit(draft)" id="admin-role-form" class="admin-field" @submit.prevent="prepareRole(true)">
            <label for="admin-role-note">Note interne facultative</label>
            <RunicInput v-model="note" size="sm" :clearable="false" placeholder="Par exemple, modération du live"
              :input-attrs="{ id: 'admin-role-note', maxlength: 120, disabled: saving }" />
          </form>
          <p v-else class="admin-muted">Ce rôle est protégé depuis ton compte.</p>
        </div>
        <footer class="admin-dialog__footer">
          <template v-if="confirmation">
            <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="confirmation = null">Annuler</RunicButton>
            <RunicButton size="sm" :variant="confirmation === 'revoke' ? 'danger' : 'primary'" rune-left="" rune-right="" :disabled="saving"
              @click="changeRole(confirmation === 'grant')">{{ confirmation === 'grant' ? 'Donner les droits' : 'Retirer les droits' }}</RunicButton>
          </template>
          <template v-else-if="canEdit(draft)">
            <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="close">Annuler</RunicButton>
            <RunicButton v-if="draft.role === 'admin'" size="sm" variant="danger" rune-left="" rune-right="" :disabled="saving"
              @click="prepareRole(false)">Retirer les droits</RunicButton>
            <RunicButton size="sm" type="submit" form="admin-role-form" rune-left="" rune-right=""
              :disabled="saving || (draft.role === 'admin' && note.trim() === draft.note)">{{ draft.role === 'player' ? 'Donner les droits admin' : 'Enregistrer la note' }}</RunicButton>
          </template>
          <RunicButton v-else size="sm" variant="secondary" rune-left="" rune-right="" @click="close">Fermer</RunicButton>
        </footer>
      </template>
    </dialog>
  </div>
</template>
