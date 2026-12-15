import { watch } from 'vue'
import { useAuthStore } from './useAuthStore'

/** Trocou de conta ou saiu: os dados guardados eram da conta anterior. Para as stores limparem. */
export function onAccountChange(reset: () => void): void {
  watch(
    () => useAuthStore().user?.id,
    (id, previous) => {
      if (id !== previous) reset()
    },
  )
}
