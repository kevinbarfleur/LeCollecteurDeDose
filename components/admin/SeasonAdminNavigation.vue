<script setup lang="ts">
import { seasonAdminLink, seasonAdminNavigation, type SeasonAdminTab } from '~/utils/seasonAdminNavigation'

defineProps<{ active: SeasonAdminTab; pending: number }>()
defineEmits<{ select: [] }>()
</script>

<template>
  <nav class="admin-nav" aria-label="Administration de saison">
    <div v-for="group in seasonAdminNavigation" :key="group.label" class="admin-nav__group">
      <p v-if="group.label">{{ group.label }}</p>
      <NuxtLink v-for="entry in group.views" :key="entry.value" :to="seasonAdminLink(entry.value)"
        :aria-current="active === entry.value ? 'page' : undefined" @click="$emit('select')">
        <RunicIcon :name="entry.icon" size="sm" />
        <span>{{ entry.label }}</span>
        <span v-if="entry.value === 'events' && pending" class="admin-state is-pending admin-nav__count"
          :aria-label="pending + ' en attente'">{{ pending }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>
