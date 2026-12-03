<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { ScrollX } from '@/shared/presentation/ui/scroll-x'
import type { Gear, GearDetail } from '../../domain/CharacterBuild'
import ArcanaCard from './ArcanaCard.vue'

/** As cartas equipadas de um personagem e os conjuntos que elas formam. */
const props = defineProps<{
  title: string
  cards: readonly Gear[]
  details: ReadonlyMap<string, GearDetail>
  /** "7 de 10 usam", por espaço. */
  shares?: ReadonlyMap<string, string>
}>()

const sets = computed(() => {
  const all = props.cards.map((c) => props.details.get(c.slotName)?.set).filter((s) => !!s)
  return [...new Map(all.map((s) => [s.name, s])).values()].sort((a, b) => b.equipped - a.equipped)
})
</script>

<template>
  <section class="space-y-4">
    <h2 class="font-display text-2xl font-semibold">{{ title }}</h2>
    <p v-if="!cards.length" class="text-sm text-muted-foreground">{{ t('character.strength.arcana.none') }}</p>
    <template v-else>
      <!-- No celular as cartas passam de lado, como uma mão de cartas. -->
      <ScrollX box-class="-mx-4 snap-x scroll-px-4 px-4 sm:mx-0 sm:overflow-visible sm:px-0" content-class="w-max sm:w-auto">
        <ul class="flex gap-4 py-1 sm:grid sm:grid-cols-5">
          <li v-for="c in cards" :key="c.slot" class="w-40 flex-none snap-start sm:w-auto">
            <ArcanaCard :gear="c" :detail="details.get(c.slotName)" :note="shares?.get(c.slotName)" />
          </li>
        </ul>
      </ScrollX>
      <dl v-if="sets.length" class="flex flex-wrap gap-x-10 gap-y-3 text-sm">
        <div v-for="s in sets" :key="s.name" class="max-w-md">
          <dt class="font-medium">{{ t('character.strength.arcana.set', { name: s.name, n: s.equipped }, s.equipped) }}</dt>
          <dd
            v-for="b in s.bonuses"
            :key="b.pieces"
            :class="cn('mt-0.5', b.pieces <= s.equipped ? 'text-success-ink' : 'text-muted-foreground')"
          >
            {{ t('character.strength.arcana.bonus', { n: b.pieces, effect: b.effects.join(', ') }, b.pieces) }}
          </dd>
        </div>
      </dl>
    </template>
  </section>
</template>
