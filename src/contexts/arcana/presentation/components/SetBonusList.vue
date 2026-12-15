<script setup lang="ts">
import { t } from '@/shared/i18n'
import type { ActiveSet } from '../../domain/ArcanaCatalog'

/** Conjuntos formados pelas cartas, com os bônus que já valem em destaque. Na tela e no PDF. */
defineProps<{ sets: readonly ActiveSet[] }>()
</script>

<template>
  <dl class="text-sm">
    <div v-for="s in sets" :key="s.setId" class="max-w-md">
      <dt class="font-medium">{{ t('arcana.planner.setPieces', { name: s.name, n: s.pieces }, s.pieces) }}</dt>
      <dd v-for="b in s.bonuses" :key="b.pieces" :class="['mt-0.5', b.active ? 'text-success-ink' : 'text-muted-foreground']">
        {{ t('arcana.planner.bonus', { n: b.pieces, effect: b.effects.join(', ') }) }}
      </dd>
    </div>
  </dl>
</template>
