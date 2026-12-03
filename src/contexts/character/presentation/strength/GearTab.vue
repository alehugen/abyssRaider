<script setup lang="ts">
import { PhArrowUp, PhCheck } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import { GEAR_GROUPS } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { GearRow } from '../../domain/compareBuilds'
import type { LineComparison, LineTotal } from '../../domain/gearLines'
import GearSlot from '../inspect/GearSlot.vue'
import LineList from './LineList.vue'

/** Peça por peça: a sua à esquerda, o que falta no meio, a recomendada à direita e as linhas ideais embaixo. */
const props = defineProps<{
  rows: readonly GearRow[]
  mine: CharacterRef
  /** De quem é a peça do outro lado, por espaço (nos tops, cada uma é de um jogador). */
  theirs: ((slotName: string) => CharacterRef) | null
  rival?: string
  /** "7 de 10 usam", por espaço. */
  shares?: ReadonlyMap<string, string>
  /** Linhas ideais por espaço; `total` = de quantos tops saíram. */
  lines: ReadonlyMap<string, { comparison: LineComparison; total: number }>
  totals: readonly LineTotal[]
}>()

const groups = computed(() =>
  GEAR_GROUPS.map((g) => ({
    id: g.id,
    rows: props.rows.filter((r) => (g.slots as readonly string[]).includes(r.slotName)),
  })).filter((g) => g.rows.length),
)

const show = (value: number, unit: string) => `${numberFormat().format(value)}${unit}`
/** As que aparecem em mais peças vêm primeiro; o resto só se a pessoa pedir. */
const MAIN_TOTALS = 8
const allTotals = ref(false)
const shownTotals = computed(() => (allTotals.value ? props.totals : props.totals.slice(0, MAIN_TOTALS)))
const pct = (x: LineTotal) => `${x.ideal ? Math.min(100, Math.round((x.mine / x.ideal) * 100)) : 100}%`

function verdict(r: GearRow): string {
  if (r.verdict === 'item') return t('character.strength.verdict.item', { from: r.mineLevel, to: r.theirsLevel })
  if (r.verdict === 'enchant') {
    const total = (g: GearRow['mine']) => (g ? g.enchantLevel + g.exceedLevel : 0)
    return t('character.strength.verdict.enchant', { n: total(r.theirs) - total(r.mine) })
  }
  return t(`character.strength.verdict.${r.verdict}`)
}
</script>

<template>
  <div class="space-y-8">
    <p v-if="!groups.length" class="text-sm text-muted-foreground">{{ t('character.inspect.nothingEquipped') }}</p>
    <!-- O que interessa no fim: quanto de cada atributo as linhas somam. -->
    <section v-if="totals.length" aria-labelledby="totals-title" class="space-y-3">
      <div>
        <h2 id="totals-title" class="font-display text-2xl font-semibold">{{ t('character.strength.lines.totals') }}</h2>
        <p class="max-w-prose text-sm text-muted-foreground">{{ t('character.strength.lines.totalsHint') }} {{ t('character.strength.lines.hint') }}</p>
      </div>
      <ul class="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <li v-for="x in shownTotals" :key="x.key">
          <div class="flex items-baseline justify-between gap-3">
            <span class="min-w-0 text-sm leading-tight font-medium">
              {{ x.name }}
              <span class="text-xs font-normal text-muted-foreground">{{ t('character.strength.lines.pieces', { n: x.pieces }, x.pieces) }}</span>
            </span>
            <span class="flex-none text-sm text-muted-foreground tabular-nums">
              <b class="font-display text-lg text-foreground">{{ show(x.mine, x.unit) }}</b> / {{ show(x.ideal, x.unit) }}
            </span>
          </div>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-highlight/25" aria-hidden="true">
            <div :class="cn('h-full rounded-full', x.mine >= x.ideal ? 'bg-success' : 'bg-primary')" :style="{ width: pct(x) }" />
          </div>
        </li>
      </ul>
      <Button v-if="!allTotals && totals.length > MAIN_TOTALS" variant="outline" size="sm" @click="allTotals = true">
        {{ t('character.strength.lines.more', { n: totals.length }) }}
      </Button>
    </section>

    <div v-if="theirs && groups.length" class="grid grid-cols-2 gap-x-3 font-display text-lg font-semibold sm:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1fr)]">
      <p class="pl-1.5">{{ t('character.strength.compare.yours') }}</p>
      <p class="truncate pl-1.5 sm:col-start-3">{{ rival }}</p>
    </div>

    <section v-for="g in groups" :key="g.id">
      <h2 class="mb-1 text-sm font-semibold text-muted-foreground">{{ t(`character.gearGroups.${g.id}`) }}</h2>
      <ul :class="cn(!theirs && 'grid gap-x-6 sm:grid-cols-2')">
        <li
          v-for="r in g.rows"
          :key="r.slotName"
          :class="
            cn(
              'border-b border-border/60 py-2',
              theirs && 'grid grid-cols-2 items-start gap-x-3 sm:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1fr)]',
            )
          "
        >
          <GearSlot v-if="r.mine" :gear="r.mine" :character-ref="mine" />
          <p v-else class="p-1.5 text-sm text-muted-foreground">{{ t('character.strength.verdict.none') }}</p>
          <template v-if="theirs">
            <p
              :class="
                cn(
                  'flex items-center gap-1.5 px-1.5 text-sm max-sm:order-last max-sm:col-span-2 max-sm:pb-1 sm:min-h-14 sm:justify-center',
                  r.verdict === 'ok' ? 'text-success-ink' : 'font-medium text-highlight-ink',
                )
              "
            >
              <template v-if="r.theirs">
                <PhCheck v-if="r.verdict === 'ok'" weight="bold" class="flex-none" />
                <PhArrowUp v-else weight="bold" class="flex-none" />
                {{ verdict(r) }}
              </template>
            </p>
            <div v-if="r.theirs" class="min-w-0">
              <GearSlot :gear="r.theirs" :character-ref="theirs(r.theirs.slotName)" />
              <p v-if="shares?.has(r.theirs.slotName)" class="pb-1 pl-15.5 text-xs text-muted-foreground">
                {{ shares.get(r.theirs.slotName) }}
              </p>
            </div>
            <p v-else class="p-1.5 text-sm text-muted-foreground">{{ t('character.strength.verdict.none') }}</p>
            <LineList
              v-if="lines.get(r.slotName)?.comparison.rows.length"
              :lines="lines.get(r.slotName)!.comparison"
              :total="lines.get(r.slotName)!.total"
              class="col-span-full mt-1 mb-2 rounded-lg bg-muted/40 px-3 py-2 max-sm:order-last"
            />
          </template>
        </li>
      </ul>
    </section>
  </div>
</template>
