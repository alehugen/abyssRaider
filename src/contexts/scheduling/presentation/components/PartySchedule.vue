<script setup lang="ts">
import { createLatest } from '@/shared/lib/latest'
import { errorMessage } from '@/shared/lib/errorMessage'
import { PhCheckCircle, PhRepeat, PhTrash, PhWarningCircle } from '@phosphor-icons/vue'
import { computed, ref, shallowRef, watch } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import type { PartyMember } from '@/contexts/party/domain/Party'
import type { RaidRoutine } from '@/contexts/party/domain/RaidRoutine'
import RecurrenceDialog from '@/contexts/party/presentation/components/RecurrenceDialog.vue'
import { formatRoutine } from '@/contexts/party/presentation/routineFormat'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import { Button } from '@/shared/presentation/ui/button'
import { Skeleton } from '@/shared/presentation/ui/skeleton'
import { useRefreshOnResume } from '@/shared/presentation/useRefreshOnResume'
import { myRsvp, rsvpCounts, type RaidEvent, type RsvpStatus } from '../../domain/RaidEvent'
import { formatRelative, formatTime, tzLabel } from '../format'
import EditRaidDialog from './EditRaidDialog.vue'
import RaidDateBadge from './RaidDateBadge.vue'
import RemindButton from './RemindButton.vue'
import RsvpButtons from './RsvpButtons.vue'
import ScheduleRaidDialog, { type ScheduleOption } from './ScheduleRaidDialog.vue'

const props = defineProps<{
  partyId: string
  /** Membros aceitos (para mostrar quem confirmou). */
  members: readonly PartyMember[]
  isLeader: boolean
  /** party_members.id do usuário, se for membro aceito. */
  myMemberId: string | null
  /** Próxima data da rotina da party, sugerida ao agendar. */
  suggested?: Date | null
  /** Melhores datas desta semana pela disponibilidade dos membros. */
  options?: readonly ScheduleOption[]
  /** Recorrência da party (dias e horários de toda semana). */
  routine?: RaidRoutine | null
}>()
/** routine-changed: a recorrência mudou. stale: uma ação falhou (a party pode ter mudado). */
const emit = defineEmits<{ 'routine-changed': []; stale: [] }>()
const notice = ref<string | null>(null)

async function onRecurrenceChanged(message: string) {
  notice.value = message
  await load()
  emit('routine-changed')
}

const repo = getContainer().raidEventRepository
const events = shallowRef<RaidEvent[]>([])
const loading = ref(true)
const busy = ref<string | null>(null)
const error = ref<string | null>(null)
const dialog = ref<InstanceType<typeof ScheduleRaidDialog> | null>(null)

/** Só a consulta mais recente vale (voltar para o app + ação ao mesmo tempo). */
const loadSeq = createLatest()
async function load() {
  const isLatest = loadSeq.begin()
  error.value = null
  try {
    const list = await repo.listForParty(props.partyId)
    if (isLatest()) events.value = list
  } catch (e) {
    if (isLatest()) error.value = errorMessage(e)
  } finally {
    if (isLatest()) loading.value = false
  }
}
// Também quando os membros mudam (o banco apaga as presenças de quem sai) ou a gestão
// acaba (finalizar cancela as raids futuras): sem isso a agenda ficava velha na tela.
watch(() => `${props.partyId}|${props.isLeader}|${props.members.map((m) => m.id).join()}`, load, { immediate: true })
// Voltou para o app: raids marcadas, canceladas e respostas de outros membros aparecem.
useRefreshOnResume(() => {
  if (!busy.value) void load()
})

async function run(key: string, action: () => Promise<void>) {
  // Uma ação por vez: o fim da primeira não pode liberar os botões da segunda ainda rodando.
  if (busy.value) return false
  busy.value = key
  error.value = null
  try {
    await action()
    await load()
    return true
  } catch (e) {
    const message = errorMessage(e)
    // Falhou: a agenda e a party podem ter mudado (raid cancelada, você saiu da party).
    await load()
    emit('stale')
    error.value = message
    return false
  } finally {
    busy.value = null
  }
}

async function schedule(dates: Date[], note: string | null) {
  if (await run('schedule', () => repo.schedule(props.partyId, dates, note))) return dialog.value?.close()
  // O erro vai para dentro do diálogo, que continua aberto por cima da página.
  if (error.value) dialog.value?.fail(error.value)
  error.value = null
}

/** Um diálogo de edição por raid (para fechar ou mostrar o erro no certo). */
const editDialogs = new Map<string, InstanceType<typeof EditRaidDialog>>()
function setEditDialog(id: string, el: unknown) {
  if (el) editDialogs.set(id, el as InstanceType<typeof EditRaidDialog>)
  else editDialogs.delete(id)
}

async function edit(event: RaidEvent, startsAt: Date, note: string | null) {
  const dialog = editDialogs.get(event.id)
  if (await run(event.id, () => repo.update(event.id, startsAt, note))) return dialog?.close()
  if (error.value) dialog?.fail(error.value)
  error.value = null
}

async function cancel(event: RaidEvent) {
  const ok = await confirm({
    title: t('scheduling.schedule.cancelConfirm.title'),
    description: t('scheduling.schedule.cancelConfirm.description'),
    confirmText: t('scheduling.schedule.cancelConfirm.confirm'),
    cancelText: t('scheduling.schedule.cancelConfirm.keep'),
    destructive: true,
  })
  if (ok) void run(event.id, () => repo.cancel(event.id))
}

