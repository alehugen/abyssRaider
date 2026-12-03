<script setup lang="ts">
import { PhArrowRight, PhCheck, PhPlus } from '@phosphor-icons/vue'
import { t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { cn } from '@/shared/lib/utils'
import type { GearLine, LineComparison } from '../../domain/gearLines'

/** Linhas ideais de uma peça: as que você tem, as que faltam e as suas que estão fora da build. */
defineProps<{
  lines: LineComparison
  /** De quantos tops saiu a conta (0 = comparando com um jogador: sem "n de m"). */
  total: number
}>()

const show = (value: number, line: Pick<GearLine, 'unit'>) => `${numberFormat().format(value)}${line.unit}`
</script>

<template>
  <div>
    <ul class="grid gap-x-6 sm:grid-cols-2">
      <li v-for="{ ideal, mine } in lines.rows" :key="ideal.key" class="flex min-h-8 items-center gap-2 text-sm">
        <span
          :class="
            cn(
              'grid size-5 flex-none place-items-center rounded-full',
              mine != null ? 'bg-success/20 text-success-ink' : 'border border-dashed border-highlight text-highlight-ink',
            )
          "
          aria-hidden="true"
        >
          <PhCheck v-if="mine != null" :size="12" weight="bold" />
          <PhPlus v-else :size="12" weight="bold" />
        </span>
        <img v-if="ideal.icon" :src="ideal.icon" alt="" loading="lazy" class="size-5 flex-none rounded bg-icon-well" />
        <span :class="cn('min-w-0 flex-1 leading-tight', mine == null && 'font-medium')">{{ ideal.name }}</span>
        <span v-if="total" class="flex-none text-xs text-muted-foreground tabular-nums">
          {{ t('character.strength.lines.share', { n: ideal.count, total }) }}
        </span>
        <span class="sr-only">
          {{
            mine == null
              ? t('character.strength.lines.lack', { ideal: show(ideal.value, ideal) })
              : t('character.strength.lines.have', { mine: show(mine, ideal), ideal: show(ideal.value, ideal) })
          }}
        </span>
        <span class="flex min-w-14 flex-none items-center justify-end gap-1 font-semibold tabular-nums" aria-hidden="true">
          <template v-if="mine != null">
            {{ show(mine, ideal) }}
            <span v-if="mine < ideal.value" class="flex items-center gap-1 text-highlight-ink">
              <PhArrowRight :size="12" weight="bold" /> {{ show(ideal.value, ideal) }}
            </span>
          </template>
          <span v-else class="text-highlight-ink">{{ show(ideal.value, ideal) }}</span>
        </span>
      </li>
    </ul>
    <p v-if="lines.extra.length" class="mt-1 text-xs text-muted-foreground">
      {{ t('character.strength.lines.extra') }}:
      {{ lines.extra.map((l) => `${l.name} ${show(l.value, l)}`).join(', ') }}
    </p>
  </div>
</template>
