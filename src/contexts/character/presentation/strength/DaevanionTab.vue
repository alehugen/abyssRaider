<script setup lang="ts">
import { PhArrowClockwise } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { t } from '@/shared/i18n'
import { numberFormat } from '@/shared/i18n/format'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import { countStatus, effectTotals, openingOrder, type ComparedNode, type EffectTotal, type NodeStatus } from '../../domain/DaevanionBoard'
import DaevanionBoard from './DaevanionBoard.vue'

const props = defineProps<{
  boards: ReadonlyArray<{ id: number; name: string; nodes: readonly ComparedNode[] }>
  skillIcons: ReadonlyMap<string, string>
  /** Nome do jogador da comparação. */
  rival?: string
  failed: boolean
  /** Nos tops: quantos abrem cada nó. */
  nodeCount?: ReadonlyMap<number, number>
  topCount?: number
}>()
const emit = defineEmits<{ retry: [] }>()

const boardId = ref<number | null>(null)
const board = computed(() => props.boards.find((b) => b.id === boardId.value) ?? props.boards[0])

const selectedId = ref<number | null>(null)
const selected = computed(() => board.value?.nodes.find((n) => n.id === selectedId.value))
const order = computed(() => openingOrder(board.value?.nodes ?? [], props.nodeCount))
/** Efeito escolhido na lista: só os nós dele ficam acesos. */
const effectKey = ref<string | null>(null)
watch([() => board.value?.id, () => props.rival], () => {
  selectedId.value = null
  effectKey.value = null
})

const lists = computed(() => {
  const nodes = board.value?.nodes ?? []
  const group = (status: NodeStatus, title: string) => ({
    status,
    title,
    effects: effectTotals(nodes.filter((n) => n.status === status)),
  })
  const groups = props.rival
    ? [
        group('missing', t('character.strength.daevanion.toMatch', { name: props.rival })),
        group('extra', t('character.strength.daevanion.onlyYou')),
      ]
    : [group('open', t('character.strength.daevanion.openEffects'))]
  return groups.filter((g) => g.effects.length)
})
const keyOf = (status: NodeStatus, e: EffectTotal) => `${status}:${e.name}${e.unit}`
const highlighted = computed(() => {
  for (const g of lists.value) {
    const e = g.effects.find((x) => keyOf(g.status, x) === effectKey.value)
    if (e) return new Set(e.nodeIds)
  }
  return null
})

const LEGEND: Record<NodeStatus, string> = {
  open: 'border-primary bg-primary/20',
  missing: 'border-dashed border-highlight bg-highlight/25',
  extra: 'border-dotted border-primary bg-primary/10',
  closed: 'border-white/15',
}
const legend = computed(() =>
  (props.rival ? (['open', 'missing', 'extra', 'closed'] as const) : (['open', 'closed'] as const)).map((status) => ({
    status,
    count: countStatus(board.value?.nodes ?? [], status),
  })),
)
const statusLabel = (status: NodeStatus) => t(`character.strength.daevanion.status.${status}`, { name: props.rival ?? '' })
const mineOpen = (nodes: readonly ComparedNode[]) => countStatus(nodes, 'open') + countStatus(nodes, 'extra')
</script>

<template>
  <div v-if="failed" role="alert" class="space-y-3 text-sm">
    <p class="text-destructive-ink">{{ t('character.strength.daevanion.failed') }}</p>
    <Button size="sm" variant="outline" @click="emit('retry')"><PhArrowClockwise /> {{ t('common.actions.retry') }}</Button>
  </div>
  <p v-else-if="!board" class="text-sm text-muted-foreground">{{ t('character.strength.daevanion.none') }}</p>

  <div v-else class="space-y-5">
    <div
      role="group"
      :aria-label="t('character.strength.daevanion.boards')"
      class="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1 lg:grid lg:grid-cols-6"
    >
      <button
        v-for="b in boards"
        :key="b.id"
        type="button"
        :aria-pressed="b.id === board.id"
        class="min-w-28 flex-none rounded-xl border bg-card px-3 py-2 lg:min-w-0 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:border-primary aria-pressed:bg-primary/10 sm:flex-1"
        @click="boardId = b.id"
      >
        <span class="block font-display text-lg leading-tight font-semibold">{{ b.name }}</span>
        <span class="mt-0.5 flex items-baseline justify-between gap-2 text-sm text-muted-foreground tabular-nums">
          {{ mineOpen(b.nodes) }}/{{ b.nodes.length - 1 }}
          <b v-if="countStatus(b.nodes, 'missing')" class="text-highlight-ink">+{{ countStatus(b.nodes, 'missing') }}</b>
        </span>
      </button>
    </div>

    <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_16rem]">
      <div class="min-w-0 space-y-3">
        <DaevanionBoard
          :key="board.id"
          v-model:selected="selectedId"
          :nodes="board.nodes"
          :label="t('character.strength.daevanion.board', { name: board.name })"
          :skill-icons="skillIcons"
          :highlighted="highlighted"
          :rival="rival"
          :order="order"
        />
        <!-- Altura fixa: passar o mouse pelos nós não empurra a página. -->
        <p class="flex min-h-16 items-center gap-3 rounded-xl border bg-card px-4 py-2 text-sm">
          <template v-if="selected">
            <b class="min-w-0 flex-1">{{ selected.effects.join(', ') || t('character.strength.daevanion.start') }}</b>
            <span v-if="selected.kind !== 'start'" class="text-right text-muted-foreground">
              {{ statusLabel(selected.status) }}
              <template v-if="topCount">
                <br />{{ t('character.strength.tops.opens', { n: nodeCount?.get(selected.id) ?? 0, total: topCount }) }}
              </template>
            </span>
          </template>
          <span v-else class="text-muted-foreground">{{ t('character.strength.daevanion.hint') }}</span>
        </p>
        <ul class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <li v-for="l in legend" :key="l.status" class="flex items-center gap-2">
            <span class="grid size-6 place-items-center rounded-md bg-icon-well" aria-hidden="true">
              <span :class="cn('size-4 rounded border-2', LEGEND[l.status])" />
            </span>
            {{ statusLabel(l.status) }} <b class="tabular-nums">{{ l.count }}</b>
          </li>
        </ul>
      </div>

      <div class="space-y-6 sm:max-xl:grid sm:max-xl:grid-cols-2 sm:max-xl:gap-8 sm:max-xl:space-y-0">
        <p v-if="rival && !lists.length" class="text-sm text-success-ink">{{ t('character.strength.daevanion.same') }}</p>
        <section v-for="g in lists" :key="g.status">
          <h2 class="font-display text-xl font-semibold">{{ g.title }}</h2>
          <p v-if="g === lists[0]" class="mt-0.5 text-xs text-muted-foreground">{{ t('character.strength.daevanion.effectHint') }}</p>
          <ul class="mt-2">
            <li v-for="e in g.effects" :key="keyOf(g.status, e)" class="border-b border-border/60">
              <button
                type="button"
                :aria-pressed="effectKey === keyOf(g.status, e)"
                class="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:bg-primary/15"
                @click="effectKey = effectKey === keyOf(g.status, e) ? null : keyOf(g.status, e)"
              >
                <span class="min-w-0 flex-1">
                  <span class="block leading-snug font-medium">{{ e.name }}</span>
                  <span class="block text-xs text-muted-foreground tabular-nums">
                    {{ t('character.strength.daevanion.nodes', { n: e.nodeIds.length }, e.nodeIds.length) }}
                  </span>
                </span>
                <b v-if="e.total" class="flex-none font-display text-lg tabular-nums">+{{ numberFormat().format(e.total) }}{{ e.unit }}</b>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>
