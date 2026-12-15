<script setup lang="ts">
import { PhArrowClockwise, PhArrowLeft, PhCheckCircle, PhCircleNotch, PhCopy, PhFilePdf, PhFloppyDisk, PhWarningCircle, PhX } from '@phosphor-icons/vue'
import { useEventListener } from '@vueuse/core'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { CHARACTER_CLASSES } from '@/contexts/character/domain/Character'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { useCharactersStore } from '@/contexts/character/presentation/useCharactersStore'
import { t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import { Button } from '@/shared/presentation/ui/button'
import { Input } from '@/shared/presentation/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/presentation/ui/select'
import { Skeleton } from '@/shared/presentation/ui/skeleton'
import { activeSets } from '../../domain/ArcanaCatalog'
import { NAME_MAX, type ArcanaSimulation, type SimulationDraft } from '../../domain/ArcanaSimulation'
import { maxFromArcana, planArcana, type CardSlot } from '../../domain/planArcana'
import { exportPdf, pdfFileName } from '../../infrastructure/exportPdf'
import ArcanaPdfSheet from '../components/ArcanaPdfSheet.vue'
import PlanCard from '../components/PlanCard.vue'
import SkillGoal from '../components/SkillGoal.vue'
import { useArcanaStore } from '../useArcanaStore'
import { useClassCatalog } from '../useClassCatalog'

const props = defineProps<{ id?: string }>()
const router = useRouter()
const arcana = useArcanaStore()
const characters = useCharactersStore()

// ---- simulação sendo editada
const simId = ref<string | null>(props.id ?? null)
const name = ref('')
const className = ref('')
const enchant = ref(5)
const targets = ref<Record<number, number>>({})
const series = ref<Record<string, string>>({})

const draft = computed<SimulationDraft>(() => ({
  name: name.value,
  className: className.value,
  setup: { enchant: enchant.value, targets: targets.value, series: series.value },
}))
const savedState = ref('')
const snapshot = () => JSON.stringify(draft.value)
const dirty = computed(() => savedState.value !== snapshot())

const opening = ref(!!props.id)
const openError = ref<string | null>(null)
const notFound = ref(false)

function apply(sim: ArcanaSimulation) {
  simId.value = sim.id
  name.value = sim.name
  className.value = sim.className
  enchant.value = sim.setup.enchant
  targets.value = { ...sim.setup.targets }
  series.value = { ...sim.setup.series }
}

async function open() {
  if (!props.id) {
    if (!characters.loaded) await characters.load()
    className.value = characters.items[0]?.character.className ?? ''
    name.value = className.value
    savedState.value = snapshot()
    return
  }
  opening.value = true
  openError.value = null
  try {
    const sim = await arcana.get(props.id)
    if (sim) apply(sim)
    else notFound.value = true
    savedState.value = snapshot()
  } catch (e) {
    openError.value = errorMessage(e)
  } finally {
    opening.value = false
  }
}
onMounted(open)

// Nome vazio ganha o nome da classe escolhida (dá para trocar depois).
watch(className, (cls) => {
  if (!name.value.trim()) name.value = cls
})

// ---- catálogo da classe (cartas dos tops)
const { catalog, loading: catalogLoading, error: catalogError, reload: loadCatalog } = useClassCatalog(className)

// O nível da carta não passa do que a carta permite.
watch(catalog, (c) => {
  if (c && enchant.value > c.rules.enchant) enchant.value = c.rules.enchant
})

const rules = computed(() => catalog.value && { ...catalog.value.rules, enchant: enchant.value })
const cardSlots = computed<CardSlot[]>(() => catalog.value?.slots.map((s) => ({ slot: s.slot, pool: s.pool })) ?? [])
const skillById = computed(() => new Map(catalog.value?.skills.map((s) => [s.id, s]) ?? []))
const maxOf = computed(
  () => new Map(catalog.value?.skills.map((s) => [s.id, rules.value ? maxFromArcana(s.id, cardSlots.value, rules.value) : 0]) ?? []),
)
const groups = computed(() => {
  const skills = catalog.value?.skills ?? []
  return (['active', 'passive'] as const)
    .map((kind) => ({ kind, skills: skills.filter((s) => s.kind === kind) }))
    .filter((g) => g.skills.length)
})

/** Metas das skills que o catálogo conhece (uma skill que saiu num patch fica salva, mas fora da conta). */
const goalMap = computed(
  () =>
    new Map(
      Object.entries(targets.value)
        .map(([id, level]) => [Number(id), level] as const)
        .filter(([id, level]) => level > 0 && skillById.value.has(id)),
    ),
)
const goalIds = computed(() => new Set(goalMap.value.keys()))
const plan = computed(() => (rules.value ? planArcana(cardSlots.value, rules.value, goalMap.value) : null))
const missing = computed(() =>
  [...(plan.value?.missing ?? [])].map(([id, n]) => ({ id, n, name: skillById.value.get(id)?.name ?? String(id) })),
)

function setGoal(id: number, level: number) {
  const next = { ...targets.value }
  if (level > 0) next[id] = level
  else delete next[id]
  targets.value = next
}

// ---- séries e conjuntos
const seriesOptions = (slot: string) => catalog.value?.slots.find((s) => s.slot === slot)?.series ?? []
/** Série de cada espaço: a escolhida ou, sem escolha (ou uma que saiu do catálogo), a primeira. */
const chosenSeries = computed(
  () =>
    new Map(
      (catalog.value?.slots ?? []).map((s) => [s.slot, s.series.find((o) => o.setId === series.value[s.slot]) ?? s.series[0]] as const),
    ),
)
const seriesOf = (slot: string) => chosenSeries.value.get(slot)
function switchSeries(slot: string) {
  const options = seriesOptions(slot)
  const i = options.findIndex((o) => o.setId === seriesOf(slot)?.setId)
  const next = options[(i + 1) % options.length]
  if (next) series.value = { ...series.value, [slot]: next.setId }
}
const sets = computed(() => {
  if (!catalog.value) return []
  const chosen = Object.fromEntries([...chosenSeries.value].flatMap(([slot, s]) => (s ? [[slot, s.setId]] : [])))
  return activeSets(chosen, catalog.value.sets)
})

// ---- salvar
const saving = ref(false)
const saveError = ref<string | null>(null)
const justSaved = ref(false)
watch(dirty, (d) => d && (justSaved.value = false))

async function save(asNew = false) {
  saving.value = true
  saveError.value = null
  try {
    const sim = await arcana.save(asNew ? null : simId.value, draft.value)
    apply(sim)
    savedState.value = snapshot()
    justSaved.value = true
    if (sim.id !== props.id) await router.replace({ name: 'arcana-simulation', params: { id: sim.id } })
  } catch (e) {
    saveError.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}

// ---- exportar PDF: a folha só existe enquanto o PDF é gerado
const exporting = ref(false)
const exportError = ref<string | null>(null)
const sheet = useTemplateRef<InstanceType<typeof ArcanaPdfSheet>>('sheet')
const pdfGoals = computed(() =>
  [...goalMap.value].map(([id, target]) => ({ skill: skillById.value.get(id)!, target, reached: plan.value?.levels.get(id) ?? 0 })),
)
const pdfCards = computed(() =>
  (plan.value?.cards ?? []).map((card, i) => ({ info: catalog.value!.slots[i]!, series: seriesOf(card.slot), lines: card.lines })),
)

async function exportToPdf() {
  exporting.value = true
  exportError.value = null
  try {
    await nextTick()
    await exportPdf(sheet.value!.$el as HTMLElement, pdfFileName(name.value || className.value))
  } catch (e) {
    console.error(e)
    exportError.value = t('arcana.planner.exportFailed')
  } finally {
    exporting.value = false
  }
}

onBeforeRouteLeave(async () => {
  if (!dirty.value || notFound.value) return true
  return confirm({
    title: t('arcana.planner.leaveTitle'),
    description: t('arcana.planner.leaveDescription'),
    confirmText: t('arcana.planner.leaveConfirm'),
    destructive: true,
  })
})
useEventListener(window, 'beforeunload', (e: BeforeUnloadEvent) => {
  if (dirty.value) e.preventDefault()
})

const enchantModel = computed({
  get: () => String(enchant.value),
  set: (v: string) => (enchant.value = Number(v)),
})
const enchantOptions = computed(() => Array.from({ length: (catalog.value?.rules.enchant ?? 5) + 1 }, (_, n) => n))
</script>

<template>
  <div class="space-y-8">
    <div>
      <Button variant="ghost" size="sm" class="-ml-2 text-muted-foreground" as-child>
        <RouterLink :to="{ name: 'arcana' }"><PhArrowLeft /> {{ t('arcana.planner.back') }}</RouterLink>
      </Button>
      <h1 class="mt-1 font-display text-4xl leading-none font-bold break-words">
        {{ simId ? name || t('arcana.list.title') : t('arcana.planner.newTitle') }}
      </h1>
    </div>

    <div v-if="opening" class="space-y-3">
      <Skeleton class="h-24 rounded-2xl" />
      <Skeleton class="h-64 rounded-2xl" />
    </div>

    <div v-else-if="openError" role="alert" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive-ink">
      <span class="flex items-center gap-2"><PhWarningCircle :size="18" /> {{ openError }}</span>
      <Button size="sm" variant="outline" @click="open()"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
    </div>

    <p v-else-if="notFound" class="max-w-prose text-muted-foreground">{{ t('arcana.planner.notFound') }}</p>

    <template v-else>
      <form class="grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:grid-cols-2 sm:p-5 lg:grid-cols-[2fr_1.5fr_1fr]" @submit.prevent="save()">
        <div class="space-y-1.5">
          <label for="arcana-name" class="text-sm font-medium">{{ t('arcana.planner.name') }}</label>
          <Input id="arcana-name" v-model="name" :maxlength="NAME_MAX" :placeholder="t('arcana.planner.namePlaceholder')" class="h-11" />
        </div>
        <div class="space-y-1.5">
          <span id="arcana-class-label" class="text-sm font-medium">{{ t('arcana.planner.className') }}</span>
          <Select v-model="className">
            <SelectTrigger class="h-11! w-full" aria-labelledby="arcana-class-label">
              <SelectValue :placeholder="t('arcana.planner.classPlaceholder')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="c in CHARACTER_CLASSES" :key="c" :value="c">
                <ClassIcon :class-name="c" size="sm" /> {{ c }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="space-y-1.5">
          <span id="arcana-enchant-label" class="text-sm font-medium">{{ t('arcana.planner.enchant') }}</span>
          <Select v-model="enchantModel">
            <SelectTrigger class="h-11! w-full" aria-labelledby="arcana-enchant-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="n in enchantOptions" :key="n" :value="String(n)">{{ t('arcana.planner.enchantOption', { n }) }}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 sm:col-span-full">
          <Button type="submit" class="h-11" :disabled="saving || (!!simId && !dirty)">
            <PhFloppyDisk /> {{ t('arcana.planner.save') }}
          </Button>
          <Button v-if="simId" type="button" variant="outline" class="h-11" :disabled="saving" @click="save(true)">
            <PhCopy /> {{ t('arcana.planner.saveAsNew') }}
          </Button>
          <Button
            v-if="plan"
            type="button"
            variant="outline"
            class="h-11"
            data-action="export-pdf"
            :disabled="exporting"
            @click="exportToPdf()"
          >
            <PhCircleNotch v-if="exporting" class="animate-spin" />
            <PhFilePdf v-else />
            {{ t('arcana.planner.exportPdf') }}
          </Button>
          <p aria-live="polite" class="text-sm">
            <span v-if="saveError" class="flex items-center gap-1.5 text-destructive-ink"><PhWarningCircle :size="18" /> {{ saveError }}</span>
            <span v-else-if="exportError" class="flex items-center gap-1.5 text-destructive-ink"><PhWarningCircle :size="18" /> {{ exportError }}</span>
            <span v-else-if="justSaved" class="flex items-center gap-1.5 text-success-ink"><PhCheckCircle :size="18" /> {{ t('arcana.planner.saved') }}</span>
          </p>
        </div>
      </form>

      <p v-if="!className" class="max-w-prose text-muted-foreground">{{ t('arcana.planner.pickClass') }}</p>

      <div v-else-if="catalogLoading" class="space-y-3">
        <Skeleton class="h-6 w-64" />
        <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton v-for="i in 6" :key="i" class="h-16 rounded-xl" />
        </div>
      </div>

      <div v-else-if="catalogError" role="alert" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive-ink">
        <span class="flex items-center gap-2"><PhWarningCircle :size="18" /> {{ catalogError }}</span>
        <Button size="sm" variant="outline" @click="loadCatalog()"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
      </div>

      <p v-else-if="!catalog" class="max-w-prose text-muted-foreground">{{ t('arcana.planner.noData', { name: className }) }}</p>

      <template v-else>
        <section aria-labelledby="goals-title" class="space-y-4">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="goals-title" class="font-display text-2xl font-semibold">{{ t('arcana.planner.goalsTitle') }}</h2>
              <p class="text-sm text-muted-foreground">{{ t('arcana.planner.goalsHint') }}</p>
            </div>
            <Button v-if="goalMap.size" variant="ghost" size="sm" @click="targets = {}"><PhX /> {{ t('arcana.planner.clear') }}</Button>
          </div>
          <div v-for="g in groups" :key="g.kind" class="space-y-2">
            <h3 class="text-sm font-semibold text-muted-foreground">{{ t(`arcana.planner.${g.kind}`) }}</h3>
            <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <SkillGoal
                v-for="s in g.skills"
                :key="s.id"
                :skill="s"
                :max="maxOf.get(s.id) ?? 0"
                :model-value="targets[s.id] ?? 0"
                @update:model-value="setGoal(s.id, $event)"
              />
            </div>
          </div>
        </section>

        <section v-if="plan" aria-labelledby="cards-title" class="space-y-4">
          <div>
            <h2 id="cards-title" class="font-display text-2xl font-semibold">{{ t('arcana.planner.cardsTitle') }}</h2>
            <p class="max-w-prose text-sm text-muted-foreground">
              {{ t('arcana.planner.cardsHint', { lines: catalog.rules.lines, cap: catalog.rules.maxLineLevel }) }}
            </p>
          </div>
          <div aria-live="polite" class="text-sm">
            <p v-if="!goalMap.size" class="text-muted-foreground">{{ t('arcana.planner.noGoals') }}</p>
            <p v-else-if="!missing.length" class="flex items-center gap-1.5 font-medium text-success-ink">
              <PhCheckCircle :size="18" /> {{ t('arcana.planner.allMet') }}
            </p>
            <ul v-else class="space-y-1 text-warning-ink">
              <li v-for="m in missing" :key="m.id" class="flex items-start gap-1.5">
                <PhWarningCircle :size="18" class="mt-px flex-none" /> {{ t('arcana.planner.missing', { n: m.n, name: m.name }, m.n) }}
              </li>
            </ul>
          </div>
          <div class="grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <PlanCard
              v-for="(card, i) in plan.cards"
              :key="card.slot"
              :info="catalog.slots[i]!"
              :series="seriesOf(card.slot)"
              :enchant="enchant"
              :max-level="catalog.rules.maxLineLevel"
              :lines="card.lines"
              :skills="skillById"
              :targets="goalIds"
              @switch="switchSeries(card.slot)"
            />
          </div>
        </section>

        <ArcanaPdfSheet
          v-if="exporting && plan"
          ref="sheet"
          :title="name || className"
          :class-name="className"
          :enchant="enchant"
          :goals="pdfGoals"
          :cards="pdfCards"
          :skills="skillById"
          :sets="sets"
        />

        <section v-if="sets.length" aria-labelledby="sets-title" class="space-y-3">
          <div>
            <h2 id="sets-title" class="font-display text-2xl font-semibold">{{ t('arcana.planner.setsTitle') }}</h2>
            <p class="text-sm text-muted-foreground">{{ t('arcana.planner.setsHint') }}</p>
          </div>
          <dl class="flex flex-wrap gap-x-10 gap-y-3 text-sm">
            <div v-for="s in sets" :key="s.setId" class="max-w-md">
              <dt class="font-medium">{{ t('arcana.planner.setPieces', { name: s.name, n: s.pieces }, s.pieces) }}</dt>
              <dd
                v-for="b in s.bonuses"
                :key="b.pieces"
                :class="['mt-0.5', b.active ? 'text-success-ink' : 'text-muted-foreground']"
              >
                {{ t('arcana.planner.bonus', { n: b.pieces, effect: b.effects.join(', ') }) }}
              </dd>
            </div>
          </dl>
        </section>
      </template>
    </template>
  </div>
</template>
