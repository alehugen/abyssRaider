import { ref, watch, type Ref } from 'vue'
import { createLatest } from '@/shared/lib/latest'
import { currentLocale } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import type { ClassArcana } from '../domain/ArcanaCatalog'
import { useArcanaStore } from './useArcanaStore'

/**
 * Catálogo de arcanas da classe escolhida, recarregado ao trocar de classe ou de idioma.
 * Resposta de uma consulta que já não é a mais recente é descartada.
 */
export function useClassCatalog(className: Ref<string>) {
  const arcana = useArcanaStore()
  const catalog = ref<ClassArcana | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  /** Só a consulta mais recente vale (troca de classe ou de idioma no meio de outra). */
  const seq = createLatest()
  async function reload() {
    const isLatest = seq.begin()
    const cls = className.value
    catalog.value = null
    error.value = null
    loading.value = !!cls
    if (!cls) return
    try {
      const result = await arcana.catalog(cls)
      if (isLatest()) catalog.value = result
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
    }
  }
  watch([className, () => currentLocale()], reload, { immediate: true })

  return { catalog, loading, error, reload }
}
