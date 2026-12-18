import { ref } from 'vue'
import { getContainer } from '@/app/container'
import { createLatest } from '@/shared/lib/latest'
import { errorMessage } from '@/shared/lib/errorMessage'
import { useSingleAction } from '@/shared/presentation/useSingleAction'
import { saveRaidLog, type SaveRaidLogInput } from '../application/saveRaidLog'
import type { Boss, RaidLog } from '../domain/RaidLog'
import type { RaidReport } from '../domain/RaidReport'

/** Logs e chefes de uma party, para o diálogo "Logs". Carrega quando o diálogo abre. */
export function usePartyLogs(partyId: () => string, sanctuaryId: () => string) {
  const repo = getContainer().raidLogRepository
  const logs = ref<RaidLog[]>([])
  const bosses = ref<Boss[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)
  const requests = createLatest()

  async function load() {
    const isLatest = requests.begin()
    loading.value = true
    try {
      const [l, b] = await Promise.all([repo.listForParty(partyId()), repo.listBosses(sanctuaryId())])
      if (!isLatest()) return
      logs.value = l
      bosses.value = b
      loaded.value = true
      error.value = null
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
    }
  }

  /** Erro de excluir, mostrado em cima da lista. O do formulário fica no formulário. */
  const { busy, run } = useSingleAction<string>({ error, after: load, recover: load })

  return {
    logs,
    bosses,
    loading,
    loaded,
    error,
    busy,
    load,
    /** Lança o erro: o formulário mostra e continua aberto. */
    async save(input: Omit<SaveRaidLogInput, 'partyId'>): Promise<void> {
      await saveRaidLog(repo, { ...input, partyId: partyId() })
      await load()
    },
    /** Lança o erro: a tela de importar mostra e continua aberta. */
    async importReport(url: string, report: RaidReport): Promise<void> {
      await repo.importReport(partyId(), url, report)
      await load()
    },
    remove: (log: RaidLog) => run(log.id, () => repo.remove(log)),
    imageUrl: (path: string) => repo.imageUrl(path),
  }
}
