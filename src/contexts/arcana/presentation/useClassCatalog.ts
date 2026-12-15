import { ref, watch, type Ref } from 'vue'
import { currentLocale } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import type { ClassArcana } from '../domain/ArcanaCatalog'
import { useArcanaStore } from './useArcanaStore'

/**
 * Catálogo de arcanas da classe escolhida, recarregado ao trocar de classe ou de idioma.
 * Resposta de uma classe que já não está escolhida é descartada.
 */
export function useClassCatalog(className: Ref<string>) {
  const arcana = useArcanaStore()
  const catalog = ref<ClassArcana | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function reload() {
    const cls = className.value
    catalog.value = null
    error.value = null
    if (!cls) return
    loading.value = true
    try {
      const result = await arcana.catalog(cls)
      if (className.value === cls) catalog.value = result
    } catch (e) {
      if (className.value === cls) error.value = errorMessage(e)
    } finally {
      if (className.value === cls) loading.value = false
    }
  }
  watch([className, () => currentLocale()], reload, { immediate: true })

  return { catalog, loading, error, reload }
}
