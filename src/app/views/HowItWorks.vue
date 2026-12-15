<script setup lang="ts">
import { PhArrowRight, PhDeviceMobile } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import type { ObservedSkill, SlotInfo, SlotSeries } from '@/contexts/arcana/domain/ArcanaCatalog'
import type { PlannedLine } from '@/contexts/arcana/domain/planArcana'
import PlanCard from '@/contexts/arcana/presentation/components/PlanCard.vue'
import type { Character } from '@/contexts/character/domain/Character'
import { slotLabel } from '@/contexts/character/domain/CharacterBuild'
import type { PathStep } from '@/contexts/character/domain/strengthPath'
import PathStepItem from '@/contexts/character/presentation/strength/PathStepItem.vue'
import CharacterCard from '@/contexts/character/presentation/components/CharacterCard.vue'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { describeNotification, type NotificationKind } from '@/contexts/notifications/domain/Notification'
import type { PartySummary } from '@/contexts/party/domain/Party'
import PartySummaryCard from '@/contexts/party/presentation/components/PartySummaryCard.vue'
import { bestSlots, formatMinutes, formatSlot, nextSlotStart } from '@/contexts/scheduling/domain/Availability'
import type { RsvpStatus } from '@/contexts/scheduling/domain/RaidEvent'
import RaidDateBadge from '@/contexts/scheduling/presentation/components/RaidDateBadge.vue'
import RsvpButtons from '@/contexts/scheduling/presentation/components/RsvpButtons.vue'
import { formatRelative, formatTime, tzLabel } from '@/contexts/scheduling/presentation/format'
import { t } from '@/shared/i18n'
import InstallIosDialog from '@/shared/presentation/pwa/InstallIosDialog.vue'
import { installAction, usePwaInstall } from '@/shared/presentation/pwa/usePwaInstall'
import { Button } from '@/shared/presentation/ui/button'

// A história usa os componentes reais do app com dados de exemplo: muda o app, muda a página.
const character: Character = {
  id: 'sample',
  name: 'Lyrandel',
  faction: 'elyos',
  className: 'Templar',
  level: 45,
  region: 'nae',
  serverId: 1101,
  serverName: 'Siel',
  combatPower: 204346,
  itemLevel: 2840,
  legionName: 'Aurora',
}

const PARTY_NAME = 'Aurora'
const party: PartySummary = {
  party: {
    id: 'sample',
    name: PARTY_NAME,
    sanctuary: {
      id: 'ludra',
      name: 'Abyssal Forge: Ludra',
      minItemLevel: 2800,
      groupSize: 10,
      imageUrl:
        'https://fizz-download.playnccdn.com/download/v2/buckets/conti-upload/files/1a1a3b9ac4e-b936c323-6cbb-4357-9c39-9367df642465',
    },
    leaderId: 'sample',
    leaderCharacterLinkId: 'sample',
    region: 'nae',
    faction: 'elyos',
    createdAt: new Date(),
  },
  leaderCharacterName: 'Seraphine',
  leaderClassName: 'Cleric',
  acceptedCount: 5,
  myStatus: 'accepted',
}

/** Quarta-feira, em minutos do dia. O horário em comum sai da mesma conta do app. */
const WEDNESDAY = 3
const AXIS = { start: 18 * 60, end: 24 * 60 }
const people = [
  { name: 'Lyrandel', className: 'Templar', start: 19 * 60, end: 24 * 60 },
  { name: 'Seraphine', className: 'Cleric', start: 20 * 60, end: 24 * 60 },
  { name: 'Tharion', className: 'Sorcerer', start: 18 * 60, end: 23 * 60 },
  { name: 'Maelis', className: 'Ranger', start: 21 * 60, end: 24 * 60 },
  { name: 'Orvane', className: 'Chanter', start: 19 * 60, end: 23 * 60 },
]
const common = bestSlots(
  people.map((p) => [{ weekday: WEDNESDAY, start: p.start, end: p.end }]),
  { minPeople: people.length },
)[0]!
const span = (r: { start: number; end: number }) => ({
  left: `${((r.start - AXIS.start) / (AXIS.end - AXIS.start)) * 100}%`,
  width: `${((r.end - r.start) / (AXIS.end - AXIS.start)) * 100}%`,
})

const raidAt = nextSlotStart(common)
const rsvp = ref<RsvpStatus | null>(null)
const counts = computed(() => ({
  going: 3 + Number(rsvp.value === 'going'),
  maybe: Number(rsvp.value === 'maybe'),
  declined: Number(rsvp.value === 'declined'),
  pending: 1 + Number(!rsvp.value),
}))

