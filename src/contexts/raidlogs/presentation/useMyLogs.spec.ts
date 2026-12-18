import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import type { RaidLog } from '../domain/RaidLog'
import { useMyLogs } from './useMyLogs'

const user = (id: string) => ({ id, discordId: null, displayName: id, avatarUrl: null })

describe('useMyLogs', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('busca os logs da conta logada e troca junto com a conta', async () => {
    const listMine = vi.fn(async (owner: string) => [{ id: `log-${owner}` } as RaidLog])
    overrideContainer({ raidLogRepository: { ...getContainer().raidLogRepository, listMine } })
    const auth = useAuthStore()
    auth.user = user('u1')

    const m = useMyLogs()
    await flushPromises()
    expect(m.logs.value.map((l) => l.id)).toEqual(['log-u1'])

    auth.user = user('u2')
    await flushPromises()
    expect(listMine).toHaveBeenLastCalledWith('u2')
    expect(m.logs.value.map((l) => l.id)).toEqual(['log-u2'])
  })

  it('sem conta: lista vazia e nada consultado', async () => {
    const listMine = vi.fn(async () => [])
    overrideContainer({ raidLogRepository: { ...getContainer().raidLogRepository, listMine } })
    const m = useMyLogs()
    await flushPromises()
    expect(listMine).not.toHaveBeenCalled()
    expect(m.logs.value).toEqual([])
  })
})
