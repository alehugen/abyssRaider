<script setup lang="ts">
import { PhArrowSquareOut, PhBrowser } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/presentation/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/presentation/ui/dialog'
import { canEmbed, logTool, TOOL_NAMES } from '../../domain/RaidLog'

/**
 * O link do log. Sites que deixam (questlog.gg, notMeter) abrem dentro do app, num modal grande;
 * os outros (shugo.gg proíbe) vão para uma aba nova. O site só carrega com o modal aberto.
 */
const props = defineProps<{ url: string; caption: string }>()

const open = ref(false)
const tool = computed(() => logTool(props.url))
const toolName = computed(() => (tool.value ? TOOL_NAMES[tool.value] : ''))
const embed = computed(() => canEmbed(props.url))
</script>

<template>
  <Dialog v-if="embed" v-model:open="open">
    <DialogTrigger as-child>
      <Button size="sm" variant="outline"><PhBrowser /> {{ t('raidlogs.card.viewTool', { tool: toolName }) }}</Button>
    </DialogTrigger>
    <DialogContent class="flex h-[calc(100dvh-2rem)] flex-col gap-3 p-4 sm:h-[90dvh] sm:max-w-6xl sm:p-6">
      <DialogHeader>
        <DialogTitle class="font-display text-2xl">{{ t('raidlogs.card.linkTitle') }}</DialogTitle>
        <DialogDescription>{{ caption }}</DialogDescription>
      </DialogHeader>
      <!-- Sem allow-top-navigation: o site não tira a pessoa do app. Links dele abrem em aba nova. -->
      <iframe
        v-if="open"
        :src="url"
        :title="t('raidlogs.card.linkFrame', { tool: toolName })"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        referrerpolicy="strict-origin-when-cross-origin"
        class="min-h-0 w-full flex-1 rounded-lg border bg-background"
      />
      <p class="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        {{ t('raidlogs.card.linkHint') }}
        <a
          :href="url"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="inline-flex items-center gap-1.5 text-primary-ink underline-offset-4 hover:underline"
        >
          <PhArrowSquareOut /> {{ t('raidlogs.card.openNewTab') }}
        </a>
      </p>
    </DialogContent>
  </Dialog>
  <Button v-else size="sm" variant="outline" as-child>
    <a :href="url" target="_blank" rel="noopener noreferrer nofollow">
      <PhArrowSquareOut />
      {{ tool ? t('raidlogs.card.openTool', { tool: toolName }) : t('raidlogs.card.openLink') }}
    </a>
  </Button>
</template>
