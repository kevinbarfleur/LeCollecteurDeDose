<script setup lang="ts">
import type { SeasonAdminAccount } from '~/types/seasonAdmin'

const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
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
const roleLabel = (role: SeasonAdminAccount['role']) => t(`seasonAdmin.roles.role.${role}`)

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
    else failure.value = t('seasonAdmin.roles.lookup.notFound')
  } catch {
    failure.value = t('seasonAdmin.roles.lookup.failed')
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
    feedback.value = !active ? t('seasonAdmin.roles.feedback.revoked') : account.role === 'player' ? t('seasonAdmin.roles.feedback.granted') : t('seasonAdmin.roles.feedback.noteSaved')
    await refresh()
    emit('change')
  } catch (error) {
    failure.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('seasonAdmin.roles.feedback.failed')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="season-roles">
    <RunicBox padding="sm" :wear="false" class="admin-panel">
      <h2>{{ t('seasonAdmin.roles.grant.title') }}</h2>
      <p class="admin-muted">{{ t('seasonAdmin.roles.grant.help') }}</p>
      <form class="admin-inline" @submit.prevent="lookup">
        <div class="admin-field admin-grow">
          <label for="admin-twitch-id">{{ t('seasonAdmin.roles.grant.idLabel') }}</label>
          <RunicInput v-model="twitchId" size="sm" :clearable="false" :placeholder="t('seasonAdmin.roles.grant.idPlaceholder')"
            :input-attrs="{ id: 'admin-twitch-id', inputmode: 'numeric', pattern: '[0-9]{1,25}', maxlength: 25, required: true, disabled: saving || searching }" />
        </div>
        <RunicButton size="sm" type="submit" rune-left="" rune-right="" :disabled="!idValid || saving || searching">{{ searching ? t('seasonAdmin.roles.grant.searching') : t('seasonAdmin.roles.grant.check') }}</RunicButton>
      </form>
      <p v-if="failure && !draft" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
      <p v-if="feedback" class="admin-feedback" role="status">{{ feedback }}</p>
    </RunicBox>

    <RunicBox padding="sm" :wear="false" class="admin-panel">
      <h2>{{ t('seasonAdmin.roles.list.title') }}</h2>
      <div v-if="error" class="admin-inline"><p>{{ t('seasonAdmin.roles.list.unavailable') }}</p><RunicButton size="xs" variant="secondary" rune-left="" rune-right="" @click="refresh()">{{ t('seasonAdmin.roles.list.retry') }}</RunicButton></div>
      <p v-else-if="status === 'pending' && !data" role="status">{{ t('seasonAdmin.roles.list.loading') }}</p>
      <ul v-else class="admin-log admin-log--accounts">
        <li v-for="account in data?.accounts" :key="account.twitchId">
          <span class="admin-emblem"><RunicIcon name="shield" size="sm" /></span>
          <div class="admin-account-detail">
            <strong>{{ account.login ? '@' + account.login : t('seasonAdmin.roles.twitchAccount') }}</strong>
            <small>{{ account.twitchId }}<span v-if="account.note"> · {{ account.note }}</span></small>
          </div>
          <span class="admin-state">{{ account.twitchId === data?.actor ? t('seasonAdmin.roles.list.self', { role: roleLabel(account.role) }) : roleLabel(account.role) }}</span>
          <RunicButton v-if="canEdit(account)" size="xs" variant="secondary" rune-left="" rune-right="" :disabled="saving || searching"
            :aria-label="t('seasonAdmin.roles.list.editLabel', { account: account.login ?? account.twitchId })" @click="select(account)">{{ t('seasonAdmin.roles.list.edit') }}</RunicButton>
        </li>
      </ul>
    </RunicBox>

    <dialog ref="dialog" class="admin-dialog" aria-labelledby="admin-role-title" @cancel.prevent="close">
      <template v-if="draft">
        <header class="admin-dialog__heading">
          <div>
            <p class="admin-eyebrow">{{ t('seasonAdmin.roles.dialog.eyebrow') }}</p>
            <h2 id="admin-role-title">{{ draft.login ? '@' + draft.login : t('seasonAdmin.roles.twitchAccount') }}</h2>
          </div>
          <RunicButton size="xs" variant="secondary" icon="close" icon-only :aria-label="t('common.close')" :disabled="saving" @click="close" />
        </header>
        <div class="admin-dialog__body">
          <p>{{ roleLabel(draft.role) }} · <code>{{ draft.twitchId }}</code></p>
          <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
          <template v-if="confirmation">
            <h3>{{ confirmation === 'grant' ? t('seasonAdmin.roles.dialog.grantAdmin') : t('seasonAdmin.roles.dialog.revokeAdmin') }}</h3>
            <p>{{ confirmation === 'grant'
              ? t('seasonAdmin.roles.dialog.grantWarning')
              : t('seasonAdmin.roles.dialog.revokeWarning') }}</p>
          </template>
          <form v-else-if="canEdit(draft)" id="admin-role-form" class="admin-field" @submit.prevent="prepareRole(true)">
            <label for="admin-role-note">{{ t('seasonAdmin.roles.dialog.noteLabel') }}</label>
            <RunicInput v-model="note" size="sm" :clearable="false" :placeholder="t('seasonAdmin.roles.dialog.notePlaceholder')"
              :input-attrs="{ id: 'admin-role-note', maxlength: 120, disabled: saving }" />
          </form>
          <p v-else class="admin-muted">{{ t('seasonAdmin.roles.dialog.protected') }}</p>
        </div>
        <footer class="admin-dialog__footer">
          <template v-if="confirmation">
            <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="confirmation = null">{{ t('common.cancel') }}</RunicButton>
            <RunicButton size="sm" :variant="confirmation === 'revoke' ? 'danger' : 'primary'" rune-left="" rune-right="" :disabled="saving"
              @click="changeRole(confirmation === 'grant')">{{ confirmation === 'grant' ? t('seasonAdmin.roles.dialog.grantConfirm') : t('seasonAdmin.roles.dialog.revoke') }}</RunicButton>
          </template>
          <template v-else-if="canEdit(draft)">
            <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="close">{{ t('common.cancel') }}</RunicButton>
            <RunicButton v-if="draft.role === 'admin'" size="sm" variant="danger" rune-left="" rune-right="" :disabled="saving"
              @click="prepareRole(false)">{{ t('seasonAdmin.roles.dialog.revoke') }}</RunicButton>
            <RunicButton size="sm" type="submit" form="admin-role-form" rune-left="" rune-right=""
              :disabled="saving || (draft.role === 'admin' && note.trim() === draft.note)">{{ draft.role === 'player' ? t('seasonAdmin.roles.dialog.grantAdmin') : t('seasonAdmin.roles.dialog.saveNote') }}</RunicButton>
          </template>
          <RunicButton v-else size="sm" variant="secondary" rune-left="" rune-right="" @click="close">{{ t('common.close') }}</RunicButton>
        </footer>
      </template>
    </dialog>
  </div>
</template>
