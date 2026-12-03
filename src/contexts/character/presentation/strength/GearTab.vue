<script setup lang="ts">
import { PhArrowUp, PhCheck } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { GEAR_GROUPS } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { GearRow } from '../../domain/compareBuilds'
import GearSlot from '../inspect/GearSlot.vue'

/** Peça por peça: a sua à esquerda, o que falta no meio, a do outro jogador à direita. */
const props = defineProps<{
  rows: readonly GearRow[]
  mine: CharacterRef
  /** De quem é a peça do outro lado, por espaço (nos tops, cada uma é de um jogador). */
  theirs: ((slotName: string) => CharacterRef) | null
  rival?: string
  /** "7 de 10 usam", por espaço. */
  shares?: ReadonlyMap<string, string>
}>()

const groups = computed(() =>
  GEAR_GROUPS.map((g) => ({
    id: g.id,
    rows: props.rows.filter((r) => (g.slots as readonly string[]).includes(r.slotName)),
  })).filter((g) => g.rows.length),
)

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
              'border-b border-border/60 py-1.5',
              theirs && 'grid grid-cols-2 items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_12rem_minmax(0,1fr)]',
            )
          "
        >
          <GearSlot v-if="r.mine" :gear="r.mine" :character-ref="mine" />
          <p v-else class="p-1.5 text-sm text-muted-foreground">{{ t('character.strength.verdict.none') }}</p>
          <template v-if="theirs">
            <p
              :class="
                cn(
                  'flex items-center gap-1.5 px-1.5 text-sm max-sm:order-last max-sm:col-span-2 max-sm:pb-1 sm:justify-center',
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
          </template>
        </li>
      </ul>
    </section>
  </div>
</template>