const ALERTS: NotificationKind[] = ['raid_reminder', 'raid_scheduled', 'invite_received']
const alerts = computed(() =>
  ALERTS.map((kind, id) =>
    describeNotification({
      id,
      kind,
      partyId: null,
      data: { party_name: PARTY_NAME, leader_name: 'Seraphine', character_name: 'Lyrandel', starts_at: raidAt.toISOString() },
      createdAt: raidAt,
      readAt: null,
    }),
  ),
)

// Fora da raid: os mesmos textos e componentes do Caminho de Fortalecimento e do Simulador de arcanas.
const GAME_ICONS = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/'
const slot = (name: string) => slotLabel(name).toLowerCase()
const strengthSteps = computed<PathStep[]>(() => [
  {
    id: 'enchant',
    kind: 'enchant',
    title: t('character.path.enchantTitle', { name: slot('MainHand'), from: 12, to: 15 }),
    reason: t('character.path.enchantReason', { slot: slotLabel('MainHand'), n: 3 }, 3),
    impact: 'high',
    progress: { current: 12, max: 15 },
    gear: { slotName: 'MainHand', name: '', grade: 'Legend', icon: `${GAME_ICONS}Icon_WP_ST_0067_T05.png` },
    score: 0,
  },
  {
    id: 'stones',
    kind: 'stones',
    title: t('character.path.stonesTitle', { n: 1, name: slot('Helmet') }, 1),
    reason: t('character.path.stonesReason', { slot: slotLabel('Helmet'), n: 1, total: 3 }, 1),
    impact: 'medium',
    progress: { current: 2, max: 3 },
    gear: { slotName: 'Helmet', name: '', grade: 'Legend', icon: `${GAME_ICONS}Icon_GM_0040_T04_Helmet.png` },
    score: 0,
  },
  {
    id: 'exceed',
    kind: 'exceed',
    title: t('character.path.exceedTitle', { name: slot('Gloves'), max: 15, from: 2, to: 3 }),
    reason: t('character.path.exceedReason', { slot: slotLabel('Gloves'), max: 15, maxExceed: 5 }),
    impact: 'low',
    progress: { current: 2, max: 5 },
    gear: { slotName: 'Gloves', name: '', grade: 'Legend', icon: `${GAME_ICONS}Icon_GM_0019_T04_Gloves.png` },
    score: 0,
  },
])

// Skills do Chanter, com os ícones do jogo.
const arcanaSkills = new Map<number, ObservedSkill>(
  (
    [
      [1, 'Onslaught', '001'],
      [2, 'Incandescent Blow', '004'],
      [3, 'Rushing Smash', '009'],
      [4, 'Wave Blow', '008'],
      [5, 'Recuperation', '013'],
    ] as const
  ).map(([id, name, icon]) => [id, { id, name, icon: `${GAME_ICONS}ICON_CH_SKILL_${icon}.png`, kind: 'active' }]),
)
/** Metas do exemplo: Onslaught e Incandescent Blow (em destaque nas linhas). */
const goalIds = new Set([1, 2])
const card = (slot: string, label: string, art: string, cardName: string, lines: PlannedLine[]) => ({
  info: { slot, label, pool: [], series: [] } satisfies SlotInfo,
  series: { setId: slot, cardName, icon: `${GAME_ICONS}Icon_Arcana_Card_${art}.png` } satisfies SlotSeries,
  lines,
})
const arcanaCards = computed(() => [
  card('Arcana1', t('app.home.how.tools.arcana.chalice'), 'Grail_u_DefenceSet2', 'Chalice of Magic', [
    { skillId: 1, level: 4 },
    { skillId: 2, level: 3 },
    { skillId: 4, level: 1 },
    { skillId: 3, level: 1 },
  ]),
  card('Arcana2', t('app.home.how.tools.arcana.parchment'), 'Parchment_u_DefenceSet2', 'Parchment of Magic', [
    { skillId: 1, level: 4 },
    { skillId: 2, level: 4 },
    { skillId: 5, level: 1 },
  ]),
  card('Arcana3', t('app.home.how.tools.arcana.compass'), 'Compass_u_DefenceSet2', 'Compass of Magic', [
    { skillId: 3, level: 4 },
    { skillId: 4, level: 3 },
    { skillId: 5, level: 2 },
  ]),
])

