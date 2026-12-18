import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import type { RaidLog, RaidLogRepository } from '../domain/RaidLog'
import { usePartyLogs } from './usePartyLogs'

const log = { id: 'l1', imagePath: null } as unknown as RaidLog

function setup(over: Partial<RaidLogRepository> = {}) {
  const repo = {
    ...getContainer().raidLogRepository,
    listForParty: vi.fn(async () => [log]),
    listBosses: vi.fn(async () => [{ id: 'b1', sanctuaryId: 'ludra', name: 'Rahu' }]),
    save: vi.fn(async () => 'l2'),
    remove: vi.fn(async () => {}),
    ...over,
  }
  overrideContainer({ raidLogRepository: repo })
  return repo
}

describe('usePartyLogs', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('carrega os logs da party e os chefes do santuário', async () => {
    const repo = setup()
    const p = usePartyLogs(() => 'p1', () => 'ludra')
    await p.load()

    expect(repo.listForParty).toHaveBeenCalledWith('p1')
    expect(repo.listBosses).toHaveBeenCalledWith('ludra')
    expect(p.logs.value).toEqual([log])
    expect(p.bosses.value.map((b) => b.id)).toEqual(['b1'])
    expect(p.loaded.value).toBe(true)
  })

  it('salvar grava na party e recarrega', async () => {
    const repo = setup()
    const p = usePartyLogs(() => 'p1', () => 'ludra')
    await p.save({
      draft: {
        bossId: 'b1',
        difficulty: 'normal',
        foughtAt: new Date().toISOString(),
        durationSeconds: null,
        url: 'https://shugo.gg/x',
        imagePath: null,
        note: null,
        entries: [{ characterId: 'c1', dps: null }],
      },
    })
    expect(repo.save).toHaveBeenCalledWith('p1', expect.objectContaining({ bossId: 'b1' }), undefined)
    expect(repo.listForParty).toHaveBeenCalledTimes(1)
  })

  it('erro ao excluir aparece e a lista recarrega', async () => {
    const repo = setup({ remove: vi.fn(async () => Promise.reject({ code: 'P0001', message: 'Log não encontrado.' })) })
    const p = usePartyLogs(() => 'p1', () => 'ludra')
    expect(await p.remove(log)).toBe(false)
    await flushPromises()
    expect(p.error.value).toBe('Log não encontrado.')
    expect(repo.listForParty).toHaveBeenCalled()
  })
})
