<script setup lang="ts">
import { PhMinus, PhPlus } from '@phosphor-icons/vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import type { ObservedSkill } from '../../domain/ArcanaCatalog'

/** Uma skill e o nível que a pessoa quer nela, de 0 até o máximo que as cartas dão. */
const props = defineProps<{ skill: ObservedSkill; max: number }>()
const level = defineModel<number>({ required: true })

const step = (delta: number) => (level.value = Math.min(props.max, Math.max(0, level.value + delta)))
</script>

<template>
  <div
    role="group"
    :aria-label="skill.name"
    :class="
      cn(
        'flex items-center gap-3 rounded-xl border p-2.5 transition-colors',
        level > 0 ? 'border-primary/70 bg-primary/8' : 'bg-card',
      )
    "
  >
    <img v-if="skill.icon" :src="skill.icon" alt="" loading="lazy" class="size-11 flex-none rounded-lg bg-icon-well" />
    <span v-else class="size-11 flex-none rounded-lg bg-icon-well" aria-hidden="true" />
    <span class="min-w-0 flex-1">
      <span class="line-clamp-2 text-sm leading-tight font-medium">{{ skill.name }}</span>
      <span class="text-xs text-muted-foreground">{{ t('arcana.planner.max', { n: max }) }}</span>
    </span>
    <span class="flex flex-none items-center">
      <Button
        variant="ghost"
        size="icon-lg"
        class="pointer-coarse:size-11"
        :aria-label="t('arcana.planner.decrease', { name: skill.name })"
        :disabled="level <= 0"
        @click="step(-1)"
      >
        <PhMinus :size="16" />
      </Button>
      <output class="w-7 text-center font-display text-lg font-semibold tabular-nums" aria-live="polite">{{ level }}</output>
      <Button
        variant="ghost"
        size="icon-lg"
        class="pointer-coarse:size-11"
        :aria-label="t('arcana.planner.increase', { name: skill.name })"
        :disabled="level >= max"
        @click="step(1)"
      >
        <PhPlus :size="16" />
      </Button>
    </span>
  </div>
</template>
