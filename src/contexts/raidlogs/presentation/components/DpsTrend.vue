<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/shared/i18n'
import { formatDps } from '../format'

/**
 * Evolução do DPS: uma série, sem eixo, linha de 2px na cor primária e o último ponto marcado.
 * Passar o mouse num ponto mostra o valor; o rótulo acessível lista todos.
 */
const props = defineProps<{ values: number[] }>()

const W = 160
const H = 40
const PAD = 5

const points = computed(() => {
  const min = Math.min(...props.values)
  const max = Math.max(...props.values)
  const span = max - min || 1
  const step = (W - PAD * 2) / Math.max(1, props.values.length - 1)
  return props.values.map((v, i) => ({
    x: PAD + i * step,
    y: max === min ? H / 2 : PAD + (1 - (v - min) / span) * (H - PAD * 2),
    v,
  }))
})
const path = computed(() => points.value.map((p) => `${p.x},${p.y}`).join(' '))
const last = computed(() => points.value[points.value.length - 1])
const label = computed(() => `${t('raidlogs.mine.trend')}: ${props.values.map(formatDps).join(', ')}`)
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" :width="W" :height="H" role="img" :aria-label="label" class="max-w-full text-primary">
    <polyline :points="path" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
    <circle :cx="last.x" :cy="last.y" r="4" fill="currentColor" class="stroke-card" stroke-width="2" />
    <!-- Alvos de hover maiores que o ponto. -->
    <circle v-for="(p, i) in points" :key="i" :cx="p.x" :cy="p.y" r="8" fill="transparent" class="cursor-default">
      <title>{{ formatDps(p.v) }}</title>
    </circle>
  </svg>
</template>
