<script setup lang="ts">
import { PhCaretRight } from '@phosphor-icons/vue'
import { t } from '@/shared/i18n'

/** Porta de entrada do Caminho de Fortalecimento, com a arte da arcana Bússola (CDN da NCSOFT). */
defineProps<{ linkId: string }>()
const ART = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/Icon_Arcana_Card_Compass_u_PveSet2.png'
</script>

<template>
  <!-- Fundo sempre escuro (bg-icon-well): a arte é feita para ele e o texto branco contrasta em todo tema. -->
  <RouterLink
    :to="{ name: 'strength', params: { linkId } }"
    class="group relative isolate flex min-h-18 items-center gap-3 overflow-hidden rounded-xl bg-icon-well py-3 pr-3 pl-4 text-white ring-1 ring-primary/60 transition-shadow ring-inset hover:shadow-lg hover:ring-2 hover:shadow-glow hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
  >
    <img
      :src="ART"
      alt=""
      loading="lazy"
      class="absolute inset-y-0 right-0 -z-10 h-full w-3/5 object-cover object-[center_62%] mask-l-from-30% transition-transform duration-500 group-hover:scale-105"
    />
    <span class="absolute inset-0 -z-10 bg-linear-to-r from-icon-well via-icon-well/70 via-55% to-transparent" aria-hidden="true" />
    <span class="min-w-0 flex-1">
      <span class="block font-display text-lg leading-tight font-semibold drop-shadow-[0_1px_4px_rgb(0_0_0/0.9)]">
        {{ t('character.strength.title') }}
      </span>
      <span class="mt-0.5 block text-[13px] leading-snug text-white/85 drop-shadow-[0_1px_3px_rgb(0_0_0/0.9)]">
        {{ t('character.my.strengthHint') }}
      </span>
    </span>
    <span class="grid size-8 flex-none place-items-center rounded-full bg-primary text-primary-foreground">
      <PhCaretRight :size="18" weight="bold" aria-hidden="true" />
    </span>
  </RouterLink>
</template>
