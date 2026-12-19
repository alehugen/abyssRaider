<script setup lang="ts">
import { PhArrowSquareOut, PhBrowser } from '@phosphor-icons/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/presentation/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/presentation/ui/dialog'
import { canEmbed, logTool, TOOL_NAMES } from '../../domain/RaidLog'

/**
 * O link do log. Sites que deixam (questlog.gg, notMeter) abrem dentro do app, num modal quase
 * do tamanho da tela; os outros (shugo.gg proíbe) vão para uma aba nova. O site só carrega com
 * o modal aberto, e um "carregando" cobre o quadro até ele responder.
 */
const props = defineProps<{ url: string; caption: string }>()

/** Depois disso sem carregar, o aviso sugere abrir em nova aba. */
const SLOW_MS = 12_000

const open = ref(false)
const loaded = ref(false)
const slow = ref(false)
let slowTimer: ReturnType<typeof setTimeout> | undefined

const tool = computed(() => logTool(props.url))
const toolName = computed(() => (tool.value ? TOOL_NAMES[tool.value] : ''))
const embed = computed(() => canEmbed(props.url))

watch(open, (isOpen) => {
  clearTimeout(slowTimer)
  loaded.value = false
  slow.value = false
  if (isOpen) slowTimer = setTimeout(() => (slow.value = true), SLOW_MS)
})
onBeforeUnmount(() => clearTimeout(slowTimer))

function onLoad() {
  clearTimeout(slowTimer)
  loaded.value = true
}
</script>

<template>
  <Dialog v-if="embed" v-model:open="open">
    <DialogTrigger as-child>
      <Button size="sm" variant="outline"><PhBrowser /> {{ t('raidlogs.card.viewTool', { tool: toolName }) }}</Button>
    </DialogTrigger>
    <DialogContent
      class="flex h-[calc(100dvh-2rem)] flex-col gap-3 p-3 sm:h-[94dvh] sm:max-h-[94dvh] sm:max-w-[min(1600px,96vw)] sm:p-4"
    >
      <!-- Uma linha só: o site fica com quase toda a altura. pr-10 deixa o X do modal livre. -->
      <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 pr-10">
        <DialogHeader class="gap-0.5 text-left">
          <DialogTitle class="font-display text-xl leading-tight">{{ t('raidlogs.card.linkTitle') }}</DialogTitle>
          <DialogDescription class="text-[13px]">{{ caption }}</DialogDescription>
        </DialogHeader>
        <a
          :href="url"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="inline-flex items-center gap-1.5 text-sm text-primary-ink underline-offset-4 hover:underline"
        >
          <PhArrowSquareOut /> {{ t('raidlogs.card.openNewTab') }}
        </a>
      </div>

      <div class="relative min-h-0 flex-1 overflow-hidden rounded-lg border bg-card">
        <!-- Sem allow-top-navigation: o site não tira a pessoa do app. Links dele abrem em aba nova. -->
        <iframe
          v-if="open"
          :src="url"
          :title="t('raidlogs.card.linkFrame', { tool: toolName })"
          :aria-busy="!loaded"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          referrerpolicy="strict-origin-when-cross-origin"
          class="absolute inset-0 size-full"
          @load="onLoad"
        />
        <Transition leave-active-class="transition-opacity duration-300" leave-to-class="opacity-0">
          <div v-if="!loaded" data-loading class="absolute inset-0 overflow-hidden bg-card">
            <!-- Esqueleto de uma página de log (barra, título, números, cartões) pulsando ao fundo. -->
            <div aria-hidden="true" class="mx-auto flex h-full max-w-5xl flex-col gap-5 p-6 opacity-60 motion-safe:animate-pulse">
              <div class="h-10 rounded-md bg-muted" />
              <div class="h-8 w-2/5 rounded-md bg-muted" />
              <div class="flex gap-3">
                <div v-for="n in 4" :key="n" class="h-16 flex-1 rounded-lg bg-muted" />
              </div>
              <div class="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
                <div v-for="n in 3" :key="n" class="rounded-xl bg-muted" />
              </div>
            </div>
            <div role="status" class="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
              <span class="relative grid size-14 place-items-center">
                <span
                  aria-hidden="true"
                  class="absolute inset-0 rounded-full border-4 border-primary/20 border-t-primary motion-safe:animate-spin"
                />
                <PhBrowser :size="22" class="text-primary" aria-hidden="true" />
              </span>
              <p class="rounded-md bg-card/90 px-2 text-sm font-medium">{{ t('raidlogs.card.linkLoading', { tool: toolName }) }}</p>
              <p v-if="slow" class="rounded-md bg-card/90 px-2 text-[13px] text-muted-foreground">
                <a :href="url" target="_blank" rel="noopener noreferrer nofollow" class="text-primary-ink underline-offset-4 hover:underline">
                  {{ t('raidlogs.card.linkSlow') }}
                </a>
              </p>
            </div>
          </div>
        </Transition>
      </div>
    </DialogContent>
  </Dialog>
  <Button v-else size="sm" variant="outline" as-child>
    <a :href="url" target="_blank" rel="noopener noreferrer nofollow">
      <PhArrowSquareOut />
      {{ tool ? t('raidlogs.card.openTool', { tool: toolName }) : t('raidlogs.card.openLink') }}
    </a>
  </Button>
</template>
