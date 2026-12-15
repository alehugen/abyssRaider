<script setup lang="ts">
import { computed } from 'vue'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { t } from '@/shared/i18n'
import { dateFormat } from '@/shared/i18n/format'
import type { ActiveSet, ObservedSkill, SlotInfo, SlotSeries } from '../../domain/ArcanaCatalog'
import type { PlannedLine } from '../../domain/planArcana'
import { proxiedIcon } from '../../infrastructure/proxiedIcon'
import PlanCard from './PlanCard.vue'

/**
 * Folha que vira o PDF da simulação: fora da tela, no tema claro (Elyos), largura de um A4.
 * Cada `data-pdf-block` vai inteiro para uma página. As imagens do jogo passam pelo app
 * (proxiedIcon), senão o navegador não deixa desenhá-las no PDF.
 */
const props = defineProps<{
  title: string
  className: string
  enchant: number
  /** Teto de uma linha (bolinhas de nível), o mesmo da tela. */
  maxLevel: number
  goals: ReadonlyArray<{ skill: ObservedSkill; target: number; reached: number }>
  cards: ReadonlyArray<{ info: SlotInfo; series: SlotSeries | undefined; lines: readonly PlannedLine[] }>
  skills: ReadonlyMap<number, ObservedSkill>
  sets: readonly ActiveSet[]
}>()

const skills = computed(() => new Map([...props.skills].map(([id, s]) => [id, { ...s, icon: proxiedIcon(s.icon) }])))
const goalIds = computed(() => new Set(props.goals.map((g) => g.skill.id)))
/** Duas cartas por bloco; só a série escolhida (sem o botão de trocar). */
const cardRows = computed(() => {
  const cards = props.cards.map((c) => ({
    ...c,
    info: { ...c.info, series: c.series ? [c.series] : [] },
    series: c.series && { ...c.series, icon: proxiedIcon(c.series.icon) },
  }))
  return Array.from({ length: Math.ceil(cards.length / 2) }, (_, i) => cards.slice(i * 2, i * 2 + 2))
})
const today = dateFormat({ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
</script>

<template>
  <div data-pdf-sheet data-theme="elyos" aria-hidden="true" class="fixed top-0 -left-[10000px] w-[794px] space-y-5 p-1 text-foreground">
    <header data-pdf-block class="space-y-2 p-2">
      <p class="text-sm text-muted-foreground">{{ t('arcana.pdf.generated', { date: today }) }}</p>
      <h1 class="font-display text-4xl leading-tight font-bold">{{ title }}</h1>
      <p class="flex items-center gap-2 text-base">
        <ClassIcon :class-name="className" size="sm" /> {{ className }} · {{ t('arcana.pdf.cardLevel', { n: enchant }) }}
      </p>
    </header>

    <section data-pdf-block class="space-y-3 p-2">
      <h2 class="font-display text-2xl font-semibold">{{ t('arcana.planner.goalsTitle') }}</h2>
      <p v-if="!goals.length" class="text-muted-foreground">{{ t('arcana.planner.noGoals') }}</p>
      <ul v-else class="grid grid-cols-2 gap-2">
        <li v-for="g in goals" :key="g.skill.id" class="flex items-center gap-3 rounded-xl border bg-card p-2">
          <img v-if="skills.get(g.skill.id)?.icon" :src="skills.get(g.skill.id)!.icon!" alt="" class="size-9 flex-none rounded-lg bg-icon-well" />
          <span class="min-w-0 flex-1 text-sm font-medium">{{ g.skill.name }}</span>
          <b :class="['flex-none text-sm tabular-nums', g.reached >= g.target ? 'text-success-ink' : 'text-warning-ink']">
            {{ t('arcana.pdf.reached', { reached: g.reached, target: g.target }) }}
          </b>
        </li>
      </ul>
    </section>

    <section v-for="(row, i) in cardRows" :key="i" data-pdf-block class="space-y-3 p-2">
      <h2 v-if="i === 0" class="font-display text-2xl font-semibold">{{ t('arcana.planner.cardsTitle') }}</h2>
      <div class="grid grid-cols-2 gap-3">
        <PlanCard
          v-for="c in row"
          :key="c.info.slot"
          :info="c.info"
          :series="c.series"
          :enchant="enchant"
          :max-level="maxLevel"
          :lines="c.lines"
          :skills="skills"
          :targets="goalIds"
        />
      </div>
    </section>

    <section v-if="sets.length" data-pdf-block class="space-y-2 p-2">
      <h2 class="font-display text-2xl font-semibold">{{ t('arcana.planner.setsTitle') }}</h2>
      <dl class="space-y-3 text-sm">
        <div v-for="s in sets" :key="s.setId">
          <dt class="font-medium">{{ t('arcana.planner.setPieces', { name: s.name, n: s.pieces }, s.pieces) }}</dt>
          <dd v-for="b in s.bonuses" :key="b.pieces" :class="b.active ? 'text-success-ink' : 'text-muted-foreground'">
            {{ t('arcana.planner.bonus', { n: b.pieces, effect: b.effects.join(', ') }) }}
          </dd>
        </div>
      </dl>
    </section>
  </div>
</template>
