<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core'
import { ref, useTemplateRef } from 'vue'
import { cn } from '@/shared/lib/utils'

/**
 * Conteúdo mais largo que a tela, que rola de lado. No toque, o navegador esconde a barra
 * de rolagem: uma barrinha embaixo mostra que há mais e onde a pessoa está. Com mouse, fica
 * a barra do próprio navegador.
 */
defineProps<{ boxClass?: string; contentClass?: string }>()

const box = useTemplateRef<HTMLElement>('box')
const content = useTemplateRef<HTMLElement>('content')
/** Frações da largura total: o que está visível e onde começa. */
const view = ref({ size: 1, start: 0 })

function update() {
  const el = box.value
  if (el?.scrollWidth) view.value = { size: el.clientWidth / el.scrollWidth, start: el.scrollLeft / el.scrollWidth }
}
useResizeObserver([box, content], update)
</script>

<template>
  <div class="min-w-0">
    <div
      ref="box"
      :class="cn('scroll-thin overflow-x-auto [scrollbar-gutter:auto] pointer-coarse:[scrollbar-width:none]', boxClass)"
      @scroll.passive="update"
    >
      <div ref="content" :class="contentClass ?? 'w-max min-w-full'"><slot /></div>
    </div>
    <div
      v-if="view.size < 0.99"
      data-slot="scroll-indicator"
      class="relative mx-auto mt-3 h-1.5 w-28 overflow-hidden rounded-full bg-muted pointer-fine:hidden"
      aria-hidden="true"
    >
      <span
        class="absolute inset-y-0 rounded-full bg-primary"
        :style="{ width: `${view.size * 100}%`, left: `${view.start * 100}%` }"
      />
    </div>
  </div>
</template>
