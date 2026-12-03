<script setup lang="ts">
import { PhCaretDown, PhMagnifyingGlass, PhSword } from '@phosphor-icons/vue'
import { ref } from 'vue'
import DiscordLoginButton from '@/contexts/identity/presentation/components/DiscordLoginButton.vue'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/presentation/ui/button'
import HowItWorks from './HowItWorks.vue'

const auth = useAuthStore()

/** Wallpaper animado do site oficial do Aion 2 (CDN da NCSOFT, ~7 MB, com cache). */
const WALLPAPER = 'https://vod.plaync.com/Aion2/260930/cm_bg_pc.mp4'

/**
 * O vídeo só aparece quando começa a tocar. Antes disso (ou se não tocar: "reduzir
 * movimento", iPhone em modo de pouca energia, sem rede) fica a imagem, que é o primeiro quadro.
 */
const playing = ref(false)
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
</script>

<template>
  <!-- Wallpaper fixo cobrindo a janela inteira, atrás do header e do rodapé. -->
  <div class="fixed inset-0 -z-10 bg-[oklch(0.12_0.03_260)]" aria-hidden="true">
    <img :src="'/home-bg.webp'" alt="" width="1920" height="1130" fetchpriority="high" class="absolute size-full object-cover" />
    <video
      v-if="!reduceMotion"
      :src="WALLPAPER"
      autoplay
      muted
      loop
      playsinline
      class="absolute size-full object-cover transition-opacity duration-1000"
      :class="playing ? 'opacity-100' : 'opacity-0'"
      @playing="playing = true"
    />
    <div
      class="absolute inset-0 bg-[radial-gradient(ellipse_at_center,oklch(0.12_0.03_260/0.25),oklch(0.12_0.03_260/0.7))]"
    />
  </div>

  <section class="flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center py-12 text-center">
    <h1
      class="max-w-3xl font-display text-5xl leading-[1.1] font-bold text-balance text-white drop-shadow-[0_2px_16px_rgb(0_0_0/0.6)] sm:text-6xl"
    >
      {{ t('app.home.title') }}
    </h1>
    <p class="mt-5 max-w-xl text-lg text-balance text-white/85 drop-shadow-[0_1px_8px_rgb(0_0_0/0.6)]">
      {{ t('app.home.subtitle') }}
    </p>

    <div class="mt-9 flex flex-wrap justify-center gap-3">
      <template v-if="auth.isAuthenticated">
        <Button size="lg" as-child class="shadow-lg shadow-glow">
          <RouterLink :to="{ name: 'find-parties' }">
            <PhMagnifyingGlass :size="20" />
            {{ t('app.home.findParties') }}
          </RouterLink>
        </Button>
        <Button
          size="lg"
          variant="outline"
          as-child
          class="border-white/30 bg-black/30 text-white backdrop-blur hover:bg-black/50 hover:text-white"
        >
          <RouterLink to="/me">
            <PhSword :size="20" />
            {{ t('app.home.myCharacters') }}
          </RouterLink>
        </Button>
      </template>
      <DiscordLoginButton v-else-if="auth.status === 'anonymous'" next="/me" size="lg" class="shadow-lg" />
    </div>
    <a
      href="#como-funciona"
      class="mt-6 inline-flex min-h-11 items-center gap-2 rounded-md px-3 font-medium text-white underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
    >
      {{ t('app.home.how.link') }} <PhCaretDown aria-hidden="true" />
    </a>
  </section>

  <HowItWorks>
    <template v-if="auth.status === 'anonymous'" #default>
      <DiscordLoginButton next="/me" size="lg" />
    </template>
  </HowItWorks>
</template>