function respond(event: RaidEvent, status: RsvpStatus) {
  if (props.myMemberId) void run(event.id, () => repo.respond(event.id, props.myMemberId!, status))
}

const nameByMember = computed(() => new Map(props.members.map((m) => [m.id, m.linked.character.name])))

function namesWith(event: RaidEvent, status: RsvpStatus): string {
  return event.rsvps
    .filter((r) => r.status === status)
    .map((r) => nameByMember.value.get(r.memberId))
    .filter(Boolean)
    .join(', ')
}

/** Membros aceitos que ainda não responderam. */
function pendingCount(event: RaidEvent): number {
  const answered = new Set(event.rsvps.map((r) => r.memberId))
  return props.members.filter((m) => !answered.has(m.id)).length
}
</script>

<template>
  <section aria-labelledby="schedule-title" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 id="schedule-title" class="font-display text-2xl font-semibold">{{ t('scheduling.schedule.title') }}</h2>
      <div v-if="isLeader" class="flex flex-wrap gap-2">
        <RecurrenceDialog :party-id="partyId" :routine="routine" @changed="onRecurrenceChanged" />
        <ScheduleRaidDialog
          ref="dialog"
          :busy="busy === 'schedule'"
          :suggested="suggested"
          :options="options"
          @schedule="schedule"
        />
      </div>
    </div>

    <p v-if="routine" class="flex items-center gap-1.5 text-sm">
      <PhRepeat class="flex-none text-muted-foreground" aria-hidden="true" />
      <span class="first-letter:uppercase">{{ formatRoutine(routine) }}</span>
    </p>

    <p v-if="notice" role="status" class="flex items-center gap-2 text-sm text-success-ink">
      <PhCheckCircle :size="18" aria-hidden="true" /> {{ notice }}
    </p>

    <p v-if="error" role="alert" class="flex items-center gap-2 text-sm text-destructive-ink">
      <PhWarningCircle :size="18" /> {{ error }}
    </p>

    <Skeleton v-if="loading" class="h-24 rounded-2xl" />

    <p v-else-if="!events.length" class="text-sm text-muted-foreground">
      {{ isLeader ? t('scheduling.schedule.emptyLeader') : t('scheduling.schedule.empty') }}
    </p>

    <ul v-else class="space-y-3">
      <li
        v-for="event in events"
        :key="event.id"
        class="flex flex-wrap items-start gap-4 rounded-2xl border bg-card/60 p-4 sm:flex-nowrap"
      >
        <RaidDateBadge :date="event.startsAt" />

        <div class="min-w-0 flex-1 space-y-1.5">
          <p class="flex flex-wrap items-baseline gap-x-2">
            <span class="font-display text-xl font-semibold tabular-nums">{{ formatTime(event.startsAt) }}</span>
            <span class="text-xs text-muted-foreground">{{ tzLabel() }}</span>
            <span class="text-sm text-muted-foreground">{{ formatRelative(event.startsAt) }}</span>
            <span v-if="event.recurring" class="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <PhRepeat aria-hidden="true" /> {{ t('scheduling.schedule.recurring') }}
            </span>
          </p>
          <p v-if="event.note" class="text-sm">{{ event.note }}</p>
          <p class="flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted-foreground">
            <span>
              <b class="font-semibold text-success-ink">{{ rsvpCounts(event).going }}</b> {{ t('scheduling.schedule.counts.going') }}<template
                v-if="namesWith(event, 'going')"
                >: {{ namesWith(event, 'going') }}</template
              >
            </span>
            <span><b class="font-semibold text-warning-ink">{{ rsvpCounts(event).maybe }}</b> {{ t('scheduling.schedule.counts.maybe') }}</span>
            <span><b class="font-semibold text-destructive-ink">{{ rsvpCounts(event).declined }}</b> {{ t('scheduling.schedule.counts.declined') }}</span>
            <span v-if="pendingCount(event)">{{ t('scheduling.schedule.counts.pending', { n: pendingCount(event) }) }}</span>
          </p>
        </div>

        <!-- Celular: presença numa linha inteira e os botões do líder embaixo (lado a lado, "Não vou" quebrava). -->
        <div class="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
          <RsvpButtons
            v-if="myMemberId"
            class="w-full sm:w-auto"
            :status="myRsvp(event, myMemberId)"
            :disabled="busy === event.id"
            @respond="respond(event, $event)"
          />
          <div v-if="isLeader" class="flex flex-wrap items-start justify-end gap-1">
            <template v-if="event.startsAt.getTime() > Date.now()">
              <RemindButton :event-id="event.id" :party-id="event.partyId" />
              <EditRaidDialog
                :ref="(el) => setEditDialog(event.id, el)"
                :event="event"
                :busy="busy === event.id"
                @save="(startsAt, note) => edit(event, startsAt, note)"
              />
            </template>
            <Button
              size="sm"
              variant="ghost"
              class="text-muted-foreground hover:text-destructive-ink"
              :disabled="busy === event.id"
              @click="cancel(event)"
            >
              <PhTrash /> {{ t('scheduling.schedule.cancelRaid') }}
            </Button>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>
