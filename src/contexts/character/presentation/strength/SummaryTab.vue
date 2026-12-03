<script setup lang="ts">
import { PhPlusSquare, PhTreeStructure } from '@phosphor-icons/vue'
import { computed, onMounted } from 'vue'
import { useSanctuariesStore } from '@/contexts/party/presentation/useSanctuariesStore'
import { t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { cn } from '@/shared/lib/utils'
import type { Match } from '../../domain/compareBuilds'
import { IMPACT_LABEL, IMPACT_SHORT_LABEL, sanctuaryGoals, type PathStep, type StepKind } from '../../domain/strengthPath'
import { gradeClass } from '../inspect/buildCache'

/** Meta de item level, quanto já igualou do outro jogador e os próximos passos em ordem. */
const props = defineProps<{
  itemLevel: number | null
  steps: readonly PathStep[]
  /** Vazio sem comparação. */
  areas: ReadonlyArray<Match & { id: 'gear' | 'arcana' | 'daevanion' | 'skills' }>
  rival?: string
}>()
const emit = defineEmits<{ open: [tab: 'gear' | 'arcana' | 'daevanion' | 'skills'] }>()

const sanctuaries = useSanctuariesStore()
onMounted(() => void sanctuaries.load())

const firstSteps = computed(() => props.steps.slice(0, 3))

const SECTIONS: Array<{ id: 'gear' | 'stones' | 'lines' | 'exceed' | 'daevanion'; kinds: StepKind[] }> = [
  { id: 'gear', kinds: ['missing', 'outdated', 'enchant'] },
  { id: 'stones', kinds: ['stones'] },
  { id: 'lines', kinds: ['lines'] },
  { id: 'exceed', kinds: ['exceed'] },
  { id: 'daevanion', kinds: ['daevanion'] },
]
const sections = computed(() =>
  SECTIONS.map((s) => ({
    ...s,
    title: t(`character.strength.sections.${s.id}`),
    steps: props.steps.slice(3).filter((st) => s.kinds.includes(st.kind)),
  })).filter((s) => s.steps.length),
)

const goals = computed(() => sanctuaryGoals(props.itemLevel, sanctuaries.sanctuaries))
const number = () => numberFormat()

const IMPACT_BARS: Record<PathStep['impact'], number> = { high: 3, medium: 2, low: 1 }
const pct = (p: { current: number; max: number }) => `${Math.min(100, Math.round((p.current / p.max) * 100))}%`
</script>

<template>
  <div class="space-y-8">
    <!-- Quanto já igualou, por área; cada uma leva à aba com o detalhe. -->
    <section v-if="areas.length" aria-labelledby="match-title">
      <h2 id="match-title" class="font-display text-2xl font-semibold">{{ t('character.strength.compare.title', { name: rival }) }}</h2>
      <ul class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <li v-for="a in areas" :key="a.id">
          <button
            type="button"
            class="flex size-full flex-col justify-between rounded-xl border bg-card p-3 text-left sm:p-4 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            @click="emit('open', a.id)"
          >
            <span class="flex flex-wrap items-baseline justify-between gap-x-2">
              <span class="font-medium">{{ t(`character.strength.tabs.${a.id}`) }}</span>
              <span class="text-sm text-muted-foreground tabular-nums">
                {{ t('character.strength.compare.matched', { done: a.done, total: a.total }) }}
              </span>
            </span>
            <span class="mt-3 block h-2 overflow-hidden rounded-full bg-highlight/25" aria-hidden="true">
              <span class="block h-full rounded-full bg-primary" :style="{ width: pct({ current: a.done, max: a.total }) }" />
            </span>
          </button>
        </li>
      </ul>
    </section>

    <!-- Meta: item level para o próximo santuário -->
    <section :aria-label="t('character.strength.goal')" class="rounded-xl bg-muted/60 p-4">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p class="text-sm text-muted-foreground">
          {{ t('character.card.itemLevel') }}
          <b class="ml-1 font-display text-2xl text-foreground tabular-nums">{{ itemLevel != null ? number().format(itemLevel) : '?' }}</b>
        </p>
        <i18n-t v-if="goals.next" keypath="character.strength.missingFor" scope="global" tag="p" class="text-sm">
          <template #n><b class="tabular-nums">{{ number().format(goals.next.missing) }}</b></template>
          <template #name>{{ goals.next.name }}</template>
          <template #min>{{ number().format(goals.next.minItemLevel) }}</template>
        </i18n-t>
        <p v-else-if="goals.reached.length" class="text-sm text-success-ink">
          {{ t('character.strength.allReached') }}
        </p>
      </div>
      <div v-if="goals.next && itemLevel" class="mt-2 h-1.5 overflow-hidden rounded-full bg-background/70">
        <span class="block h-full rounded-full bg-faction" :style="{ width: pct({ current: itemLevel, max: goals.next.minItemLevel }) }" />
      </div>
    </section>

    <p v-if="!steps.length" class="text-sm text-success-ink">
      {{ rival ? t('character.strength.nothingVs', { name: rival }) : t('character.strength.nothing') }}
    </p>

    <template v-else>
      <section aria-labelledby="first-steps" class="space-y-2">
        <h2 id="first-steps" class="font-display text-2xl font-semibold">{{ t('character.strength.startHere') }}</h2>
        <ol class="space-y-2">
          <li v-for="(s, i) in firstSteps" :key="s.id" class="flex gap-3 rounded-xl border bg-card/60 p-3">
            <span class="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-faction text-xs font-bold text-background">
              {{ i + 1 }}
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-start gap-3">
                <div class="min-w-0 flex-1">
                  <p class="font-medium">{{ s.title }}</p>
                  <p class="text-sm text-muted-foreground">{{ s.reason }}</p>
                </div>
                <span
                  v-if="s.gear"
                  :class="cn(gradeClass(s.gear.grade), 'grid size-11 flex-none place-items-center overflow-hidden rounded-md border-2 border-(--grade) bg-icon-well')"
                  aria-hidden="true"
                >
                  <img v-if="s.gear.icon" :src="s.gear.icon" alt="" loading="lazy" class="size-full object-contain" />
                </span>
              </div>
              <div class="mt-2 flex items-center gap-3">
                <span v-if="s.progress" class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <span class="block h-full rounded-full bg-faction" :style="{ width: pct(s.progress) }" />
                </span>
                <span v-else class="flex-1" />
                <span class="flex flex-none items-center gap-1.5 text-xs text-muted-foreground" :title="IMPACT_LABEL[s.impact]">
                  <span class="flex items-end gap-0.5" aria-hidden="true">
                    <span
                      v-for="b in 3"
                      :key="b"
                      :class="cn('w-1 rounded-sm', b <= IMPACT_BARS[s.impact] ? 'bg-faction' : 'bg-muted')"
                      :style="{ height: `${4 + b * 3}px` }"
                    />
                  </span>
                  {{ IMPACT_LABEL[s.impact] }}
                </span>
              </div>
            </div>
          </li>
        </ol>
      </section>

      <section v-for="sec in sections" :key="sec.id" :aria-label="sec.title" class="space-y-1">
        <h2 class="text-sm font-semibold text-muted-foreground">
          {{ sec.title }} <span class="tabular-nums">({{ sec.steps.length }})</span>
        </h2>
        <ul class="divide-y divide-border/60">
          <li v-for="s in sec.steps" :key="s.id" class="flex items-center gap-3 py-2">
            <span
              v-if="s.gear"
              :class="cn(gradeClass(s.gear.grade), 'grid size-9 flex-none place-items-center overflow-hidden rounded-md border-2 border-(--grade) bg-icon-well')"
              aria-hidden="true"
            >
              <img v-if="s.gear.icon" :src="s.gear.icon" alt="" loading="lazy" class="size-full object-contain" />
            </span>
            <span v-else class="grid size-9 flex-none place-items-center rounded-md bg-muted text-muted-foreground" aria-hidden="true">
              <PhTreeStructure v-if="s.kind === 'daevanion'" :size="18" />
              <PhPlusSquare v-else :size="18" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium">{{ s.title }}</p>
              <p class="text-xs text-muted-foreground">{{ s.reason }}</p>
            </div>
            <span
              :class="cn('flex-none text-xs', s.impact === 'high' ? 'font-semibold text-foreground' : 'text-muted-foreground')"
            >
              {{ IMPACT_SHORT_LABEL[s.impact] }}
            </span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
