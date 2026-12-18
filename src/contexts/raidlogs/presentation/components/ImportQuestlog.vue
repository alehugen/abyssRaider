<script setup lang="ts">
import { PhArrowSquareOut, PhCircleNotch, PhClipboardText, PhDownloadSimple, PhMagnifyingGlass } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { Button } from '@/shared/presentation/ui/button'
import { Input } from '@/shared/presentation/ui/input'
import { logTool } from '../../domain/RaidLog'
import { questlogDataUrl, type RaidReport } from '../../domain/RaidReport'
import RaidReportView from './RaidReportView.vue'

/** Colar o link do questlog, conferir o relatório e importar para a party. */
const props = defineProps<{
  /** ids do jogo dos personagens aceitos na party. */
  partyAionIds: string[]
  /** Link já digitado no formulário manual. */
  initialUrl?: string
  importReport: (url: string, report: RaidReport) => Promise<void>
}>()
const emit = defineEmits<{ done: []; cancel: [] }>()

const url = ref(props.initialUrl ?? '')
const report = ref<RaidReport | null>(null)
/** Link do relatório mostrado (o campo pode mudar depois de buscar). */
const fetchedUrl = ref('')
const busy = ref<'fetch' | 'paste' | 'import' | null>(null)
/**
 * O Cloudflare do questlog barra o nosso servidor: quando a busca falha, a pessoa abre os dados
 * do relatório no navegador dela, copia e cola aqui. Link do relatório desse caminho.
 */
const pasteFor = ref<string | null>(null)
const pasted = ref('')
const dataUrl = computed(() => (pasteFor.value ? questlogDataUrl(pasteFor.value) : null))
const error = ref<string | null>(null)

const looksValid = computed(() => logTool(url.value.trim()) === 'questlog' && /\/combat-logs\/reports\//.test(url.value))
const matched = computed(() => {
  if (!report.value) return 0
  const party = new Set(props.partyAionIds)
  return new Set(report.value.fights.flatMap((f) => f.players.map((p) => p.aionId)).filter((id) => party.has(id))).size
})

async function run(kind: 'fetch' | 'paste' | 'import', action: () => Promise<void>, onError?: (e: unknown) => boolean) {
  busy.value = kind
  error.value = null
  try {
    await action()
  } catch (e) {
    // onError devolve true quando já mostrou o caminho para seguir no lugar da mensagem.
    if (!onError?.(e)) error.value = errorMessage(e)
  } finally {
    busy.value = null
  }
}

function fetchReport() {
  if (busy.value) return
  if (!looksValid.value) {
    error.value = t('raidlogs.report.linkInvalid')
    return
  }
  const link = url.value.trim()
  report.value = null
  pasteFor.value = null
  void run(
    'fetch',
    async () => {
      report.value = await getContainer().questlogSource.fetchReport(link)
      fetchedUrl.value = link
    },
    (e) => {
      // Respostas do próprio questlog (não existe, processando, sem lutas): colar não muda nada.
      const status = (e as { status?: unknown } | null)?.status
      if (status === 404 || status === 409 || status === 422) return false
      pasteFor.value = link
      pasted.value = ''
      return true
    },
  )
}

function readPasted() {
  const link = pasteFor.value
  if (!link || busy.value) return
  if (!pasted.value.trim()) {
    error.value = t('raidlogs.report.pasteRequired')
    return
  }
  void run('paste', async () => {
    report.value = await getContainer().questlogSource.readPasted(link, pasted.value)
    fetchedUrl.value = link
    pasteFor.value = null
  })
}

function importIt() {
  const r = report.value
  if (!r || busy.value) return
  void run('import', async () => {
    await props.importReport(fetchedUrl.value, r)
    emit('done')
  })
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm text-muted-foreground">{{ t('raidlogs.report.importDescription') }}</p>
    <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="fetchReport">
      <label for="questlog-url" class="sr-only">{{ t('raidlogs.report.link') }}</label>
      <Input
        id="questlog-url"
        v-model="url"
        type="url"
        autocomplete="off"
        spellcheck="false"
        placeholder="https://questlog.gg/aion-2/combat-logs/reports/…"
        class="flex-1"
      />
      <Button type="submit" variant="outline" :disabled="!!busy">
        <PhCircleNotch v-if="busy === 'fetch'" class="animate-spin" />
        <PhMagnifyingGlass v-else />
        {{ t('raidlogs.report.fetch') }}
      </Button>
    </form>

    <p v-if="error" role="alert" class="text-sm text-destructive-ink">{{ error }}</p>

    <div v-if="pasteFor && dataUrl" class="space-y-3 rounded-xl border border-border bg-muted/40 p-3">
      <p class="text-sm">{{ t('raidlogs.report.pasteHint') }}</p>
      <ol class="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>
          <a
            :href="dataUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            {{ t('raidlogs.report.openData') }}
            <PhArrowSquareOut class="size-3.5" aria-hidden="true" />
          </a>
        </li>
        <li>{{ t('raidlogs.report.copyData') }}</li>
        <li>{{ t('raidlogs.report.pasteData') }}</li>
      </ol>
      <label for="questlog-data" class="sr-only">{{ t('raidlogs.report.pasteLabel') }}</label>
      <textarea
        id="questlog-data"
        v-model="pasted"
        rows="3"
        spellcheck="false"
        autocomplete="off"
        :placeholder="t('raidlogs.report.pasteLabel')"
        class="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 block w-full resize-y rounded-md border bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:ring-3"
      />
      <div class="flex justify-end">
        <Button type="button" variant="outline" :disabled="!!busy" @click="readPasted">
          <PhCircleNotch v-if="busy === 'paste'" class="animate-spin" />
          <PhClipboardText v-else />
          {{ t('raidlogs.report.readData') }}
        </Button>
      </div>
    </div>

    <template v-if="report">
      <RaidReportView :report="report" :url="fetchedUrl" :party-aion-ids="partyAionIds" />
      <div class="space-y-1 rounded-xl bg-muted/60 p-3 text-sm">
        <p>{{ t('raidlogs.report.previewHint') }}</p>
        <p class="text-muted-foreground">{{ t('raidlogs.report.matched', matched) }}</p>
      </div>
    </template>

    <div class="flex justify-end gap-2">
      <Button type="button" variant="ghost" :disabled="!!busy" @click="emit('cancel')">{{ t('common.actions.cancel') }}</Button>
      <Button v-if="report" type="button" :disabled="!!busy" @click="importIt">
        <PhCircleNotch v-if="busy === 'import'" class="animate-spin" />
        <PhDownloadSimple v-else />
        {{ t('raidlogs.report.import') }}
      </Button>
    </div>
  </div>
</template>
