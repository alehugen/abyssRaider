import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { getContainer, overrideContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import type { TimeWindow } from '../domain/Availability'
import { useAvailabilityStore } from './useAvailabilityStore'

it('trocou de conta no meio da consulta: a disponibilidade da conta anterior não aparece', async () => {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  auth.user = { id: 'a' } as never
  let resolveA!: (w: TimeWindow[]) => void
  const listByOwner = vi.fn((id: string) =>
    id === 'a' ? new Promise<TimeWindow[]>((r) => (resolveA = r)) : Promise.resolve([] as TimeWindow[]),
  )
  overrideContainer({ availabilityRepository: { ...getContainer().availabilityRepository, listByOwner } })
  const store = useAvailabilityStore()

  const first = store.load()
  auth.user = { id: 'b' } as never
  await nextTick()
  resolveA([{ weekday: 1, start: 1200, end: 1320 }])
  await first
  await flushPromises()

  expect(store.windows).toEqual([])
  expect(store.loaded).toBe(false)
})
