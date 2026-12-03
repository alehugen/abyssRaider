<script setup lang="ts">
import { PhArrowClockwise, PhArrowLeft, PhCrown, PhMagnifyingGlass, PhUsersThree, PhWarningCircle } from '@phosphor-icons/vue'
import { computed, onMounted, ref, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { Button } from '@/shared/presentation/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/presentation/ui/dialog'
import { Skeleton } from '@/shared/presentation/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/presentation/ui/tabs'
import { normalizeClassName, type Character } from '../../domain/Character'
import { strengthReport } from '../../domain/strengthReport'
import CharacterCard from '../components/CharacterCard.vue'
import CharacterSearch from '../components/CharacterSearch.vue'
import ArcanaHand from '../strength/ArcanaHand.vue'
import DaevanionTab from '../strength/DaevanionTab.vue'
import GearTab from '../strength/GearTab.vue'
import LevelList from '../strength/LevelList.vue'
import SummaryTab from '../strength/SummaryTab.vue'
import TopsCard from '../strength/TopsCard.vue'
import { useAnalysis } from '../strength/useAnalysis'
import { useGuide, type GuideMode } from '../strength/useGuide'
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

const mine = useAnalysis(() => me.value)
const { mode, guide, build: toFollow, tops, player, playerLoading, playerError, playerAnalysis } = useGuide(() => me.value)

const MODES: ReadonlyArray<{ id: GuideMode; icon: Component }> = [
  { id: 'popular', icon: PhUsersThree },
  { id: 'top3', icon: PhCrown },
  { id: 'player', icon: PhMagnifyingGlass },
]
const picking = ref(false)
function choose(id: GuideMode) {
  if (id === 'player') picking.value = true
  else follow(id === 'popular' ? undefined : id)
}
function follow(vs: string | undefined) {
  picking.value = false
  void router.replace({ query: { ...route.query, vs } })
}

const report = computed(() =>
  mine.build.value
    ? strengthReport({ build: mine.build.value, details: mine.details.value, boards: mine.boards.value }, toFollow.value)
    : null,
)
const topCount = computed(() => toFollow.value?.size ?? 0)
const myCards = computed(() =>
  report.value!.arcana.flatMap(({ mine: gear }) => (gear ? [{ gear, detail: mine.details.value.get(gear.slotName) }] : [])),
)
const cardsToFollow = computed(() =>
  report.value!.arcana.flatMap(({ theirs }) =>
    theirs
      ? [
          {
            gear: theirs.gear,
            detail: theirs,
            note: topCount.value ? t('character.strength.tops.uses', { n: theirs.count, total: topCount.value }) : undefined,
          },
        ]
      : [],
  ),
)
/** "9 de 10 usam na barra", ou só "Na barra" quando a build é de um jogador. */
const barNotes = computed(
  () =>
    new Map(
      [...(toFollow.value?.onBar ?? [])].map(([name, n]) => [
        name,
        topCount.value ? t('character.strength.skills.bar', { n, total: topCount.value }) : t('character.strength.skills.onBar'),
      ]),
    ),
)

const BACK = 'inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground'
const itemLevelText = (c: Character) => t('character.card.itemLevelN', { n: numberFormat().format(c.itemLevel ?? 0) })
const TABS = ['summary', 'gear', 'arcana', 'daevanion', 'skills'] as const
const tab = ref<(typeof TABS)[number]>('summary')

function retryBoards() {
  for (const analysis of [mine, playerAnalysis]) if (analysis.boardsFailed.value) void analysis.load()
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
        <p v-if="playerError" role="alert" class="flex items-start gap-2 text-sm text-destructive-ink">
          <PhWarningCircle :size="18" class="mt-0.5 flex-none" /> {{ playerError }}
        </p>
      </section>

      <div v-if="player" class="rounded-xl border bg-card px-3">
        <CharacterCard :character="player" size="sm" />
        <p v-if="player.itemLevel" class="-mt-1 pb-2.5 text-[13px] text-muted-foreground tabular-nums">{{ itemLevelText(player) }}</p>
      </div>
      <TopsCard
        v-else-if="guide && tops.cohort.value"
        :guide="guide"
        :cohort="tops.cohort.value"
        :class-name="myClass"
        :region="me.region"
        @pick="follow(characterKey($event))"
      />
      <Skeleton v-else-if="playerLoading || tops.loading.value" class="h-40 rounded-xl" />
      <p v-else-if="tops.error.value" class="rounded-xl border-2 border-dashed p-3 text-sm text-muted-foreground">{{ tops.error.value }}</p>
    </aside>

    <div class="min-w-0 space-y-6">
      <div v-if="mine.error.value" role="alert" class="space-y-3 text-sm">
        <p class="flex items-center gap-2 text-destructive-ink"><PhWarningCircle :size="18" /> {{ mine.error.value }}</p>
        <Button size="sm" variant="outline" @click="mine.load()"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
      </div>
      <p v-else-if="mine.missing.value" class="text-sm text-muted-foreground">{{ t('character.strength.missing') }}</p>

      <div v-else-if="!report" class="space-y-4" aria-busy="true">
        <p class="text-sm text-muted-foreground tabular-nums">
          {{ mine.progress.value.total ? t('character.strength.analyzing', mine.progress.value) : t('character.strength.fetching') }}
        </p>
        <Skeleton class="h-9 rounded-lg" />
        <Skeleton class="h-24 rounded-xl" />
        <Skeleton v-for="i in 3" :key="i" class="h-20 rounded-xl" />
      </div>

      <template v-else>
        <div aria-live="polite" class="empty:hidden">
          <p v-if="player && playerAnalysis.loading.value" class="text-sm text-muted-foreground">
            {{ t('character.strength.compare.loading', { name: player.name }) }}
          </p>
          <div
            v-else-if="player && (playerAnalysis.error.value || playerAnalysis.missing.value)"
            class="flex flex-wrap items-center gap-3 text-sm"
          >
            <p class="text-destructive-ink">{{ playerAnalysis.error.value ?? t('character.strength.compare.notFound') }}</p>
            <Button size="sm" variant="outline" @click="playerAnalysis.load()"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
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
              :item-level="mine.build.value?.itemLevel ?? me.itemLevel ?? null"
              :steps="report.steps"
              :areas="report.areas"
              :guide-name="toFollow?.name"
              @open="tab = $event"
            />
          </TabsContent>

          <TabsContent value="gear">
            <GearTab :rows="report.gear" :mine="me" :guide-name="toFollow?.name" :top-count="topCount" :totals="report.lineTotals" />
          </TabsContent>

          <TabsContent value="arcana" class="space-y-12">
            <ArcanaHand
              v-if="toFollow"
              :title="t('character.strength.arcana.theirs', { name: toFollow.name })"
              :cards="cardsToFollow"
            />
            <ArcanaHand :title="t('character.strength.arcana.mine')" :cards="myCards" />
            <section v-if="report.arcanaLevels.length" class="space-y-3">
              <h2 class="font-display text-2xl font-semibold">{{ t('character.strength.arcana.levels') }}</h2>
              <LevelList :rows="report.arcanaLevels" :guide-name="toFollow?.name" />
            </section>
          </TabsContent>

          <TabsContent value="daevanion">
            <DaevanionTab
              :boards="report.boards"
              :skill-icons="report.skillIcons"
              :guide-name="toFollow?.name"
              :failed="mine.boardsFailed.value || playerAnalysis.boardsFailed.value"
              :node-count="toFollow?.nodeCount"
              :top-count="topCount"
              @retry="retryBoards"
            />
          </TabsContent>

          <TabsContent value="skills" class="space-y-8">
            <p class="text-sm text-muted-foreground">
              {{ toFollow ? t('character.strength.skills.order') : t('character.strength.skills.alone') }}
            </p>
            <section v-for="g in report.skills" :key="g.category" class="space-y-2">
              <h2 class="font-display text-2xl font-semibold">{{ t(`character.skillCategories.${g.category}`) }}</h2>
              <LevelList :rows="g.rows" :guide-name="toFollow?.name" :notes="barNotes" />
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
            <Button size="sm" variant="outline" @click="follow(characterKey(character))">{{ t('character.strength.compare.pick') }}</Button>
          </template>
        </CharacterSearch>
      </DialogContent>
    </Dialog>
  </div>
</template>
