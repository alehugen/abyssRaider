<script setup lang="ts">
import { PhTrash } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/presentation/ui/button'
import type { RaidLog } from '../../domain/RaidLog'
import { formatLogDate, logSite } from '../format'
import LogLinkButton from './LogLinkButton.vue'
import NotifyDiscordButton from './NotifyDiscordButton.vue'

/** Um log da party: o site, quando entrou, abrir aqui mesmo e avisar no Discord. */
const props = defineProps<{
  log: RaidLog
  /** Quem enviou o log ou o líder: excluir e avisar no Discord. */
  canEdit?: boolean
  busy?: boolean
  /** Formação da party na tela (ids dos personagens por grupo), para o aviso no Discord. */
  groups?: string[][] | null
}>()
defineEmits<{ remove: [] }>()

const site = computed(() => logSite(props.log.url))
const title = computed(() => props.log.bossName ?? t('raidlogs.card.title', { tool: site.value }))
const when = computed(() => formatLogDate(props.log.createdAt))
</script>

<template>
  <article class="rounded-2xl border bg-card p-4 shadow-card">
    <header class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h3 class="font-display text-lg leading-tight font-semibold break-words">{{ title }}</h3>
        <p class="mt-1 text-[13px] text-muted-foreground">
          <span class="first-letter:uppercase">{{ when }}</span>
          <span v-if="log.authorName"> · {{ t('raidlogs.card.by', { name: log.authorName }) }}</span>
        </p>
      </div>
      <Button
        v-if="canEdit"
        size="icon"
        variant="ghost"
        class="size-8 flex-none text-muted-foreground hover:text-destructive-ink"
        :disabled="busy"
        :aria-label="t('common.actions.delete')"
        @click="$emit('remove')"
      >
        <PhTrash />
      </Button>
    </header>

    <div class="mt-3 flex flex-wrap items-center gap-2">
      <LogLinkButton :url="log.url" :caption="`${title}, ${when}`" />
      <NotifyDiscordButton v-if="canEdit && log.partyId" :log="log" :groups="groups ?? null" />
    </div>
  </article>
</template>
