import { errorMessage } from '@/shared/lib/errorMessage'
import { createLatest } from '@/shared/lib/latest'
import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { getContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import type { PartySummary } from '../domain/Party'
import type { CreatePartyInput } from '../domain/PartyRepository'

/** Parties em que o usuário logado é líder, membro ou tem pedido pendente. */
export const usePartiesStore = defineStore('parties', () => {
  const items = ref<PartySummary[]>([])
  const loading = ref(false)
  /** Lista em dia (false = recarregar na próxima visita). */
  const loaded = ref(false)
  /** Já carregou alguma vez nesta conta: dá para mostrar a lista enquanto atualiza. */
  const hasData = ref(false)
  const error = ref<string | null>(null)

  /** Só a resposta mais recente vale (recarregas em sequência não se atropelam). */
  const seq = createLatest()

  async function load() {
    const userId = useAuthStore().user?.id
    if (!userId) return
    const isLatest = seq.begin()
    loading.value = true
    error.value = null
    try {
      const list = await getContainer().partyRepository.listMine(userId)
      if (!isLatest() || useAuthStore().user?.id !== userId) return
      items.value = list
      loaded.value = true
      hasData.value = true
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
    }
  }

  /** Cria e devolve o id; erros sobem para o diálogo exibir. */
  async function create(input: CreatePartyInput): Promise<string> {
    const id = await getContainer().partyRepository.create(input)
    loaded.value = false // a lista será recarregada na próxima visita
    return id
  }

  function invalidate() {
    loaded.value = false
  }

  watch(
    () => useAuthStore().user?.id,
    (id, previous) => {
      if (id === previous) return
      items.value = []
      loaded.value = false
      hasData.value = false
    },
  )

  return { items, loading, loaded, hasData, error, load, create, invalidate }
})