const install = installAction(usePwaInstall())
const iosHelp = ref(false)
async function installApp() {
  if ((await install.run()) === 'manual') iosHelp.value = true
}

const STEP = 'grid items-center gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-14'
const TITLE = 'font-display text-2xl leading-tight font-semibold text-balance sm:text-3xl'
const TEXT = 'mt-3 max-w-prose text-muted-foreground'
const LINK =
  'mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-md font-semibold text-primary-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
</script>

<template>
  <!-- Faixa de ponta a ponta, opaca: o vídeo do topo fica só no topo. -->
  <section
    id="como-funciona"
    aria-labelledby="how-title"
    class="relative isolate -mb-6 before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:border-t before:border-border before:bg-background sm:-mb-8"
  >
    <div class="mx-auto max-w-5xl py-16 sm:py-24">
      <h2 id="how-title" class="font-display text-4xl leading-tight font-bold text-balance sm:text-5xl">
        {{ t('app.home.how.title') }}
      </h2>
      <p class="mt-3 text-sm text-muted-foreground">{{ t('app.home.how.sample') }}</p>

      <!-- `inert`: as amostras são ilustração; só a resposta de presença funciona. -->
      <ol class="mt-14 space-y-20 sm:space-y-28">
        <li :class="STEP">
          <div>
            <h3 :class="TITLE">1. {{ t('app.home.how.character.title') }}</h3>
            <p :class="TEXT">{{ t('app.home.how.character.text') }}</p>
          </div>
          <div inert><CharacterCard :character="character" /></div>
        </li>

        <li :class="STEP">
          <div>
            <h3 :class="TITLE">2. {{ t('app.home.how.party.title') }}</h3>
            <p :class="TEXT">{{ t('app.home.how.party.text') }}</p>
          </div>
          <div inert><PartySummaryCard :item="party" /></div>
        </li>

        <!-- O cruzamento de horários é o que o app faz de diferente: ocupa a largura toda. -->
        <li>
          <h3 :class="TITLE">3. {{ t('app.home.how.time.title') }}</h3>
          <p :class="TEXT">{{ t('app.home.how.time.text') }}</p>
          <div inert class="mt-8 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 sm:gap-x-6">
            <div class="space-y-2 pt-8">
              <p v-for="p in people" :key="p.name" class="flex h-10 items-center gap-2 text-sm font-medium">
                <ClassIcon :class-name="p.className" size="sm" /> {{ p.name }}
              </p>
            </div>
            <div class="relative pt-8">
              <span
                v-for="h in 6"
                :key="h"
                class="absolute top-0 text-xs text-muted-foreground tabular-nums"
                :style="{ left: `${((h - 1) / 6) * 100}%` }"
              >
                {{ formatMinutes(AXIS.start + (h - 1) * 60) }}
              </span>
              <div class="absolute top-6 bottom-0 rounded-lg border-2 border-primary bg-primary/15" :style="span(common)" />
              <div class="space-y-2">
                <div v-for="p in people" :key="p.name" class="relative h-10">
                  <div class="absolute inset-y-2 rounded-md bg-primary/45" :style="span(p)" />
                </div>
              </div>
            </div>
          </div>
          <p class="mt-5 font-display text-xl font-semibold text-primary-ink">
            {{ t('app.home.how.time.best', { slot: formatSlot(common) }) }}
          </p>
        </li>

        <li :class="STEP">
          <div>
            <h3 :class="TITLE">4. {{ t('app.home.how.agenda.title') }}</h3>
            <p :class="TEXT">{{ t('app.home.how.agenda.text') }}</p>
          </div>
          <div class="space-y-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
            <div class="flex items-start gap-4">
              <RaidDateBadge :date="raidAt" />
              <div class="min-w-0">
                <p class="flex flex-wrap items-baseline gap-x-2">
                  <span class="font-display text-xl font-semibold tabular-nums">{{ formatTime(raidAt) }}</span>
                  <span class="text-xs text-muted-foreground">{{ tzLabel() }}</span>
                  <span class="text-sm text-muted-foreground">{{ formatRelative(raidAt) }}</span>
                </p>
                <p class="mt-1 flex flex-wrap gap-x-4 text-[13px] text-muted-foreground" aria-live="polite">
                  <span><b class="text-success-ink">{{ counts.going }}</b> {{ t('scheduling.schedule.counts.going') }}</span>
                  <span><b class="text-warning-ink">{{ counts.maybe }}</b> {{ t('scheduling.schedule.counts.maybe') }}</span>
                  <span><b class="text-destructive-ink">{{ counts.declined }}</b> {{ t('scheduling.schedule.counts.declined') }}</span>
                  <span>{{ t('scheduling.schedule.counts.pending', { n: counts.pending }) }}</span>
                </p>
              </div>
            </div>
            <RsvpButtons class="w-full sm:w-auto" :status="rsvp" @respond="rsvp = $event" />
          </div>
        </li>

        <li :class="STEP">
          <div>
            <h3 :class="TITLE">5. {{ t('app.home.how.alerts.title') }}</h3>
            <p :class="TEXT">{{ t('app.home.how.alerts.text') }}</p>
            <p :class="TEXT">{{ t('app.home.how.alerts.extra') }}</p>
            <Button v-if="install.visible.value" variant="outline" class="mt-5 h-11" data-action="install" @click="installApp">
              <PhDeviceMobile /> {{ t('app.pwa.install.menu') }}
            </Button>
          </div>
          <!-- Tela bloqueada de um celular, com o texto que o app manda de verdade. -->
          <ul
            inert
            class="mx-auto w-full max-w-80 space-y-2 rounded-t-[2.5rem] border-x-8 border-t-8 border-foreground/80 bg-muted px-3 pt-12 pb-6 mask-b-from-85%"
          >
            <li v-for="a in alerts" :key="a.title" class="flex gap-3 rounded-2xl bg-card p-3 text-left shadow-card">
              <img :src="'/pwa-64x64.png'" alt="" width="36" height="36" class="size-9 flex-none rounded-lg" />
              <div class="min-w-0">
                <p class="text-sm leading-snug font-semibold">{{ a.title }}</p>
                <p class="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{{ a.body }}</p>
              </div>
            </li>
          </ul>
        </li>
      </ol>

      <!-- Fora da raid: as ferramentas do personagem, no mesmo ritmo dos passos. -->
      <div id="ferramentas" class="mt-24 sm:mt-32">
        <p class="text-sm font-semibold tracking-wider text-primary-ink uppercase">{{ t('app.home.how.tools.eyebrow') }}</p>
        <h2 class="mt-2 font-display text-4xl leading-tight font-bold text-balance sm:text-5xl">{{ t('app.home.how.tools.title') }}</h2>

        <div class="mt-14 space-y-20 sm:space-y-28">
          <section :class="STEP">
            <div>
              <h3 :class="TITLE">{{ t('app.home.how.tools.strength.title') }}</h3>
              <p :class="TEXT">{{ t('app.home.how.tools.strength.text') }}</p>
              <RouterLink to="/me" :class="LINK">{{ t('app.home.how.tools.strength.link') }} <PhArrowRight aria-hidden="true" /></RouterLink>
            </div>
            <div inert class="rounded-2xl border bg-card p-4 shadow-card sm:p-5">
              <p class="mb-3 text-sm font-semibold text-muted-foreground">{{ t('character.strength.startHere') }}</p>
              <ol class="space-y-2">
                <PathStepItem v-for="(s, i) in strengthSteps" :key="s.id" :step="s" :index="i" />
              </ol>
            </div>
          </section>

          <!-- Invertida no computador: a amostra à esquerda. -->
          <section class="grid items-center gap-6 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:gap-14">
            <div>
              <h3 :class="TITLE">{{ t('app.home.how.tools.arcana.title') }}</h3>
              <p :class="TEXT">{{ t('app.home.how.tools.arcana.text') }}</p>
              <RouterLink to="/arcanas" :class="LINK">{{ t('app.home.how.tools.arcana.link') }} <PhArrowRight aria-hidden="true" /></RouterLink>
            </div>
            <!-- Três cartas no computador; duas no celular, para as linhas caberem. -->
            <div inert class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:order-first">
              <PlanCard
                v-for="(c, i) in arcanaCards"
                :key="c.info.slot"
                :class="i === 2 && 'max-sm:hidden'"
                :info="c.info"
                :series="c.series"
                :enchant="5"
                :lines="c.lines"
                :skills="arcanaSkills"
                :targets="goalIds"
              />
            </div>
          </section>
        </div>
      </div>

      <div v-if="$slots.default" class="mt-20 flex flex-col items-start gap-5 border-t pt-10 sm:flex-row sm:items-center sm:justify-between">
        <p class="font-display text-2xl font-semibold text-balance">{{ t('app.home.how.cta') }}</p>
        <slot />
      </div>
    </div>
    <InstallIosDialog v-model:open="iosHelp" />
  </section>
</template>
