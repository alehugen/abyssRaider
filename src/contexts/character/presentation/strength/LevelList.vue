<script setup lang="ts">
import { PhCheck } from '@phosphor-icons/vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import type { LevelRow } from '../../domain/compareBuilds'

/** Skills com o seu nível e, na comparação, quanto falta para o do outro jogador. */
defineProps<{ rows: readonly LevelRow[]; rival?: string }>()
</script>

<template>
  <ul class="grid gap-x-8 sm:grid-cols-2">
    <li v-for="r in rows" :key="r.name" class="flex items-center gap-3 border-b border-border/60 py-2">
      <img
        v-if="r.icon"
        :src="r.icon"
        alt=""
        loading="lazy"
        :class="cn('size-10 flex-none rounded-md bg-icon-well', !r.mine && 'opacity-50 grayscale')"
      />
      <span class="min-w-0 flex-1 text-sm leading-snug font-medium" :aria-hidden="r.theirs != null">{{ r.name }}</span>
      <span v-if="r.theirs != null" class="sr-only">
        {{ t('character.strength.skills.row', { name: r.name, mine: r.mine, player: rival ?? '', theirs: r.theirs }) }}
      </span>
      <span class="flex flex-none items-center gap-2 font-display font-semibold tabular-nums" :aria-hidden="r.theirs != null">
        <span class="text-xl">{{ r.mine }}</span>
        <span v-if="r.theirs != null" class="grid h-7 min-w-10 place-items-center">
          <span v-if="r.theirs > r.mine" class="w-full rounded-md bg-highlight/15 px-1.5 text-center text-sm leading-7 text-highlight-ink">
            +{{ r.theirs - r.mine }}
          </span>
          <PhCheck v-else weight="bold" class="text-success-ink" />
        </span>
      </span>
    </li>
  </ul>
</template>
