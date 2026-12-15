<script setup lang="ts">
import { cn } from '@/shared/lib/utils'
import { IMPACT_LABEL, type PathStep } from '../../domain/strengthPath'
import { gradeClass } from '../inspect/buildCache'

/** Um dos primeiros passos do Caminho de Fortalecimento: número, motivo, peça, progresso e impacto. */
defineProps<{ step: PathStep; index: number }>()

const IMPACT_BARS: Record<PathStep['impact'], number> = { high: 3, medium: 2, low: 1 }
const pct = (p: { current: number; max: number }) => `${Math.min(100, Math.round((p.current / p.max) * 100))}%`
</script>

<template>
  <li class="flex gap-3 rounded-xl border bg-card/60 p-3">
    <span class="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-faction text-xs font-bold text-background">
      {{ index + 1 }}
    </span>
    <div class="min-w-0 flex-1">
      <div class="flex items-start gap-3">
        <div class="min-w-0 flex-1">
          <p class="font-medium">{{ step.title }}</p>
          <p class="text-sm text-muted-foreground">{{ step.reason }}</p>
        </div>
        <span
          v-if="step.gear"
          :class="cn(gradeClass(step.gear.grade), 'grid size-11 flex-none place-items-center overflow-hidden rounded-md border-2 border-(--grade) bg-icon-well')"
          aria-hidden="true"
        >
          <img v-if="step.gear.icon" :src="step.gear.icon" alt="" loading="lazy" class="size-full object-contain" />
        </span>
      </div>
      <div class="mt-2 flex items-center gap-3">
        <span v-if="step.progress" class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <span class="block h-full rounded-full bg-faction" :style="{ width: pct(step.progress) }" />
        </span>
        <span v-else class="flex-1" />
        <span class="flex flex-none items-center gap-1.5 text-xs text-muted-foreground" :title="IMPACT_LABEL[step.impact]">
          <span class="flex items-end gap-0.5" aria-hidden="true">
            <span
              v-for="b in 3"
              :key="b"
              :class="cn('w-1 rounded-sm', b <= IMPACT_BARS[step.impact] ? 'bg-faction' : 'bg-muted')"
              :style="{ height: `${4 + b * 3}px` }"
            />
          </span>
          {{ IMPACT_LABEL[step.impact] }}
        </span>
      </div>
    </div>
  </li>
</template>
