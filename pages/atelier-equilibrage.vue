<script setup lang="ts">
import SeasonBalance from '~/components/admin/SeasonBalance.vue'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Équilibrage · Atelier' })
</script>

<template>
  <div class="season-admin balance-workshop">
    <header>
      <h1>Équilibrage</h1>
      <p>Atelier de développement : le vrai SQL des réglages tourne dans une base Postgres en mémoire, réinitialisée au redémarrage du serveur.</p>
    </header>
    <SeasonBalance endpoint="/api/sets/atelier-balance" />
  </div>
</template>

<style>
.season-admin.balance-workshop {
  display: grid;
  grid-template: none / minmax(0, 1100px);
  justify-content: center;
  align-content: start;
  gap: 16px;
  padding: 40px 24px;
}
.balance-workshop h1 { font: 700 2rem/1.2 var(--admin-display); }
.balance-workshop header p { color: var(--admin-muted); }
</style>
<style src="~/assets/css/season-admin.css"></style>
