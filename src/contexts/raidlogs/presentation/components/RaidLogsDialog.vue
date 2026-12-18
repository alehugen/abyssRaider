<script setup lang="ts">
import { PhArrowClockwise, PhArrowLeft, PhCircleNotch, PhDownloadSimple, PhPlus, PhWarningCircle } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { t } from '@/shared/i18n'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import { Button } from '@/shared/presentation/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/presentation/ui/dialog'
import type { RaidLog } from '../../domain/RaidLog'
import { usePartyLogs } from '../usePartyLogs'
import RaidLogCard from './RaidLogCard.vue'
import ImportQuestlog from './ImportQuestlog.vue'
import RaidLogForm, { type LogMember } from './RaidLogForm.vue'

/** "Logs" na página da party: histórico por chefe e o formulário de envio. Só para membros. */
const props = defineProps<{
  partyId: string
  sanctuary: { id: string; name: string }
  leaderId: string
  /** Membros aceitos (vêm marcados num log novo). */
  members: LogMember[]
}>()

const auth = useAuthStore()
const meId = computed(() => auth.user?.id ?? null)
const p = usePartyLogs(
  () => props.partyId,
  () => props.sanctuary.id,
)

const open = ref(false)
/** null = lista; 'new' = log novo; 'import' = importar do questlog; um log = editando. */
const editing = ref<RaidLog | 'new' | 'import' | null>(null)
/** Link do questlog digitado no formulário manual (a importação começa com ele). */
const importUrl = ref('')
const partyAionIds = computed(() => props.members.flatMap((m) => (m.aionId ? [m.aionId] : [])))

function startImport(url = '') {
  importUrl.value = url
  editing.value = 'import'
}
const notice = ref<string | null>(null)

watch(open, (isOpen) => {
  editing.value = null
  notice.value = null
  if (isOpen) void p.load()
})

/** Por chefe, na ordem da raid; dentro, da luta mais recente para a mais antiga. */
const byBoss = computed(() => {
  const groups = new Map<string, { name: string; order: number; logs: RaidLog[] }>()
  for (const log of p.logs.value) {
    const g = groups.get(log.bossId) ?? { name: log.bossName, order: log.bossOrder, logs: [] }
    g.logs.push(log)
    groups.set(log.bossId, g)
  }
  return [...groups.entries()].map(([id, g]) => ({ id, ...g })).sort((a, b) => a.order - b.order)
})

const canEdit = (log: RaidLog) => !!meId.value && (log.createdBy === meId.value || props.leaderId === meId.value)

function done(message = t('raidlogs.form.saved')) {
  editing.value = null
  notice.value = message
}

async function remove(log: RaidLog) {
  const ok = await confirm({
    title: t('raidlogs.card.deleteTitle'),
    description: t('raidlogs.card.deleteDescription'),
    confirmText: t('common.actions.delete'),
    destructive: true,
  })
  if (ok) {
    notice.value = null
    await p.remove(log)
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <slot />
    </DialogTrigger>

    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="font-display text-2xl">
          {{
            editing === null
              ? t('raidlogs.party.title')
              : editing === 'new'
                ? t('raidlogs.form.newTitle')
                : editing === 'import'
                  ? t('raidlogs.report.importTitle')
                  : t('raidlogs.form.editTitle')
          }}
        </DialogTitle>
        <DialogDescription>{{ t('raidlogs.party.description') }}</DialogDescription>
      </DialogHeader>

      <template v-if="editing !== null">
        <Button variant="ghost" size="sm" class="-ml-2 w-fit text-muted-foreground" @click="editing = null">
          <PhArrowLeft /> {{ t('raidlogs.form.back') }}
        </Button>
        <ImportQuestlog
          v-if="editing === 'import'"
          :party-aion-ids="partyAionIds"
          :initial-url="importUrl"
          :import-report="p.importReport"
          @done="done(t('raidlogs.report.imported'))"
          @cancel="editing = null"
        />
        <RaidLogForm
          v-else
          :bosses="p.bosses.value"
          :members="members"
          :sanctuary-name="sanctuary.name"
          :log="editing === 'new' ? null : editing"
          :save="p.save"
          @done="done()"
          @cancel="editing = null"
          @import="startImport"
        />
      </template>

      <template v-else>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p v-if="notice" role="status" class="text-sm text-success-ink">{{ notice }}</p>
          <span v-else />
          <div class="flex flex-wrap gap-2">
            <Button variant="outline" :disabled="!p.loaded.value || !p.bosses.value.length" @click="startImport()">
              <PhDownloadSimple /> {{ t('raidlogs.report.importTrigger') }}
            </Button>
            <Button :disabled="!p.loaded.value || !p.bosses.value.length" @click="editing = 'new'">
              <PhPlus /> {{ t('raidlogs.party.add') }}
            </Button>
          </div>
        </div>

        <div v-if="p.error.value" role="alert" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive-ink">
          <span class="flex items-center gap-2"><PhWarningCircle :size="18" /> {{ p.error.value }}</span>
          <Button v-if="!p.loaded.value" size="sm" variant="outline" :disabled="p.loading.value" @click="p.load()">
            <PhArrowClockwise /> {{ t('common.actions.retry') }}
          </Button>
        </div>

        <div v-if="!p.loaded.value && p.loading.value" class="flex items-center gap-2 text-sm text-muted-foreground">
          <PhCircleNotch class="animate-spin" /> {{ t('common.actions.loading') }}
        </div>
        <p v-if="p.loaded.value && !p.bosses.value.length" class="text-sm text-warning-ink">
          {{ t('raidlogs.form.noBosses', { sanctuary: sanctuary.name }) }}
        </p>
        <p v-else-if="p.loaded.value && !p.logs.value.length" class="text-sm text-muted-foreground">{{ t('raidlogs.party.empty') }}</p>

        <section v-for="g in byBoss" :key="g.id" class="space-y-2">
          <h3 class="flex items-baseline gap-2 font-display text-xl font-semibold">
            {{ g.name }}
            <span class="font-sans text-[13px] font-normal text-muted-foreground">{{ t('raidlogs.party.fights', g.logs.length) }}</span>
          </h3>
          <RaidLogCard
            v-for="log in g.logs"
            :key="log.id"
            :log="log"
            :me-id="meId"
            :can-edit="canEdit(log)"
            :can-delete-report="canEdit(log)"
            :busy="p.busy.value === log.id"
            @edit="editing = log"
            @remove="remove(log)"
            @changed="p.load()"
          />
        </section>
      </template>
    </DialogContent>
  </Dialog>
</template>
