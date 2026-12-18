<script setup lang="ts">
import { PhChartBar, PhCircleNotch, PhTrash } from '@phosphor-icons/vue'
import { ref, watch } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import { createLatest } from '@/shared/lib/latest'
import { errorMessage } from '@/shared/lib/errorMessage'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import { Button } from '@/shared/presentation/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/presentation/ui/dialog'
import type { StoredReport } from '../../domain/RaidReport'
import RaidReportView from './RaidReportView.vue'

/** "Ver relatório" num log importado: abre o relatório guardado, sem consultar o questlog. */
const props = defineProps<{ reportId: string; canDelete?: boolean }>()
const emit = defineEmits<{ removed: [] }>()

const repo = getContainer().raidLogRepository
const open = ref(false)
const stored = ref<StoredReport | null>(null)
const loading = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const requests = createLatest()

watch(open, async (isOpen) => {
  if (!isOpen || stored.value) return
  const isLatest = requests.begin()
  loading.value = true
  error.value = null
  try {
    const r = await repo.getReport(props.reportId)
    if (!isLatest()) return
    stored.value = r
    if (!r) error.value = t('raidlogs.report.notFound')
  } catch (e) {
    if (isLatest()) error.value = errorMessage(e)
  } finally {
    if (isLatest()) loading.value = false
  }
})

async function remove() {
  const ok = await confirm({
    title: t('raidlogs.report.deleteTitle'),
    description: t('raidlogs.report.deleteDescription'),
    confirmText: t('common.actions.delete'),
    destructive: true,
  })
  if (!ok) return
  busy.value = true
  error.value = null
  try {
    await repo.removeReport(props.reportId)
    open.value = false
    emit('removed')
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <Button size="sm" variant="outline"><PhChartBar /> {{ t('raidlogs.report.view') }}</Button>
    </DialogTrigger>
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="font-display text-2xl">{{ t('raidlogs.report.title') }}</DialogTitle>
        <DialogDescription>{{ stored?.partyName ?? '' }}</DialogDescription>
      </DialogHeader>

      <div v-if="loading" class="flex items-center gap-2 text-sm text-muted-foreground">
        <PhCircleNotch class="animate-spin" /> {{ t('common.actions.loading') }}
      </div>
      <p v-if="error" role="alert" class="text-sm text-destructive-ink">{{ error }}</p>
      <template v-if="stored">
        <RaidReportView :report="stored.report" :url="stored.url" />
        <div v-if="canDelete" class="flex justify-end">
          <Button variant="ghost" class="text-muted-foreground hover:text-destructive-ink" :disabled="busy" @click="remove">
            <PhCircleNotch v-if="busy" class="animate-spin" />
            <PhTrash v-else />
            {{ t('raidlogs.report.delete') }}
          </Button>
        </div>
      </template>
    </DialogContent>
  </Dialog>
</template>
