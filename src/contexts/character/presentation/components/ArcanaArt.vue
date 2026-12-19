<script setup lang="ts">
import { ref, watch } from 'vue'
import { cn } from '@/shared/lib/utils'
import { vGlare } from '@/shared/presentation/directives/glare'

/**
 * A arte de uma carta de arcana, em retrato, com o reflexo que segue o ponteiro. O que vai por
 * cima (encantamento, nome, botões) entra pelo slot. Usada no Caminho de Fortalecimento e no
 * simulador de arcanas.
 *
 * O jogo tem dois tipos de imagem:
 * - arte quadrada (512 px): ganha a nossa moldura da raridade (`--grade`, de gradeClass) e um
 *   degradê para o texto por cima;
 * - a carta pronta, com moldura e fundo transparente (256 px; a carta ocupa x 27–227 e y 9–249):
 *   aparece sozinha, recortada na área da carta, com o brilho da raridade seguindo o contorno.
 * A CDN não libera CORS (sem ler pixels): o tamanho da imagem diz qual é.
 */
const props = defineProps<{ art: string | null | undefined; glow?: boolean }>()

const framed = ref(false)
watch(
  () => props.art,
  () => (framed.value = false),
)

function onLoad(event: Event) {
  const width = (event.target as HTMLImageElement).naturalWidth
  framed.value = width > 0 && width <= 256
}
</script>

<template>
  <div
    v-glare
    :class="
      cn(
        'relative isolate aspect-5/6',
        framed
          ? 'glare-card-bare group'
          : 'overflow-hidden rounded-xl border-2 border-(--grade) bg-icon-well ring-1 ring-black/45 ring-inset',
        !framed && (glow ? 'shadow-[0_0_26px_-6px_var(--grade)]' : 'shadow-card pointer-fine:hover:shadow-card-hover'),
      )
    "
  >
    <img
      v-if="art"
      :src="art"
      alt=""
      loading="lazy"
      :class="
        framed
          ? cn(
              'absolute top-[-3.75%] left-[-13.5%] -z-10 h-[106.67%] w-[128%] max-w-none transition-[filter] duration-400 pointer-fine:group-hover:brightness-110',
              glow
                ? 'drop-shadow-[0_0_14px_color-mix(in_oklab,var(--grade)_55%,transparent)]'
                : 'drop-shadow-[0_6px_10px_rgb(0_0_0/0.45)]',
            )
          : 'absolute inset-0 -z-10 size-full object-cover'
      "
      @load="onLoad"
    />
    <!-- Escurece embaixo (nome, selo) e um pouco em cima (etiquetas): texto legível sobre qualquer arte. -->
    <div v-if="!framed" data-shade class="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/15 via-40% to-black/30" />
    <slot :framed="framed" />
  </div>
</template>
