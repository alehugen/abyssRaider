<script setup lang="ts">
import { PhCards, PhLightning, PhListChecks, PhShield, PhTreeStructure } from '@phosphor-icons/vue'
import { refAutoReset, useIntersectionObserver } from '@vueuse/core'
import { ref, useTemplateRef, watch } from 'vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { TabsList, TabsTrigger } from '@/shared/presentation/ui/tabs'

/**
 * Abas da página. No celular, quando a barra some ao rolar, a mesma lista vira um trilho de
 * ícones na borda: estreito e transparente em repouso; ao tocar, abre por um instante com o nome da aba.
 */
const props = defineProps<{ active: string }>()

const TABS = [
  { id: 'summary', icon: PhListChecks },
  { id: 'gear', icon: PhShield },
  { id: 'arcana', icon: PhCards },
  { id: 'daevanion', icon: PhTreeStructure },
  { id: 'skills', icon: PhLightning },
] as const

/** Guarda o lugar da barra enquanto ela está na lateral. */
const place = useTemplateRef<HTMLElement>('place')
const floating = ref(false)
const awake = refAutoReset(false, 1800)

/** Onde o conteúdo começa a aparecer, abaixo do cabeçalho fixo e do notch (scroll-padding do main.css). */
const visibleTop = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0

// A margem enorme embaixo faz "ainda não cheguei nas abas" contar como visível: só flutua depois de passar por elas.
useIntersectionObserver(place, ([entry]) => (floating.value = !entry!.isIntersecting), {
  rootMargin: () => `-${visibleTop()}px 0px 100000px 0px`,
})

// Trocar de aba no meio da página começa a nova do topo, sem trazer a barra de volta.
watch(
  () => props.active,
  () => {
    if (!floating.value) return
    // No próximo quadro a aba nova já está inteira; antes disso, o navegador ainda reposiciona a página.
    requestAnimationFrame(() => {
      if (!place.value) return
      const gap = parseFloat(getComputedStyle(place.value.parentElement!).rowGap) || 0
      window.scrollBy(0, place.value.getBoundingClientRect().bottom + gap - visibleTop())
    })
  },
)

const RAIL =
  'max-lg:fixed max-lg:top-1/2 max-lg:right-[env(safe-area-inset-right)] max-lg:z-20 max-lg:h-auto max-lg:w-auto max-lg:min-w-0 max-lg:-translate-y-1/2 max-lg:animate-in max-lg:flex-col max-lg:rounded-l-2xl max-lg:rounded-r-none max-lg:border max-lg:border-r-0 max-lg:bg-card max-lg:p-0.5 max-lg:shadow-card max-lg:transition-opacity max-lg:duration-300 max-lg:slide-in-from-right-6 max-lg:has-focus-visible:opacity-100'
const RAIL_ICON =
  'max-lg:relative max-lg:h-11 max-lg:flex-none max-lg:rounded-xl max-lg:p-0 max-lg:transition-[width] max-lg:data-[state=active]:bg-primary max-lg:data-[state=active]:text-primary-foreground max-lg:dark:data-[state=active]:bg-primary max-lg:dark:data-[state=active]:text-primary-foreground'
const RAIL_NAME = 'max-lg:absolute max-lg:right-full max-lg:mr-2 max-lg:rounded-md max-lg:bg-primary max-lg:px-2.5 max-lg:py-1.5'
</script>

<template>
  <div ref="place" :class="cn('-mx-4 h-11 px-4 sm:mx-0 sm:px-0', !floating && 'overflow-x-auto')">
    <TabsList
      :data-floating="floating || undefined"
      :class="cn('h-11 w-full min-w-max', floating && RAIL, floating && !awake && 'max-lg:opacity-50')"
      :aria-label="t('character.strength.tabsLabel')"
      @pointerdown="awake = true"
    >
      <TabsTrigger
        v-for="{ id, icon } in TABS"
        :key="id"
        :value="id"
        :class="cn('px-1.5 text-[13px] sm:px-3 sm:text-sm', floating && [RAIL_ICON, awake ? 'max-lg:w-11' : 'max-lg:w-7'])"
      >
        <component :is="icon" v-if="floating" class="size-5 lg:hidden" :weight="active === id ? 'fill' : 'regular'" aria-hidden="true" />
        <span :class="floating && (awake && active === id ? RAIL_NAME : 'max-lg:sr-only')">{{ t(`character.strength.tabs.${id}`) }}</span>
      </TabsTrigger>
    </TabsList>
  </div>
</template>
