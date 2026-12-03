<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { isLit, nodeInDirection, parseEffect, type ComparedNode, type NodeStatus } from '../../domain/DaevanionBoard'
import { statIcon } from './statIcon'

/**
 * Tabuleiro de Daevanion como no jogo: nós na posição real, ligados aos vizinhos.
 * Fundo sempre escuro (bg-icon-well), porque a arte das skills é feita para ele.
 * Setas do teclado andam pelos nós; só o selecionado entra na ordem do Tab.
 */
const props = defineProps<{
  nodes: readonly ComparedNode[]
  label: string
  /** Ícone de cada skill pelo nome. */
  skillIcons: ReadonlyMap<string, string>
  /** Nós em destaque; os outros apagam. */
  highlighted?: ReadonlySet<number> | null
  rival?: string
  /** Número da ordem de abertura, por nó. */
  order?: ReadonlyMap<number, number>
}>()
const selectedId = defineModel<number | null>('selected', { required: true })

const start = computed(() => props.nodes.find((n) => n.kind === 'start'))
const tabStop = computed(() => selectedId.value ?? start.value?.id)

const grid = computed(() => {
  const rows = props.nodes.map((n) => n.row)
  const cols = props.nodes.map((n) => n.col)
  const [top, left] = [Math.min(...rows), Math.min(...cols)]
  const at = new Map(props.nodes.map((n) => [`${n.row}:${n.col}`, n]))
  /** Ligação acesa quando os dois nós estão abertos para você; null = sem vizinho. */
  const link = (n: ComparedNode, row: number, col: number) => {
    const next = at.get(`${row}:${col}`)
    return next ? (isLit(n) && isLit(next) ? 'bg-primary' : 'bg-white/15') : null
  }
  return {
    columns: Math.max(...cols) - left + 1,
    cells: props.nodes.map((n) => {
      const skill = n.kind === 'skill' ? parseEffect(n.effects[0] ?? '').name : null
      return {
        node: n,
        row: n.row - top + 1,
        col: n.col - left + 1,
        right: link(n, n.row, n.col + 1),
        down: link(n, n.row + 1, n.col),
        art: skill ? (props.skillIcons.get(skill) ?? null) : null,
        icon: statIcon(n.effects[0] ?? ''),
        label: `${n.effects.join(', ') || t('character.strength.daevanion.start')}. ${n.kind === 'start' ? '' : statusLabel(n.status)}`,
      }
    }),
  }
})

const statusLabel = (s: NodeStatus) => t(`character.strength.daevanion.status.${s}`, { name: props.rival ?? '' })

const STATUS_CLASS: Record<NodeStatus, string> = {
  open: 'border-primary bg-primary/20 text-primary',
  extra: 'border-dotted border-primary bg-primary/10 text-primary',
  missing: 'border-dashed border-highlight bg-highlight/25 text-white',
  closed: 'border-white/15 bg-white/4 text-white/35',
}

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}
const root = useTemplateRef<HTMLElement>('root')
const nodeEl = (id: number) => root.value?.querySelector<HTMLElement>(`[data-node="${id}"]`)

function onKey(e: KeyboardEvent, from: ComparedNode) {
  const dir = ARROWS[e.key]
  if (!dir) return
  e.preventDefault()
  const next = nodeInDirection(props.nodes, from, ...dir)
  if (!next) return
  selectedId.value = next.id
  nodeEl(next.id)?.focus()
}

/** Com o mouse basta passar por cima; no toque, tocar. */
function onEnter(e: PointerEvent, id: number) {
  if (e.pointerType === 'mouse') selectedId.value = id
}

// No celular o tabuleiro rola de lado: começa centralizado no nó inicial.
const scroller = ref<HTMLElement | null>(null)
watch(
  [scroller, () => start.value?.id],
  async () => {
    await nextTick()
    const box = scroller.value
    if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2
  },
  { immediate: true },
)
</script>

<template>
  <div ref="scroller" class="scroll-thin overflow-x-auto rounded-2xl bg-icon-well bg-[radial-gradient(circle_at_center,var(--glow),transparent_65%)] shadow-card">
    <div
      ref="root"
      role="group"
      :aria-label="label"
      class="mx-auto grid w-fit gap-2 p-4 sm:p-6"
      :style="{ gridTemplateColumns: `repeat(${grid.columns}, var(--node))` }"
      :class="grid.columns > 13 ? '[--node:2.25rem]' : '[--node:2.25rem] sm:[--node:2.75rem]'"
    >
      <div
        v-for="c in grid.cells"
        :key="c.node.id"
        class="relative size-(--node)"
        :style="{ gridRow: c.row, gridColumn: c.col }"
      >
        <span v-if="c.right" :class="cn('absolute top-1/2 left-full h-0.5 w-2 -translate-y-1/2', c.right)" aria-hidden="true" />
        <span v-if="c.down" :class="cn('absolute top-full left-1/2 h-2 w-0.5 -translate-x-1/2', c.down)" aria-hidden="true" />
        <button
          type="button"
          :data-node="c.node.id"
          :data-status="c.node.status"
          :tabindex="c.node.id === tabStop ? 0 : -1"
          :aria-label="c.label"
          :aria-pressed="c.node.id === selectedId"
          :class="
            cn(
              'relative grid size-full place-items-center overflow-hidden rounded-lg border-2 transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-white aria-pressed:ring-2 aria-pressed:ring-white',
              c.node.kind === 'start' ? 'rotate-45 scale-80 border-white bg-primary' : STATUS_CLASS[c.node.status],
              highlighted && !highlighted.has(c.node.id) && 'opacity-25',
            )
          "
          @click="selectedId = c.node.id"
          @pointerenter="onEnter($event, c.node.id)"
          @keydown="onKey($event, c.node)"
        >
          <img
            v-if="c.art"
            :src="c.art"
            alt=""
            loading="lazy"
            draggable="false"
            :class="cn('size-full object-cover', c.node.status === 'closed' && 'opacity-30 grayscale', c.node.status === 'missing' && 'opacity-60')"
          />
          <component :is="c.icon" v-else-if="c.node.kind !== 'start'" :size="18" weight="fill" aria-hidden="true" />
        </button>
        <span
          v-if="order?.has(c.node.id)"
          class="pointer-events-none absolute -top-1.5 -left-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-highlight px-1 text-[11px] leading-none font-bold text-highlight-foreground tabular-nums"
          :class="highlighted && !highlighted.has(c.node.id) && 'opacity-25'"
          aria-hidden="true"
        >
          {{ order.get(c.node.id) }}
        </span>
      </div>
    </div>
  </div>
</template>
