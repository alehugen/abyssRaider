<script setup lang="ts">
import { PhCircleNotch, PhPencilSimple } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/presentation/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/presentation/ui/dialog'
import { Input } from '@/shared/presentation/ui/input'
import { fromBrasiliaInputValue, toBrasiliaInputValue } from '@/shared/lib/brasilia'
import type { RaidEvent } from '../../domain/RaidEvent'
import { tzLabel } from '../format'

/** Líder: muda o horário e o recado de uma raid marcada, sem cancelar e marcar de novo. */
const props = defineProps<{ event: Pick<RaidEvent, 'id' | 'startsAt' | 'note'>; busy?: boolean }>()
const emit = defineEmits<{ save: [startsAt: Date, note: string | null] }>()

const open = ref(false)
const when = ref('')
const note = ref('')
const error = ref<string | null>(null)

// Abre sempre com o que está salvo na raid.
watch(open, (isOpen) => {
  if (!isOpen) return
  error.value = null
  when.value = toBrasiliaInputValue(props.event.startsAt)
  note.value = props.event.note ?? ''
})

const startsAt = computed(() => fromBrasiliaInputValue(when.value))
const isPast = computed(() => !!startsAt.value && startsAt.value.getTime() < Date.now())
const cleanNote = computed(() => note.value.trim() || null)
const changed = computed(
  () => !!startsAt.value && (startsAt.value.getTime() !== props.event.startsAt.getTime() || cleanNote.value !== (props.event.note ?? null)),
)

function submit() {
  if (!startsAt.value || isPast.value || !changed.value) return
  emit('save', startsAt.value, cleanNote.value)
}

/** O pai fecha o diálogo quando salvar der certo. */
function close() {
  open.value = false
}
/** O pai mostra aqui o erro: na página ele ficaria atrás do diálogo aberto. */
function fail(message: string) {
  error.value = message
}
defineExpose({ close, fail })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <Button size="sm" variant="ghost" class="text-muted-foreground" :disabled="busy">
        <PhPencilSimple /> {{ t('scheduling.editDialog.trigger') }}
      </Button>
    </DialogTrigger>

    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="font-display text-2xl">{{ t('scheduling.editDialog.title') }}</DialogTitle>
        <DialogDescription>{{ t('scheduling.editDialog.description') }}</DialogDescription>
      </DialogHeader>

      <form class="space-y-5" @submit.prevent="submit">
        <div class="space-y-1.5">
          <label for="edit-raid-when" class="text-sm font-medium">
            {{ t('scheduling.scheduleDialog.dateTime') }} <span class="font-normal text-muted-foreground">({{ tzLabel() }})</span>
          </label>
          <Input id="edit-raid-when" v-model="when" type="datetime-local" />
          <p v-if="isPast" class="text-[13px] text-warning-ink">{{ t('scheduling.scheduleDialog.pastTime') }}</p>
        </div>

        <div class="space-y-1.5">
          <label for="edit-raid-note" class="text-sm font-medium">
            {{ t('scheduling.scheduleDialog.note') }} <span class="font-normal text-muted-foreground">{{ t('scheduling.editDialog.noteHint') }}</span>
          </label>
          <Input id="edit-raid-note" v-model="note" maxlength="200" :placeholder="t('scheduling.scheduleDialog.notePlaceholder')" />
        </div>

        <p v-if="error" role="alert" class="text-sm text-destructive-ink">{{ error }}</p>

        <DialogFooter>
          <Button type="button" variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</Button>
          <Button type="submit" :disabled="!startsAt || isPast || !changed || busy">
            <PhCircleNotch v-if="busy" class="animate-spin" />
            {{ t('scheduling.editDialog.submit') }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
