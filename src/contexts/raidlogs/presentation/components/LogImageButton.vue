<script setup lang="ts">
import { PhArrowSquareOut, PhCircleNotch, PhImage } from '@phosphor-icons/vue'
import { ref, watch } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { Button } from '@/shared/presentation/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/presentation/ui/dialog'

/** "Ver print": o bucket é privado, então pede um link temporário (vale 1 hora) a cada abertura. */
const props = defineProps<{ path: string; caption: string }>()

const open = ref(false)
const url = ref<string | null>(null)
const error = ref<string | null>(null)

watch(open, async (isOpen) => {
  url.value = null
  error.value = null
  if (!isOpen) return
  try {
    url.value = await getContainer().raidLogRepository.imageUrl(props.path)
  } catch (e) {
    error.value = errorMessage(e)
  }
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger as-child>
      <Button size="sm" variant="outline"><PhImage /> {{ t('raidlogs.card.viewImage') }}</Button>
    </DialogTrigger>
    <DialogContent class="sm:max-w-4xl">
      <DialogHeader>
        <DialogTitle class="font-display text-2xl">{{ t('raidlogs.card.imageTitle') }}</DialogTitle>
        <DialogDescription>{{ caption }}</DialogDescription>
      </DialogHeader>
      <p v-if="error" role="alert" class="text-sm text-destructive-ink">{{ error }}</p>
      <div v-else-if="!url" class="flex items-center gap-2 text-sm text-muted-foreground">
        <PhCircleNotch class="animate-spin" /> {{ t('common.actions.loading') }}
      </div>
      <template v-else>
        <img :src="url" :alt="caption" class="max-h-[70vh] w-full rounded-lg bg-muted object-contain" />
        <a
          :href="url"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-sm text-primary-ink underline-offset-4 hover:underline"
        >
          <PhArrowSquareOut /> {{ t('raidlogs.card.openNewTab') }}
        </a>
      </template>
    </DialogContent>
  </Dialog>
</template>
