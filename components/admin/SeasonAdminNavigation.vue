<script setup lang="ts">
import { seasonAdminLink, seasonAdminNavigation, type SeasonAdminTab } from '~/utils/seasonAdminNavigation'

defineProps<{ active: SeasonAdminTab; pending: number }>()
defineEmits<{ select: [] }>()
const { t } = useI18n()
</script>

<template>
  <nav class="admin-nav" :aria-label="t('seasonAdmin.nav.label')">
    <div v-for="group in seasonAdminNavigation" :key="group.labelKey" class="admin-nav__group">
      <p v-if="group.labelKey">{{ t(group.labelKey) }}</p>
      <NuxtLink v-for="entry in group.views" :key="entry.value" :to="seasonAdminLink(entry.value)"
        :aria-current="active === entry.value ? 'page' : undefined" @click="$emit('select')">
        <RunicIcon :name="entry.icon" size="sm" />
        <span>{{ t(entry.labelKey) }}</span>
        <span v-if="entry.value === 'events' && pending" class="admin-state is-pending admin-nav__count"
          :aria-label="t('seasonAdmin.nav.pending', { count: pending })">{{ pending }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>
