<script setup lang="ts">
import { cn } from '@/shared/lib/utils'
import { vGlare } from '@/shared/presentation/directives/glare'

/**
 * A arte de uma carta de arcana, em retrato, com a moldura da raridade (`--grade`, definido por
 * quem usa com gradeClass) e o reflexo que segue o ponteiro. O que vai por cima (encantamento,
 * nome, botões) entra pelo slot. Usada no Caminho de Fortalecimento e no simulador de arcanas.
 */
defineProps<{ art: string | null | undefined; glow?: boolean }>()
</script>

<template>
  <div
    v-glare
    :class="
      cn(
        'relative isolate aspect-3/4 overflow-hidden rounded-xl border-2 border-(--grade) bg-icon-well ring-1 ring-black/45 ring-inset',
        glow ? 'shadow-[0_0_26px_-6px_var(--grade)]' : 'shadow-card pointer-fine:hover:shadow-card-hover',
      )
    "
  >
    <img v-if="art" :src="art" alt="" loading="lazy" class="absolute inset-0 -z-10 size-full object-cover" />
    <!-- Escurece embaixo (nome, selo) e um pouco em cima (etiquetas): texto legível sobre qualquer arte. -->
    <div class="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/15 via-40% to-black/30" />
    <slot />
  </div>
</template>
