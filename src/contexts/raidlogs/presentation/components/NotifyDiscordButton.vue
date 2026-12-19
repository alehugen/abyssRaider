<script setup lang="ts">
import { PhCircleNotch, PhDiscordLogo } from '@phosphor-icons/vue'
import { ref } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import { Button } from '@/shared/presentation/ui/button'
import type { RaidLog } from '../../domain/RaidLog'

/**
 * Posta o log no canal da party (webhook de "Avisos no Discord"), marcando quem participou:
 * o que o pessoal fazia à mão com o link, os grupos e o print.
 */
const props = defineProps<{
  log: RaidLog
  /** Formação da party como está na tela (ids dos personagens por grupo). */
  groups: string[][] | null
}>()

const busy = ref(false)
const message = ref<{ ok: boolean; text: string } | null>(null)

async function notify() {
  const ok = await confirm({
    title: t('raidlogs.notify.confirmTitle'),
    description: t('raidlogs.notify.confirmDescription'),
    confirmText: t('raidlogs.notify.confirm'),
  })
  if (!ok) return
  busy.value = true
  message.value = null
  try {
    const marked = await getContainer().raidLogRepository.notifyDiscord(props.log, props.groups)
    message.value = { ok: true, text: marked ? t('raidlogs.notify.sent', marked) : t('raidlogs.notify.sentNone') }
  } catch (e) {
    message.value = { ok: false, text: errorMessage(e) }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Button size="sm" variant="outline" :disabled="busy" @click="notify">
    <PhCircleNotch v-if="busy" class="animate-spin" />
    <PhDiscordLogo v-else />
    {{ t('raidlogs.notify.button') }}
  </Button>
  <p
    v-if="message"
    :role="message.ok ? 'status' : 'alert'"
    :class="['basis-full text-sm', message.ok ? 'text-success-ink' : 'text-destructive-ink']"
  >
    {{ message.text }}
  </p>
</template>
