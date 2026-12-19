<script setup lang="ts">
import { PhArrowClockwise, PhCircleNotch, PhPlus, PhWarningCircle } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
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
import { Input } from '@/shared/presentation/ui/input'
import type { RaidLog } from '../../domain/RaidLog'
import { usePartyLogs } from '../usePartyLogs'
import RaidLogCard from './RaidLogCard.vue'

/** "Logs" na página da party: os links dos logs, que o líder cola. Só para membros. */
const props = defineProps<{
  partyId: string
  leaderId: string
  /** Formação como está na tela (ids dos personagens por grupo): PT1, PT2 no aviso do Discord. */
  groups?: string[][]
}>()

const auth = useAuthStore()
const meId = computed(() => auth.user?.id ?? null)
const isLeader = computed(() => !!meId.value && meId.value === props.leaderId)
const p = usePartyLogs(() => props.partyId)

const open = ref(false)
const url = ref('')
const adding = ref(false)
const addError = ref<string | null>(null)
const notice = ref<string | null>(null)

watch(open, (isOpen) => {
  url.value = ''
  addError.value = null
  notice.value = null
  if (isOpen) void p.load()
})

const canEdit = (log: RaidLog) => !!meId.value && (log.createdBy === meId.value || isLeader.value)

async function add() {
  if (adding.value) return
  adding.value = true
  addError.value = null
  notice.value = null
  try {
    await p.add(url.value)
    url.value = ''
    notice.value = t('raidlogs.party.added')
  } catch (e) {
    addError.value = errorMessage(e)
  } finally {
    adding.value = false
  }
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
        <DialogTitle class="font-display text-2xl">{{ t('raidlogs.party.title') }}</DialogTitle>
        <DialogDescription>{{ t('raidlogs.party.description') }}</DialogDescription>
      </DialogHeader>

      <form v-if="isLeader" class="space-y-1.5" @submit.prevent="add">
        <label for="raid-log-url" class="text-sm font-medium">{{ t('raidlogs.party.link') }}</label>
        <div class="flex flex-col gap-2 sm:flex-row">
          <Input
            id="raid-log-url"
            v-model="url"
            type="url"
            inputmode="url"
            autocomplete="off"
            spellcheck="false"
            :placeholder="t('raidlogs.party.linkPlaceholder')"
            :aria-invalid="!!addError"
            class="h-11 flex-1"
          />
          <Button type="submit" class="h-11" :disabled="adding">
            <PhCircleNotch v-if="adding" class="animate-spin" />
            <PhPlus v-else />
            {{ t('raidlogs.party.add') }}
          </Button>
        </div>
        <p v-if="addError" role="alert" class="text-sm text-destructive-ink">{{ addError }}</p>
        <p v-else-if="notice" role="status" class="text-sm text-success-ink">{{ notice }}</p>
      </form>

      <div v-if="p.error.value" role="alert" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive-ink">
        <span class="flex items-center gap-2"><PhWarningCircle :size="18" /> {{ p.error.value }}</span>
        <Button v-if="!p.loaded.value" size="sm" variant="outline" :disabled="p.loading.value" @click="p.load()">
          <PhArrowClockwise /> {{ t('common.actions.retry') }}
        </Button>
      </div>

      <div v-if="!p.loaded.value && p.loading.value" class="flex items-center gap-2 text-sm text-muted-foreground">
        <PhCircleNotch class="animate-spin" /> {{ t('common.actions.loading') }}
      </div>
      <p v-else-if="p.loaded.value && !p.logs.value.length" class="text-sm text-muted-foreground">
        {{ isLeader ? t('raidlogs.party.emptyLeader') : t('raidlogs.party.empty') }}
      </p>

      <div class="space-y-2">
        <RaidLogCard
          v-for="log in p.logs.value"
          :key="log.id"
          :log="log"
          :can-edit="canEdit(log)"
          :busy="p.busy.value === log.id"
          :groups="groups ?? null"
          @remove="remove(log)"
        />
      </div>
    </DialogContent>
  </Dialog>
</template>
