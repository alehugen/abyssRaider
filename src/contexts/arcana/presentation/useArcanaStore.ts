import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { getContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { currentLocale } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { loadClassArcana } from '../application/loadClassArcana'
import { saveSimulation } from '../application/saveSimulation'
import type { ClassArcana } from '../domain/ArcanaCatalog'
import { copyName, type ArcanaSimulation, type SimulationDraft } from '../domain/ArcanaSimulation'

/** Simulações de arcana da conta logada e o catálogo de cada classe. */
export const useArcanaStore = defineStore('arcana', () => {
  const items = ref<ArcanaSimulation[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  const repository = () => getContainer().arcanaSimulationRepository

  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    const userId = useAuthStore().user?.id
    try {
      const list = await repository().list()
      // Trocou de conta durante a consulta: a lista é da conta anterior.
      if (useAuthStore().user?.id !== userId) return
      items.value = list
      loaded.value = true
    } catch (e) {
      error.value = errorMessage(e)
    } finally {
      loading.value = false
    }
  }

  function upsertLocal(sim: ArcanaSimulation) {
    items.value = [sim, ...items.value.filter((s) => s.id !== sim.id)]
  }

  /** Lança o erro: quem salva mostra a mensagem perto do botão. */
  async function save(id: string | null, draft: SimulationDraft): Promise<ArcanaSimulation> {
    const sim = await saveSimulation(repository(), id, draft)
    upsertLocal(sim)
    return sim
  }

  async function get(id: string): Promise<ArcanaSimulation | null> {
    return items.value.find((s) => s.id === id) ?? repository().get(id)
  }

  async function remove(id: string): Promise<void> {
    await repository().remove(id)
    items.value = items.value.filter((s) => s.id !== id)
  }

  function duplicate(sim: ArcanaSimulation): Promise<ArcanaSimulation> {
    return save(null, { name: copyName(sim.name), className: sim.className, setup: sim.setup })
  }

  /** Um pedido por classe e idioma; erro não fica guardado, para dar para tentar de novo. */
  const catalogs = new Map<string, Promise<ClassArcana | null>>()
  function catalog(className: string): Promise<ClassArcana | null> {
    const key = `${currentLocale()}:${className}`
    let pending = catalogs.get(key)
    if (!pending) {
      pending = loadClassArcana(getContainer().arcanaCatalogSource, className)
      pending.catch(() => catalogs.delete(key))
      catalogs.set(key, pending)
    }
    return pending
  }

  function reset() {
    items.value = []
    loaded.value = false
    error.value = null
  }

  watch(
    () => useAuthStore().user?.id,
    (id, previous) => {
      if (id !== previous) reset()
    },
  )

  return { items, loading, loaded, error, load, save, get, remove, duplicate, catalog, reset }
})
