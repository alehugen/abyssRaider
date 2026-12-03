<script setup lang="ts">
import { PhArrowRight, PhCheck } from '@phosphor-icons/vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import type { LevelRow } from '../../domain/compareBuilds'

/** Skills com o seu nível e, na comparação, o nível a alcançar. */
defineProps<{
  rows: readonly LevelRow[]
  guideName?: string
  /** Linha extra por skill ("9 de 10 usam na barra"). */
  notes?: ReadonlyMap<string, string>
}>()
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
      <span class="min-w-0 flex-1 text-sm leading-snug font-medium">
        <span :aria-hidden="r.theirs != null">{{ r.name }}</span>
        <span v-if="notes?.has(r.name)" class="block text-xs font-normal text-muted-foreground">{{ notes.get(r.name) }}</span>
      </span>
      <span v-if="r.theirs != null" class="sr-only">
        {{ t('character.strength.skills.row', { name: r.name, mine: r.mine, player: guideName ?? '', theirs: r.theirs }) }}
      </span>
      <span class="flex flex-none items-center gap-2 font-display font-semibold tabular-nums" :aria-hidden="r.theirs != null">
        <span class="text-xl">{{ r.mine }}</span>
        <span v-if="r.theirs != null" class="grid h-7 min-w-14 place-items-center">
          <span v-if="r.theirs > r.mine" class="flex w-full items-center justify-center gap-1 rounded-md bg-highlight/15 px-1.5 leading-7 text-highlight-ink">
            <PhArrowRight :size="14" weight="bold" /> {{ r.theirs }}
          </span>
          <PhCheck v-else weight="bold" class="text-success-ink" />
        </span>
      </span>
    </li>
  </ul>
</template>
