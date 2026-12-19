import { ref } from 'vue'
import { getContainer } from '@/app/container'
import { createLatest } from '@/shared/lib/latest'
import { errorMessage } from '@/shared/lib/errorMessage'
import { useSingleAction } from '@/shared/presentation/useSingleAction'
import { parseLogUrl, type RaidLog } from '../domain/RaidLog'

/** Logs (links) de uma party, para o diálogo "Logs". Carrega quando o diálogo abre. */
export function usePartyLogs(partyId: () => string) {
  const repo = getContainer().raidLogRepository
  const logs = ref<RaidLog[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)
  const requests = createLatest()

  async function load() {
    const isLatest = requests.begin()
    loading.value = true
    try {
      const list = await repo.listForParty(partyId())
      if (!isLatest()) return
      logs.value = list
      loaded.value = true
      error.value = null
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
    }
  }

  /** Erro de excluir, mostrado em cima da lista. O de adicionar fica no campo do link. */
  const { busy, run } = useSingleAction<string>({ error, after: load, recover: load })

  return {
    logs,
    loading,
    loaded,
    error,
    busy,
    load,
    /** Lança o erro (link inválido, repetido...): o campo mostra e continua preenchido. */
    async add(url: string): Promise<void> {
      await repo.add(partyId(), parseLogUrl(url))
      await load()
    },
    remove: (log: RaidLog) => run(log.id, () => repo.remove(log)),
  }
}
