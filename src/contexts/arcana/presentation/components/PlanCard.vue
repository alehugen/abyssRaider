<script setup lang="ts">
import { PhArrowsClockwise } from '@phosphor-icons/vue'
import { gradeClass } from '@/contexts/character/presentation/inspect/buildCache'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import type { ObservedSkill, SlotInfo, SlotSeries } from '../../domain/ArcanaCatalog'
import type { PlannedLine } from '../../domain/planArcana'

/**
 * Uma carta do plano: a arte da série escolhida e as linhas de skill. As linhas das metas
 * ficam em destaque; tocar na arte troca a série (e o conjunto que ela forma).
 */
const props = defineProps<{
  info: SlotInfo
  series: SlotSeries | undefined
  enchant: number
  lines: readonly PlannedLine[]
  skills: ReadonlyMap<number, ObservedSkill>
  targets: ReadonlySet<number>
}>()
const emit = defineEmits<{ switch: [] }>()

const canSwitch = () => props.info.series.length > 1
</script>

<template>
  <article :class="cn(gradeClass('Unique'), 'flex flex-col gap-3 rounded-2xl border bg-card p-3 shadow-card')">
    <component
      :is="canSwitch() ? 'button' : 'div'"
      :type="canSwitch() ? 'button' : undefined"
      :aria-label="canSwitch() ? t('arcana.planner.switchSeries', { slot: info.label, name: series?.cardName ?? '' }) : undefined"
      class="group flex items-center gap-3 rounded-xl text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      @click="canSwitch() && emit('switch')"
    >
      <span class="relative size-16 flex-none overflow-hidden rounded-xl border-2 border-(--grade) bg-icon-well shadow-sm">
        <img v-if="series?.icon" :src="series.icon" alt="" loading="lazy" class="size-full object-cover" />
        <span class="absolute right-0.5 bottom-0.5 rounded bg-black/75 px-1 text-[11px] font-bold text-(--grade) tabular-nums">+{{ enchant }}</span>
      </span>
      <span class="min-w-0 flex-1">
        <span class="block font-display text-lg leading-tight font-semibold">{{ info.label }}</span>
        <span class="line-clamp-2 text-xs text-muted-foreground">{{ series?.cardName }}</span>
      </span>
      <PhArrowsClockwise
        v-if="canSwitch()"
        :size="18"
        aria-hidden="true"
        class="flex-none text-muted-foreground transition-colors group-hover:text-foreground"
      />
    </component>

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
        <span class="min-w-0 flex-1">{{ skills.get(line.skillId)?.name ?? line.skillId }}</span>
        <b class="flex-none tabular-nums">{{ t('arcana.planner.level', { n: line.level }) }}</b>
      </li>
    </ul>
  </article>
</template>
