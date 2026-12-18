import { computed, ref, watch } from 'vue'
import { getContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { createLatest } from '@/shared/lib/latest'
import { errorMessage } from '@/shared/lib/errorMessage'
import type { RaidLog } from '../domain/RaidLog'

/** "Meus logs": as lutas dos personagens da conta logada. Recarrega se a conta mudar. */
export function useMyLogs() {
  const repo = getContainer().raidLogRepository
  const auth = useAuthStore()
  const meId = computed(() => auth.user?.id ?? null)
  const logs = ref<RaidLog[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)
  const requests = createLatest()

  async function load() {
    const isLatest = requests.begin()
    const owner = meId.value
    logs.value = []
    loaded.value = false
    if (!owner) return
    loading.value = true
    error.value = null
    try {
      const list = await repo.listMine(owner)
      if (!isLatest()) return
      logs.value = list
      loaded.value = true
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
    }
  }

  watch(meId, () => void load(), { immediate: true })

  return { meId, logs, loading, loaded, error, load }
}
