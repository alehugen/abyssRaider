<script setup lang="ts">
import { PhArrowSquareOut, PhClock, PhPencilSimple, PhTrash, PhUsersThree } from '@phosphor-icons/vue'
import { computed } from 'vue'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/presentation/ui/button'
import { formatDuration, logTool, TOOL_NAMES, type RaidLog } from '../../domain/RaidLog'
import { partyDps } from '../../domain/logStats'
import { DIFFICULTY_CLASS, formatDps, formatFoughtAt } from '../format'
import LogImageButton from './LogImageButton.vue'
import RaidReportDialog from './RaidReportDialog.vue'

/** Uma luta: chefe, dificuldade, quando, link/print e o DPS de todos os participantes. */
const props = defineProps<{
  log: RaidLog
  /** Conta logada: destaca os personagens dela. */
  meId: string | null
  canEdit?: boolean
  /** Pode apagar o relatório de onde o log veio. */
  canDeleteReport?: boolean
  busy?: boolean
  /** Em "Meus logs": mostra de qual party foi a luta. */
  showParty?: boolean
}>()
/** `changed`: o relatório do log foi apagado (a lista recarrega). */
defineEmits<{ edit: []; remove: []; changed: [] }>()

const tool = computed(() => (props.log.url ? logTool(props.log.url) : null))
const total = computed(() => partyDps(props.log))
const maxDps = computed(() => Math.max(0, ...props.log.entries.map((e) => e.dps ?? 0)))
const when = computed(() => formatFoughtAt(props.log.foughtAt))
const partyLabel = computed(() =>
  props.log.partyId ? props.log.partyName : t('raidlogs.card.deletedParty', { name: props.log.partyName }),
)
</script>

<template>
  <article class="rounded-2xl border bg-card p-4 shadow-card">
    <header class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <span :class="cn('rounded-md px-1.5 py-0.5 text-xs font-semibold', DIFFICULTY_CLASS[log.difficulty])">
            {{ t(`raidlogs.difficulty.${log.difficulty}`) }}
          </span>
          <h3 class="font-display text-lg leading-tight font-semibold">{{ log.bossName }}</h3>
        </div>
        <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground">
          <span class="first-letter:uppercase">{{ when }}</span>
          <span v-if="log.durationSeconds" class="inline-flex items-center gap-1">
            <PhClock aria-hidden="true" />
            <span class="sr-only">{{ t('raidlogs.card.duration') }}:</span>
            <span class="tabular-nums">{{ formatDuration(log.durationSeconds) }}</span>
          </span>
          <RouterLink
            v-if="showParty && log.partyId"
            :to="{ name: 'party', params: { id: log.partyId } }"
            class="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
          >
            <PhUsersThree aria-hidden="true" /> {{ partyLabel }}
          </RouterLink>
          <span v-else-if="showParty" class="inline-flex items-center gap-1"><PhUsersThree aria-hidden="true" /> {{ partyLabel }}</span>
        </p>
      </div>
      <!-- Log importado: os números são do questlog; apagar é pelo relatório. -->
      <div v-if="canEdit && !log.reportId" class="flex flex-none gap-1">
        <Button size="icon" variant="ghost" class="size-8 text-muted-foreground" :disabled="busy" :aria-label="t('common.actions.edit')" @click="$emit('edit')">
          <PhPencilSimple />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          class="size-8 text-muted-foreground hover:text-destructive-ink"
          :disabled="busy"
          :aria-label="t('common.actions.delete')"
          @click="$emit('remove')"
        >
          <PhTrash />
        </Button>
      </div>
    </header>

    <div v-if="log.url || log.imagePath" class="mt-3 flex flex-wrap gap-2">
      <RaidReportDialog v-if="log.reportId" :report-id="log.reportId" :can-delete="canDeleteReport" @removed="$emit('changed')" />
      <Button v-if="log.url" size="sm" variant="outline" as-child>
        <a :href="log.url" target="_blank" rel="noopener noreferrer nofollow">
          <PhArrowSquareOut />
          {{ tool ? t('raidlogs.card.openTool', { tool: TOOL_NAMES[tool] }) : t('raidlogs.card.openLink') }}
        </a>
      </Button>
      <LogImageButton v-if="log.imagePath" :path="log.imagePath" :caption="`${log.bossName}, ${when}`" />
    </div>

    <ol class="mt-3 space-y-1">
      <li
        v-for="e in log.entries"
        :key="e.characterId"
        :class="cn('relative flex items-center gap-2 overflow-hidden rounded-md px-2 py-1 text-sm', e.ownerId === meId && 'font-semibold')"
      >
        <!-- Barra do DPS relativa ao maior da luta: atrás do texto, que fica sempre na cor do texto. -->
        <span
          v-if="e.dps && maxDps"
          aria-hidden="true"
          :class="cn('absolute inset-y-0 left-0 rounded-md', e.ownerId === meId ? 'bg-primary/20' : 'bg-muted')"
          :style="{ width: `${(e.dps / maxDps) * 100}%` }"
        />
        <ClassIcon :class-name="e.className" size="sm" class="relative" />
        <span class="relative min-w-0 flex-1 truncate">
          {{ e.name }}
          <span v-if="e.ownerId === meId" class="font-normal text-muted-foreground">({{ t('raidlogs.card.you') }})</span>
        </span>
        <span class="relative tabular-nums">{{ e.dps === null ? '—' : formatDps(e.dps) }}</span>
      </li>
    </ol>

    <footer class="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t pt-2 text-[13px] text-muted-foreground">
      <span v-if="total !== null">
        {{ t('raidlogs.card.partyDps') }}: <b class="font-semibold text-foreground tabular-nums">{{ formatDps(total) }}</b>
      </span>
      <span>{{ t('raidlogs.card.by', { name: log.authorName }) }}</span>
    </footer>
    <p v-if="log.note" class="mt-2 text-sm whitespace-pre-line">{{ log.note }}</p>
  </article>
</template>
