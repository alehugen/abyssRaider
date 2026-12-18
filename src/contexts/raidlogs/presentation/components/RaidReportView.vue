<script setup lang="ts">
import { PhArrowSquareOut, PhCheckCircle, PhSkull } from '@phosphor-icons/vue'
import { computed, onMounted, ref, watch } from 'vue'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { useCharactersStore } from '@/contexts/character/presentation/useCharactersStore'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/presentation/ui/tabs'
import { formatDuration } from '../../domain/RaidLog'
import { bossTabs, reportTotals, type RaidReport } from '../../domain/RaidReport'
import { DIFFICULTY_CLASS, formatCompact, formatFoughtAt } from '../format'

/**
 * Relatório do questlog no visual do app: uma aba por chefe, as tentativas dele e o DPS de
 * cada jogador na tentativa escolhida (o kill, por padrão).
 */
const props = defineProps<{
  report: RaidReport
  url: string
  /** ids do jogo dos personagens da party (marcados na lista). */
  partyAionIds?: string[]
}>()

// Personagens da conta: "você" na lista.
const characters = useCharactersStore()
onMounted(() => {
  if (!characters.loaded && !characters.loading) void characters.load()
})
const mine = computed(() => new Set(characters.items.map((l) => l.character.id)))
const party = computed(() => new Set(props.partyAionIds ?? []))

const tabs = computed(() => bossTabs(props.report))
const totals = computed(() => reportTotals(props.report))
const seconds = (ms: number) => formatDuration(Math.max(1, Math.round(ms / 1000)))

const boss = ref('')
/** Tentativa escolhida em cada chefe (padrão: o kill). */
const chosen = ref<Record<string, string>>({})
watch(
  tabs,
  (list) => {
    if (!list.some((tab) => tab.boss === boss.value)) boss.value = list[list.length - 1]?.boss ?? ''
  },
  { immediate: true },
)
const fightOf = (tab: (typeof tabs.value)[number]) => tab.pulls.find((f) => f.id === chosen.value[tab.boss]) ?? tab.main
const maxDps = (players: { dps: number }[]) => Math.max(1, ...players.map((p) => p.dps))
</script>

<template>
  <div class="space-y-4">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <span
            v-if="totals.difficulty"
            :class="cn('rounded-md px-1.5 py-0.5 text-xs font-semibold', DIFFICULTY_CLASS[totals.difficulty])"
          >
            {{ t(`raidlogs.difficulty.${totals.difficulty}`) }}
          </span>
          <h3 class="font-display text-xl leading-tight font-semibold">{{ report.title }}</h3>
        </div>
        <p class="mt-1 text-[13px] text-muted-foreground">
          <span class="first-letter:uppercase">{{ formatFoughtAt(report.startedAt) }}</span>
          · {{ t('raidlogs.report.kills', totals.kills) }} · {{ t('raidlogs.report.wipes', totals.wipes) }}
          <template v-if="report.clearMs">· {{ t('raidlogs.report.clear', { time: seconds(report.clearMs) }) }}</template>
        </p>
      </div>
      <Button size="sm" variant="outline" as-child>
        <a :href="url" target="_blank" rel="noopener noreferrer nofollow">
          <PhArrowSquareOut /> {{ t('raidlogs.report.openOnQuestlog') }}
        </a>
      </Button>
    </header>

    <Tabs v-model="boss">
      <TabsList class="h-auto w-full flex-wrap justify-start gap-1">
        <TabsTrigger v-for="tab in tabs" :key="tab.boss" :value="tab.boss" class="h-auto flex-none gap-1.5 px-2.5 py-1.5">
          <PhCheckCircle v-if="tab.killed" weight="fill" class="text-success-ink" aria-hidden="true" />
          <PhSkull v-else class="text-muted-foreground" aria-hidden="true" />
          <span class="max-w-44 truncate">{{ tab.boss }}</span>
          <span class="text-xs text-muted-foreground tabular-nums">{{ seconds(tab.main.durationMs) }}</span>
          <span class="sr-only">{{ tab.killed ? t('raidlogs.report.kill') : t('raidlogs.report.wipe') }}</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent v-for="tab in tabs" :key="tab.boss" :value="tab.boss" class="mt-3 space-y-4">
        <div v-if="tab.pulls.length > 1" class="flex flex-wrap items-center gap-1.5" role="group" :aria-label="t('raidlogs.report.pulls')">
          <button
            v-for="(f, i) in tab.pulls"
            :key="f.id"
            type="button"
            :aria-pressed="fightOf(tab).id === f.id"
            :class="
              cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
                fightOf(tab).id === f.id ? 'border-primary bg-primary/15 text-foreground' : 'text-muted-foreground hover:text-foreground',
              )
            "
            @click="chosen = { ...chosen, [tab.boss]: f.id }"
          >
            <span :class="cn('size-1.5 rounded-full', f.killed ? 'bg-success' : 'bg-destructive')" aria-hidden="true" />
            {{ t('raidlogs.report.pull', { n: i + 1 }) }} · {{ f.killed ? t('raidlogs.report.kill') : t('raidlogs.report.wipe') }}
            <span class="tabular-nums">{{ seconds(f.durationMs) }}</span>
          </button>
        </div>

        <dl class="grid grid-cols-3 gap-2 rounded-xl border bg-card p-3">
          <div>
            <dt class="text-xs text-muted-foreground">{{ t('raidlogs.report.duration') }}</dt>
            <dd class="font-display text-xl font-semibold tabular-nums">{{ seconds(fightOf(tab).durationMs) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted-foreground">{{ t('raidlogs.report.partyDps') }}</dt>
            <dd class="font-display text-xl font-semibold text-primary-ink tabular-nums">{{ formatCompact(fightOf(tab).dps) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted-foreground">{{ t('raidlogs.report.damage') }}</dt>
            <dd class="font-display text-xl tabular-nums">{{ formatCompact(fightOf(tab).damage) }}</dd>
          </div>
        </dl>

        <ol class="space-y-1">
          <li
            v-for="(pl, i) in fightOf(tab).players"
            :key="`${pl.aionId}-${pl.name}`"
            :class="cn('relative flex items-center gap-2 overflow-hidden rounded-md px-2 py-1.5 text-sm', mine.has(pl.aionId) && 'font-semibold')"
          >
            <span
              aria-hidden="true"
              :class="cn('absolute inset-y-0 left-0 rounded-md', mine.has(pl.aionId) ? 'bg-primary/20' : 'bg-muted')"
              :style="{ width: `${(pl.dps / maxDps(fightOf(tab).players)) * 100}%` }"
            />
            <span class="relative w-5 flex-none text-right text-xs text-muted-foreground tabular-nums">{{ i + 1 }}</span>
            <ClassIcon :class-name="pl.className" size="sm" class="relative" />
            <span class="relative min-w-0 flex-1 truncate">
              {{ pl.name }}
              <span v-if="mine.has(pl.aionId)" class="font-normal text-muted-foreground">({{ t('raidlogs.report.you') }})</span>
              <span v-else-if="party.has(pl.aionId)" class="text-xs font-normal text-muted-foreground">· {{ t('raidlogs.report.inParty') }}</span>
            </span>
            <span class="relative tabular-nums">{{ formatCompact(pl.dps) }}</span>
            <span
              class="relative w-9 flex-none text-right text-xs text-muted-foreground tabular-nums"
              :title="t('raidlogs.report.percentile')"
            >
              {{ pl.percentile === null ? '' : `${pl.percentile}%` }}
            </span>
          </li>
        </ol>
      </TabsContent>
    </Tabs>
  </div>
</template>
