import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { onAccountChange } from './onAccountChange'
import { useAuthStore } from './useAuthStore'

it('roda ao trocar de conta ou sair, e não quando a mesma conta é recarregada', async () => {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  auth.user = { id: 'a' } as never
  const reset = vi.fn()
  onAccountChange(reset)

  auth.user = { id: 'a', displayName: 'outro objeto' } as never
  await nextTick()
  expect(reset).not.toHaveBeenCalled()

  auth.user = { id: 'b' } as never
  await nextTick()
  auth.user = null
  await nextTick()
  expect(reset).toHaveBeenCalledTimes(2)
})
