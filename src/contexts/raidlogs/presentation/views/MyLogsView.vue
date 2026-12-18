<script setup lang="ts">
import { PhArrowClockwise, PhWarningCircle } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/presentation/ui/select'
import { Skeleton } from '@/shared/presentation/ui/skeleton'
import { formatDuration } from '../../domain/RaidLog'
import { filterLogs, partyKey, summarize } from '../../domain/logStats'
import DpsTrend from '../components/DpsTrend.vue'
import RaidLogCard from '../components/RaidLogCard.vue'
import { DIFFICULTY_CLASS, formatDps } from '../format'
import { useMyLogs } from '../useMyLogs'

const m = useMyLogs()
const route = useRoute()
const router = useRouter()

/** Opções dos filtros, tiradas dos próprios logs. */
const options = computed(() => {
  const characters = new Map<string, { name: string; className: string }>()
  const bosses = new Map<string, { name: string; order: number }>()
  const parties = new Map<string, string>()
  for (const log of m.logs.value) {
    bosses.set(log.bossId, { name: log.bossName, order: log.bossOrder })
    parties.set(partyKey(log), log.partyId ? log.partyName : t('raidlogs.card.deletedParty', { name: log.partyName }))
    for (const e of log.entries) if (e.ownerId === m.meId.value) characters.set(e.characterId, e)
  }
  return {
    characters: [...characters].sort((a, b) => a[1].name.localeCompare(b[1].name)),
    bosses: [...bosses].sort((a, b) => a[1].order - b[1].order),
    parties: [...parties].sort((a, b) => a[1].localeCompare(b[1])),
  }
})

/**
 * Filtros na URL (?character=&boss=&party=): o link de um personagem já abre filtrado.
 * Valor que não está nos logs (personagem sem luta ainda) vale como "todos".
 */
const ALL = 'all'
const filter = (key: 'character' | 'boss' | 'party', known: () => Array<[string, unknown]>) =>
  computed({
    get: () => {
      const v = route.query[key]
      return typeof v === 'string' && known().some(([id]) => id === v) ? v : ALL
    },
    set: (v: string) => void router.replace({ query: { ...route.query, [key]: v === ALL ? undefined : v } }),
  })
const characterId = filter('character', () => options.value.characters)
const bossId = filter('boss', () => options.value.bosses)
const party = filter('party', () => options.value.parties)

const only = (v: string) => (v === ALL ? undefined : v)
const filtered = computed(() =>
  filterLogs(m.logs.value, { characterId: only(characterId.value), bossId: only(bossId.value), party: only(party.value) }),
)
const summaries = computed(() =>
  m.meId.value
    ? summarize(filtered.value, m.meId.value).filter((s) => characterId.value === ALL || s.characterId === characterId.value)
    : [],
)
const dash = (n: number | null, f: (n: number) => string) => (n === null ? '—' : f(n))
</script>

<template>
  <div class="space-y-8">
    <header>
      <h1 class="font-display text-4xl leading-none font-bold">{{ t('raidlogs.mine.title') }}</h1>
      <p class="mt-2 max-w-prose text-muted-foreground">{{ t('raidlogs.mine.intro') }}</p>
    </header>

    <div v-if="m.error.value" role="alert" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive-ink">
      <span class="flex items-center gap-2"><PhWarningCircle :size="18" /> {{ m.error.value }}</span>
      <Button size="sm" variant="outline" :disabled="m.loading.value" @click="m.load()">
        <PhArrowClockwise /> {{ t('common.actions.retry') }}
      </Button>
    </div>

    <div v-if="!m.loaded.value" class="space-y-3">
      <template v-if="!m.error.value">
        <Skeleton v-for="i in 3" :key="i" class="h-28 rounded-2xl" />
      </template>
    </div>

    <p v-else-if="!m.logs.value.length" class="max-w-prose text-muted-foreground">{{ t('raidlogs.mine.empty') }}</p>

    <template v-else>
      <div class="flex flex-wrap gap-2">
        <Select v-model="characterId">
          <SelectTrigger class="w-full sm:w-52" :aria-label="t('raidlogs.mine.character')"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">{{ t('raidlogs.mine.allCharacters') }}</SelectItem>
            <SelectItem v-for="[id, c] in options.characters" :key="id" :value="id">{{ c.name }}</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="bossId">
          <SelectTrigger class="w-full sm:w-64" :aria-label="t('raidlogs.mine.boss')"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">{{ t('raidlogs.mine.allBosses') }}</SelectItem>
            <SelectItem v-for="[id, b] in options.bosses" :key="id" :value="id">{{ b.name }}</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="party">
          <SelectTrigger class="w-full sm:w-52" :aria-label="t('raidlogs.mine.party')"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">{{ t('raidlogs.mine.allParties') }}</SelectItem>
            <SelectItem v-for="[key, name] in options.parties" :key="key" :value="key">{{ name }}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <p v-if="!filtered.length" class="text-muted-foreground">{{ t('raidlogs.mine.emptyFilter') }}</p>

      <section v-if="summaries.length" class="space-y-3">
        <h2 class="font-display text-2xl font-semibold">{{ t('raidlogs.mine.summaryTitle') }}</h2>
        <ul class="grid gap-3 sm:grid-cols-2">
          <li
            v-for="s in summaries"
            :key="`${s.characterId}|${s.bossId}|${s.difficulty}`"
            class="rounded-2xl border bg-card p-4 shadow-card"
          >
            <div class="flex items-center gap-2">
              <ClassIcon :class-name="s.className" size="sm" />
              <span class="truncate font-semibold">{{ s.characterName }}</span>
              <span :class="cn('ml-auto flex-none rounded-md px-1.5 py-0.5 text-xs font-semibold', DIFFICULTY_CLASS[s.difficulty])">
                {{ t(`raidlogs.difficulty.${s.difficulty}`) }}
              </span>
            </div>
            <p class="mt-1 truncate font-display text-lg leading-tight">{{ s.bossName }}</p>
            <p class="text-[13px] text-muted-foreground">{{ t('raidlogs.party.fights', s.fights) }}</p>
            <dl class="mt-3 grid grid-cols-3 gap-2">
              <div>
                <dt class="text-xs text-muted-foreground">{{ t('raidlogs.mine.best') }}</dt>
                <dd class="font-display text-xl font-semibold tabular-nums">{{ dash(s.best, formatDps) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">{{ t('raidlogs.mine.average') }}</dt>
                <dd class="font-display text-xl tabular-nums">{{ dash(s.average, formatDps) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">{{ t('raidlogs.mine.fastest') }}</dt>
                <dd class="font-display text-xl tabular-nums">{{ dash(s.fastest, formatDuration) }}</dd>
              </div>
            </dl>
            <DpsTrend v-if="s.trend.length >= 2" :values="s.trend" class="mt-2" />
          </li>
        </ul>
      </section>

      <section v-if="filtered.length" class="space-y-3">
        <h2 class="font-display text-2xl font-semibold">{{ t('raidlogs.mine.historyTitle') }}</h2>
        <RaidLogCard
          v-for="log in filtered"
          :key="log.id"
          :log="log"
          :me-id="m.meId.value"
          :can-delete-report="log.createdBy === m.meId.value"
          show-party
          @changed="m.load()"
        />
      </section>
    </template>
  </div>
</template>
