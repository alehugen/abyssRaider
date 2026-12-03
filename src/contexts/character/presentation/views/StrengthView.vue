<script setup lang="ts">
import { PhArrowClockwise, PhArrowLeft, PhCrown, PhMagnifyingGlass, PhUsersThree, PhWarningCircle } from '@phosphor-icons/vue'
import { computed, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getContainer } from '@/app/container'
import { currentLocale, t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { errorMessage } from '@/shared/lib/errorMessage'
import { Button } from '@/shared/presentation/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/presentation/ui/dialog'
import { Skeleton } from '@/shared/presentation/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/presentation/ui/tabs'
import { normalizeClassName, REGIONS, type Character, type Region } from '../../domain/Character'
import type { CharacterBuild, GearDetail } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { Guide, TypicalBuild } from '../../domain/ClassTop'
import { compareGear, compareLevels, gearMatch, levelMatch } from '../../domain/compareBuilds'
import { compareBoard, countStatus, openNodeIds, type DaevanionBoard } from '../../domain/DaevanionBoard'
import { compareLines, idealLines, linesOf, lineTotals, type IdealLine } from '../../domain/gearLines'
import { EXPECTED_SLOTS, strengthPath } from '../../domain/strengthPath'
import CharacterCard from '../components/CharacterCard.vue'
import CharacterSearch from '../components/CharacterSearch.vue'
import ArcanaHand from '../strength/ArcanaHand.vue'
import DaevanionTab from '../strength/DaevanionTab.vue'
import GearTab from '../strength/GearTab.vue'
import LevelList from '../strength/LevelList.vue'
import SummaryTab from '../strength/SummaryTab.vue'
import TopsCard from '../strength/TopsCard.vue'
import { useAnalysis } from '../strength/useAnalysis'
import { useClassTops } from '../strength/useClassTops'
import { characterKey, useCharactersStore } from '../useCharactersStore'

/**
 * Caminho de Fortalecimento: a build do personagem ao lado da build a seguir. Abre já
 * com a build popular da classe; dá para trocar pelo top 3 ou por um jogador. A escolha
 * fica na URL (?vs=), então recarregar e voltar a mantêm.
 */
const props = defineProps<{ linkId: string }>()
const route = useRoute()
const router = useRouter()

const characters = useCharactersStore()
onMounted(() => {
  if (!characters.loaded) void characters.load()
})
const me = computed(() => characters.items.find((l) => l.linkId === props.linkId)?.character)
const myClass = computed(() => normalizeClassName(me.value?.className ?? ''))

// ---------------------------------------------------------------- qual build seguir

function parseRef(value: unknown): CharacterRef | null {
  const [region, serverId, ...id] = typeof value === 'string' ? value.split(':') : []
  if (!(REGIONS as readonly string[]).includes(region ?? '') || !Number(serverId) || !id.length) return null
  return { region: region as Region, serverId: Number(serverId), id: id.join(':') }
}

type Mode = Guide | 'player'
const mode = computed<Mode>(() => (parseRef(route.query.vs) ? 'player' : route.query.vs === 'top3' ? 'top3' : 'popular'))
const MODES: ReadonlyArray<{ id: Mode; icon: Component }> = [
  { id: 'popular', icon: PhUsersThree },
  { id: 'top3', icon: PhCrown },
  { id: 'player', icon: PhMagnifyingGlass },
]
function choose(id: Mode) {
  if (id === 'player') picking.value = true
  else void router.replace({ query: { ...route.query, vs: id === 'popular' ? undefined : id } })
}

const rival = shallowRef<Character | null>(null)
const rivalLoading = ref(false)
const rivalError = ref<string | null>(null)
let seq = 0
async function loadRival() {
  const current = ++seq
  const target = me.value ? parseRef(route.query.vs) : null
  rival.value = null
  rivalError.value = null
  rivalLoading.value = !!target
  if (!target) return
  try {
    const found = await getContainer().characterDirectory.get(target)
    if (current !== seq) return
    if (!found) rivalError.value = t('character.strength.compare.notFound')
    else if (normalizeClassName(found.className) !== myClass.value) {
      rivalError.value = t('character.strength.compare.wrongClass', {
        name: found.name,
        theirs: normalizeClassName(found.className),
        mine: myClass.value,
      })
    } else rival.value = found
  } catch (e) {
    if (current === seq) rivalError.value = errorMessage(e)
  } finally {
    if (current === seq) rivalLoading.value = false
  }
}
watch([() => route.query.vs, () => me.value && characterKey(me.value), currentLocale], loadRival, { immediate: true })

const picking = ref(false)
function compareWith(vs: string) {
  picking.value = false
  void router.replace({ query: { ...route.query, vs } })
}

// ---------------------------------------------------------------- análise

const mine = useAnalysis(() => me.value)
const theirs = useAnalysis(() => rival.value)
/** Jogador que não serve (outra classe, sumiu): a página volta para a build popular. */
const guide = computed<Guide | null>(() => (mode.value !== 'player' ? mode.value : rivalError.value ? 'popular' : null))
const tops = useClassTops(
  () => (guide.value ? me.value : null),
  () => guide.value ?? 'popular',
)
interface Other {
  name: string
  build: Pick<CharacterBuild, 'equipment' | 'skills'> | Pick<TypicalBuild, 'equipment' | 'skills'>
  details: ReadonlyMap<string, GearDetail>
  openNodes: ReadonlyMap<number, ReadonlySet<number>>
  /** Tabuleiros inteiros, para mostrar um que você ainda não liberou. */
  boards: ReadonlyArray<DaevanionBoard & { name: string }>
  refOf: (slotName: string) => CharacterRef
  /** Linhas ideais de um espaço e de quantos tops saíram (0 = de um jogador só). */
  linesOf: (slotName: string) => { ideal: readonly IdealLine[]; total: number }
}
/** Só compara quando a build do outro chegou inteira; até lá, a página é só sua. */
const other = computed<Other | null>(() => {
  const typical = tops.typical.value
  if (typical && guide.value) {
    return {
      name: t(`character.strength.guide.${guide.value}`),
      build: typical,
      details: typical.details,
      openNodes: typical.openNodes,
      boards: tops.boards.value,
      refOf: (slotName) => tops.ownerOf(slotName)!,
      linesOf: (slotName) => typical.lines.get(slotName) ?? { ideal: [], total: 0 },
    }
  }
  const ref = rival.value
  const build = theirs.build.value
  if (!ref || !build) return null
  const names = new Map(build.daevanion.map((b) => [b.id, b.name]))
  return {
    name: ref.name,
    build,
    details: theirs.details.value,
    openNodes: new Map(theirs.boards.value.map((b) => [b.id, openNodeIds(b)])),
    boards: theirs.boards.value.map((b) => ({ ...b, name: names.get(b.id) ?? '' })),
    refOf: () => ref,
    linesOf: (slotName) => ({ ideal: idealLines([linesOf(theirs.details.value.get(slotName))]), total: 0 }),
  }
})
/** "7 de 10 usam", por espaço (só nos tops). */
const shares = computed(() => {
  const typical = tops.typical.value
  return typical
    ? new Map([...typical.wearers].map(([slot, w]) => [slot, t('character.strength.tops.uses', { n: w.count, total: typical.size })]))
    : undefined
})

const gearRows = computed(() =>
  compareGear(
    EXPECTED_SLOTS,
    { equipment: mine.build.value?.equipment ?? [], details: mine.details.value },
    { equipment: other.value?.build.equipment ?? [], details: other.value?.details ?? new Map() },
  ),
)
const isArcana = (slotName: string) => slotName.startsWith('Arcana')
const arcanaRows = computed(() => gearRows.value.filter((r) => isArcana(r.slotName)))
const bodyRows = computed(() => gearRows.value.filter((r) => !isArcana(r.slotName)))
/** Linhas de cada peça (as cartas têm a aba delas). */
const gearLines = computed(() =>
  bodyRows.value.flatMap((r) => {
    if (!other.value || !r.theirs) return []
    const { ideal, total } = other.value.linesOf(r.theirs.slotName)
    const mineLines = r.mine ? linesOf(mine.details.value.get(r.mine.slotName)) : []
    return [{ slotName: r.slotName, ideal, total, mine: mineLines, comparison: compareLines(mineLines, ideal) }]
  }),
)
const missingLines = computed(() =>
  gearLines.value.map(({ slotName, comparison }) => ({
    slotName,
    missing: comparison.rows.filter((r) => r.mine == null).map((r) => r.ideal.name),
    total: comparison.rows.length,
  })),
)
const myCards = computed(() => arcanaRows.value.flatMap((r) => r.mine ?? []))
const theirCards = computed(() => arcanaRows.value.flatMap((r) => r.theirs ?? []))
const arcanaLevels = computed(() =>
  compareLevels(
    myCards.value.flatMap((c) => mine.details.value.get(c.slotName)?.skills ?? []),
    other.value ? theirCards.value.flatMap((c) => other.value!.details.get(c.slotName)?.skills ?? []) : null,
  ),
)
const skillRows = computed(() => compareLevels(mine.build.value?.skills ?? [], other.value?.build.skills ?? null))
/** Na barra: quantos dos tops usam, ou se o outro jogador usa. Passivas não vão na barra. */
const onBar = computed(() => {
  const typical = tops.typical.value
  if (typical) return typical.onBar
  return new Map(theirs.build.value?.skills.flatMap((s) => (s.equipped && s.category !== 'passive' ? [[s.name, 1] as const] : [])))
})
const barNotes = computed(() => {
  const total = tops.typical.value?.size
  return new Map(
    [...onBar.value].map(([name, n]) => [name, total ? t('character.strength.skills.bar', { n, total }) : t('character.strength.skills.onBar')]),
  )
})
const skillGroups = computed(() => {
  const category = new Map([...(other.value?.build.skills ?? []), ...(mine.build.value?.skills ?? [])].map((s) => [s.name, s.category]))
  return (['active', 'passive', 'dp'] as const)
    .map((id) => ({
      id,
      rows: skillRows.value
        .filter((r) => category.get(r.name) === id)
        .sort((x, y) => (onBar.value.get(y.name) ?? 0) - (onBar.value.get(x.name) ?? 0)),
    }))
    .filter((g) => g.rows.length)
})
const skillIcons = computed(
  () =>
    new Map(
      [...(mine.build.value?.skills ?? []), ...(other.value?.build.skills ?? [])].flatMap((s) =>
        s.icon ? [[s.name, s.icon] as const] : [],
      ),
    ),
)

/** Tabuleiro que só um dos dois liberou também entra: para o outro, tudo fechado. */
const boards = computed(() => {
  const names = new Map([...(other.value?.boards ?? []), ...(mine.build.value?.daevanion ?? [])].map((b) => [b.id, b.name]))
  return [...names].sort(([a], [b]) => a - b).flatMap(([id, name]) => {
    const full = other.value?.boards.find((b) => b.id === id)
    const base =
      mine.boards.value.find((b) => b.id === id) ?? (full && { id, nodes: full.nodes.map((n) => ({ ...n, open: false })) })
    return base ? [{ id, name, nodes: compareBoard(base, other.value ? (other.value.openNodes.get(id) ?? new Set()) : undefined) }] : []
  })
})
const boardGaps = computed(() =>
  boards.value.map((b) => {
    const missing = countStatus(b.nodes, 'missing')
    return { id: b.id, name: b.name, missing, opened: missing + countStatus(b.nodes, 'open') }
  }),
)

const steps = computed(() =>
  mine.build.value
    ? strengthPath(
        mine.build.value,
        mine.details.value,
        other.value ? { name: other.value.name, gear: gearRows.value, lines: missingLines.value, boards: boardGaps.value } : undefined,
      )
    : [],
)
const areas = computed(() => {
  if (!other.value) return []
  const opened = boardGaps.value.reduce((n, b) => n + b.opened, 0)
  const missing = boardGaps.value.reduce((n, b) => n + b.missing, 0)
  return [
    { id: 'gear' as const, ...gearMatch(bodyRows.value) },
    { id: 'arcana' as const, ...levelMatch(arcanaLevels.value) },
    { id: 'daevanion' as const, done: opened - missing, total: opened },
    { id: 'skills' as const, ...levelMatch(skillRows.value) },
  ].filter((a) => a.total)
})

const BACK = 'inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground'
const itemLevelText = (c: Character) => t('character.card.itemLevelN', { n: numberFormat().format(c.itemLevel ?? 0) })
const TABS = ['summary', 'gear', 'arcana', 'daevanion', 'skills'] as const
const tab = ref<(typeof TABS)[number]>('summary')

function retryBoards() {
  if (mine.boardsFailed.value) void mine.load()
  if (theirs.boardsFailed.value) void theirs.load()
}
</script>

<template>
  <div v-if="!me" class="space-y-6">
    <RouterLink :to="{ name: 'me' }" :class="BACK"><PhArrowLeft /> {{ t('character.my.title') }}</RouterLink>
    <h1 class="font-display text-3xl leading-tight font-bold text-balance sm:text-4xl">{{ t('character.strength.title') }}</h1>
    <Skeleton v-if="!characters.loaded && !characters.error" class="h-64 rounded-2xl" />
    <div v-else role="alert" class="space-y-3">
      <p class="text-sm text-muted-foreground">{{ characters.error ?? t('character.strength.missing') }}</p>
      <Button v-if="characters.error" variant="outline" size="sm" @click="characters.load()">{{ t('common.actions.retry') }}</Button>
    </div>
  </div>

  <div v-else class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[18.5rem_minmax(0,1fr)]">
    <!-- No computador, menu lateral fixo: a escolha da build fica à mão e o conteúdo começa no topo. -->
    <aside class="scroll-thin space-y-5 [scrollbar-gutter:auto] lg:sticky lg:space-y-4 lg:top-18 lg:-mx-2 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:px-2 lg:pb-2">
      <header class="space-y-1">
        <RouterLink :to="{ name: 'me' }" :class="BACK"><PhArrowLeft /> {{ t('character.my.title') }}</RouterLink>
        <h1 class="pt-2 font-display text-3xl leading-tight font-bold text-balance lg:text-2xl">{{ t('character.strength.title') }}</h1>
      </header>

      <div class="rounded-xl border bg-card px-3">
        <CharacterCard :character="me" size="sm" />
        <p v-if="me.itemLevel" class="-mt-1 pb-2.5 text-[13px] text-muted-foreground tabular-nums">{{ itemLevelText(me) }}</p>
      </div>

      <section aria-labelledby="guide-title" class="space-y-2">
        <h2 id="guide-title" class="font-display text-lg font-semibold">{{ t('character.strength.guide.title') }}</h2>
        <div class="grid grid-cols-3 gap-2 lg:grid-cols-1">
          <button
            v-for="m in MODES"
            :key="m.id"
            type="button"
            :data-guide="m.id"
            :aria-pressed="mode === m.id"
            class="group flex min-w-0 flex-col items-center gap-1.5 rounded-xl border bg-card p-2 text-center transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:border-primary aria-pressed:bg-primary/10 lg:flex-row lg:gap-3 lg:text-left"
            @click="choose(m.id)"
          >
            <span
              class="grid size-9 flex-none place-items-center rounded-lg bg-muted text-muted-foreground group-aria-pressed:bg-primary group-aria-pressed:text-primary-foreground"
            >
              <component :is="m.icon" :size="20" weight="fill" aria-hidden="true" />
            </span>
            <span class="min-w-0">
              <span class="block text-sm leading-tight font-semibold">{{ t(`character.strength.guide.${m.id}`) }}</span>
              <span class="mt-0.5 hidden text-xs leading-snug text-muted-foreground sm:block">
                {{ t(`character.strength.guide.${m.id}Hint`, { className: myClass }) }}
              </span>
            </span>
          </button>
        </div>
        <p v-if="rivalError" role="alert" class="flex items-start gap-2 text-sm text-destructive-ink">
          <PhWarningCircle :size="18" class="mt-0.5 flex-none" /> {{ rivalError }}
        </p>
      </section>

      <div v-if="rival" class="rounded-xl border bg-card px-3">
        <CharacterCard :character="rival" size="sm" />
        <p v-if="rival.itemLevel" class="-mt-1 pb-2.5 text-[13px] text-muted-foreground tabular-nums">{{ itemLevelText(rival) }}</p>
      </div>
      <TopsCard
        v-else-if="guide && tops.cohort.value"
        :guide="guide"
        :cohort="tops.cohort.value"
        :class-name="myClass"
        :region="me.region"
        @pick="compareWith(characterKey($event))"
      />
      <Skeleton v-else-if="rivalLoading || tops.loading.value" class="h-40 rounded-xl" />
      <p v-else-if="tops.error.value" class="rounded-xl border-2 border-dashed p-3 text-sm text-muted-foreground">{{ tops.error.value }}</p>
    </aside>

    <div class="min-w-0 space-y-6">
      <div v-if="mine.error.value" role="alert" class="space-y-3 text-sm">
        <p class="flex items-center gap-2 text-destructive-ink"><PhWarningCircle :size="18" /> {{ mine.error.value }}</p>
        <Button size="sm" variant="outline" @click="mine.load()"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
      </div>
      <p v-else-if="mine.missing.value" class="text-sm text-muted-foreground">{{ t('character.strength.missing') }}</p>

      <div v-else-if="!mine.build.value" class="space-y-4" aria-busy="true">
        <p class="text-sm text-muted-foreground tabular-nums">
          {{ mine.progress.value.total ? t('character.strength.analyzing', mine.progress.value) : t('character.strength.fetching') }}
        </p>
        <Skeleton class="h-9 rounded-lg" />
        <Skeleton class="h-24 rounded-xl" />
        <Skeleton v-for="i in 3" :key="i" class="h-20 rounded-xl" />
      </div>

      <template v-else>
        <div aria-live="polite" class="empty:hidden">
          <p v-if="rival && theirs.loading.value" class="text-sm text-muted-foreground">
            {{ t('character.strength.compare.loading', { name: rival.name }) }}
          </p>
          <div v-else-if="rival && (theirs.error.value || theirs.missing.value)" class="flex flex-wrap items-center gap-3 text-sm">
            <p class="text-destructive-ink">{{ theirs.error.value ?? t('character.strength.compare.notFound') }}</p>
            <Button size="sm" variant="outline" @click="theirs.load()"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
          </div>
        </div>

        <Tabs v-model="tab" class="gap-6">
          <div class="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <TabsList class="h-11 w-full min-w-max" :aria-label="t('character.strength.tabsLabel')">
              <TabsTrigger v-for="id in TABS" :key="id" :value="id" class="px-1.5 text-[13px] sm:px-3 sm:text-sm">{{ t(`character.strength.tabs.${id}`) }}</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="summary">
            <SummaryTab
              :item-level="mine.build.value.itemLevel ?? me.itemLevel ?? null"
              :steps="steps"
              :areas="areas"
              :rival="other?.name"
              @open="tab = $event"
            />
          </TabsContent>

          <TabsContent value="gear">
            <GearTab :rows="bodyRows" :mine="me" :theirs="other?.refOf ?? null" :rival="other?.name" :shares="shares" :lines="new Map(gearLines.map((l) => [l.slotName, l]))" :totals="lineTotals(gearLines)" />
          </TabsContent>

          <TabsContent value="arcana" class="space-y-12">
            <ArcanaHand
              v-if="other"
              :title="t('character.strength.arcana.theirs', { name: other.name })"
              :cards="theirCards"
              :details="other.details"
              :shares="shares"
            />
            <ArcanaHand :title="t('character.strength.arcana.mine')" :cards="myCards" :details="mine.details.value" />
            <section v-if="arcanaLevels.length" class="space-y-3">
              <h2 class="font-display text-2xl font-semibold">{{ t('character.strength.arcana.levels') }}</h2>
              <LevelList :rows="arcanaLevels" :rival="other?.name" />
            </section>
          </TabsContent>

          <TabsContent value="daevanion">
            <DaevanionTab
              :boards="boards"
              :skill-icons="skillIcons"
              :rival="other?.name"
              :failed="mine.boardsFailed.value || theirs.boardsFailed.value"
              :node-count="tops.typical.value?.nodeCount"
              :top-count="tops.typical.value?.size"
              @retry="retryBoards"
            />
          </TabsContent>

          <TabsContent value="skills" class="space-y-8">
            <p class="text-sm text-muted-foreground">
              {{ other ? t('character.strength.skills.order') : t('character.strength.skills.alone') }}
            </p>
            <section v-for="g in skillGroups" :key="g.id" class="space-y-2">
              <h2 class="font-display text-2xl font-semibold">{{ t(`character.skillCategories.${g.id}`) }}</h2>
              <LevelList :rows="g.rows" :rival="other?.name" :notes="barNotes" />
            </section>
          </TabsContent>
        </Tabs>

        <footer class="space-y-2 text-xs text-muted-foreground">
          <p v-if="mine.failedGear.value" class="text-sm text-warning-ink">
            {{ t('character.strength.failed', { n: mine.failedGear.value }, mine.failedGear.value) }}
            <button type="button" class="underline" @click="mine.load()">{{ t('common.actions.retry') }}</button>
          </p>
          <p class="max-w-prose">{{ t('character.strength.disclaimer') }}</p>
        </footer>
      </template>
    </div>

    <Dialog v-model:open="picking">
      <DialogContent class="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle class="font-display text-2xl">{{ t('character.strength.compare.dialogTitle', { name: me.name }) }}</DialogTitle>
          <DialogDescription>{{ t('character.strength.compare.dialogHint', { className: myClass }) }}</DialogDescription>
        </DialogHeader>
        <CharacterSearch embedded>
          <template #action="{ character }">
            <Button size="sm" variant="outline" @click="compareWith(characterKey(character))">{{ t('character.strength.compare.pick') }}</Button>
          </template>
        </CharacterSearch>
      </DialogContent>
    </Dialog>
  </div>
</template>
