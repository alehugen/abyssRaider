<script setup lang="ts">
import { PhArrowsClockwise } from '@phosphor-icons/vue'
import { gradeClass } from '@/contexts/character/presentation/inspect/buildCache'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { vGlare } from '@/shared/presentation/directives/glare'
import type { ObservedSkill, SlotInfo, SlotSeries } from '../../domain/ArcanaCatalog'
import type { PlannedLine } from '../../domain/planArcana'

/**
 * Uma carta do plano, como no jogo: a arte da série escolhida em retrato, moldura e brilho
 * da raridade, o encantamento num selo embaixo e, abaixo da carta, as linhas de skill.
 * As linhas das metas ficam em destaque; o botão sobre a arte troca a série.
 */
const props = withDefaults(
  defineProps<{
    info: SlotInfo
    series: SlotSeries | undefined
    enchant: number
    lines: readonly PlannedLine[]
    skills: ReadonlyMap<number, ObservedSkill>
    targets: ReadonlySet<number>
    /** Teto de uma linha (bolinhas de nível). */
    maxLevel?: number
  }>(),
  { maxLevel: 4 },
)
const emit = defineEmits<{ switch: [] }>()

const canSwitch = () => props.info.series.length > 1
</script>

<template>
  <article :class="cn(gradeClass('Unique'), 'flex flex-col gap-3')">
    <div class="mx-auto w-full max-w-52">
      <div
        v-glare
        class="relative isolate aspect-3/4 overflow-hidden rounded-xl border-2 border-(--grade) bg-icon-well shadow-[0_0_26px_-6px_var(--grade)] ring-1 ring-black/50 ring-inset"
      >
        <img v-if="series?.icon" :src="series.icon" alt="" loading="lazy" class="absolute inset-0 -z-10 size-full object-cover" />
        <div class="absolute inset-0 -z-10 bg-linear-to-t from-black/85 via-black/10 via-40% to-black/30" />
        <span class="absolute top-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
          {{ info.label }}
        </span>
        <button
          v-if="canSwitch()"
          type="button"
          class="absolute top-1 right-1 grid size-11 place-items-center rounded-full text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          :aria-label="t('arcana.planner.switchSeries', { slot: info.label, name: series?.cardName ?? '' })"
          @click="emit('switch')"
        >
          <span class="grid size-8 place-items-center rounded-full bg-black/70 transition-colors hover:bg-black/90">
            <PhArrowsClockwise :size="16" aria-hidden="true" />
          </span>
        </button>
        <span
          class="absolute bottom-2.5 left-1/2 grid size-11 -translate-x-1/2 place-items-center rounded-full border-2 border-(--grade) bg-black/85 font-display text-base font-bold text-white tabular-nums shadow-lg"
        >
          +{{ enchant }}
        </span>
      </div>
      <p class="mt-2 text-center font-display text-base leading-tight font-semibold text-balance">{{ series?.cardName || info.label }}</p>
    </div>

    <ul class="space-y-1">
      <li
        v-for="line in lines"
        :key="line.skillId"
        :class="
          cn(
            'flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] leading-tight',
            targets.has(line.skillId) ? 'bg-primary/10 font-medium text-foreground' : 'text-muted-foreground',
          )
        "
      >
        <img
          v-if="skills.get(line.skillId)?.icon"
          :src="skills.get(line.skillId)!.icon!"
          alt=""
          loading="lazy"
          class="size-7 flex-none rounded bg-icon-well"
        />
        <!-- Nome em cima e o nível embaixo: o nome fica com a largura toda da carta. -->
        <span class="min-w-0 flex-1">
          <span class="block wrap-break-word">{{ skills.get(line.skillId)?.name ?? line.skillId }}</span>
          <span class="mt-1 flex items-center gap-1">
            <span
              v-for="n in maxLevel"
              :key="n"
              aria-hidden="true"
              :class="cn('size-1.5 rounded-full', n <= line.level ? 'bg-(--grade)' : 'bg-muted-foreground/30')"
            />
            <b class="ml-1 text-xs tabular-nums">{{ t('arcana.planner.level', { n: line.level }) }}</b>
          </span>
        </span>
      </li>
    </ul>
  </article>
</template>
