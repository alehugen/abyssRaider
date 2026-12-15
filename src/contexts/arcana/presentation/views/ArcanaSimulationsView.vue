<script setup lang="ts">
import { PhArrowClockwise, PhCopy, PhPlus, PhTrash, PhWarningCircle } from '@phosphor-icons/vue'
import { onMounted, ref } from 'vue'
import ClassIcon from '@/contexts/character/presentation/components/ClassIcon.vue'
import { t } from '@/shared/i18n'
import { dateFormat } from '@/shared/i18n/format'
import { errorMessage } from '@/shared/lib/errorMessage'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import { Button } from '@/shared/presentation/ui/button'
import { Skeleton } from '@/shared/presentation/ui/skeleton'
import type { ArcanaSimulation } from '../../domain/ArcanaSimulation'
import { useArcanaStore } from '../useArcanaStore'

const arcana = useArcanaStore()
/** Erro de duplicar ou excluir, mostrado em cima da lista. */
const actionError = ref<string | null>(null)
const busy = ref<string | null>(null)

onMounted(() => void arcana.load())

const goals = (s: ArcanaSimulation) => Object.keys(s.setup.targets).length
const edited = (s: ArcanaSimulation) => dateFormat({ day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(s.updatedAt))

async function run(id: string, action: () => Promise<unknown>) {
  busy.value = id
  actionError.value = null
  try {
    await action()
  } catch (e) {
    actionError.value = errorMessage(e)
  } finally {
    busy.value = null
  }
}

async function remove(s: ArcanaSimulation) {
  const ok = await confirm({
    title: t('arcana.list.deleteTitle', { name: s.name }),
    description: t('arcana.list.deleteDescription'),
    confirmText: t('common.actions.delete'),
    destructive: true,
  })
  if (ok) await run(s.id, () => arcana.remove(s.id))
}
</script>

<template>
  <div class="space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="font-display text-4xl leading-none font-bold">{{ t('arcana.list.title') }}</h1>
        <p class="mt-2 max-w-prose text-muted-foreground">{{ t('arcana.list.intro') }}</p>
      </div>
      <Button as-child>
        <RouterLink :to="{ name: 'arcana-new' }"><PhPlus /> {{ t('arcana.list.create') }}</RouterLink>
      </Button>
    </header>

    <div
      v-if="arcana.error || actionError"
      role="alert"
      class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive-ink"
    >
      <span class="flex items-center gap-2"><PhWarningCircle :size="18" /> {{ actionError ?? arcana.error }}</span>
      <Button v-if="arcana.error" size="sm" variant="outline" :disabled="arcana.loading" @click="arcana.load()">
        <PhArrowClockwise /> {{ t('common.actions.retry') }}
      </Button>
    </div>

    <div v-if="!arcana.loaded" class="space-y-3">
      <template v-if="arcana.loading || !arcana.error">
        <Skeleton v-for="i in 3" :key="i" class="h-20 rounded-2xl" />
      </template>
    </div>

    <p v-else-if="!arcana.items.length" class="max-w-prose text-muted-foreground">{{ t('arcana.list.empty') }}</p>

    <ul v-else class="space-y-3">
      <li
        v-for="s in arcana.items"
        :key="s.id"
        class="flex items-center gap-2 rounded-2xl border bg-card py-2 pr-2 pl-4 shadow-card transition-[box-shadow,border-color] focus-within:border-primary/60 hover:shadow-card-hover sm:pl-5"
      >
        <RouterLink
          :to="{ name: 'arcana-simulation', params: { id: s.id } }"
          class="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <ClassIcon :class-name="s.className" />
          <span class="min-w-0">
            <span class="block truncate font-display text-xl leading-tight font-semibold">{{ s.name }}</span>
            <span class="block truncate text-[13px] text-muted-foreground">
              {{ t('arcana.list.goals', goals(s)) }}, {{ t('arcana.list.updated', { date: edited(s) }) }}
            </span>
          </span>
        </RouterLink>
        <Button
          variant="ghost"
          size="icon-lg"
          :aria-label="`${t('arcana.list.duplicate')}: ${s.name}`"
          :disabled="busy === s.id"
          @click="run(s.id, () => arcana.duplicate(s))"
        >
          <PhCopy :size="20" />
        </Button>
        <Button
          variant="ghost"
          size="icon-lg"
          class="text-destructive-ink"
          :aria-label="`${t('common.actions.delete')}: ${s.name}`"
          :disabled="busy === s.id"
          @click="remove(s)"
        >
          <PhTrash :size="20" />
        </Button>
      </li>
    </ul>
  </div>
</template>
