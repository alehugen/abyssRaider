import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import type { RaidLog, RaidLogRepository } from '../domain/RaidLog'
import { usePartyLogs } from './usePartyLogs'

const log = { id: 'l1' } as unknown as RaidLog
const URL_ = 'https://questlog.gg/aion-2/combat-logs/reports/x'

function setup(over: Partial<RaidLogRepository> = {}) {
  const repo = {
    ...getContainer().raidLogRepository,
    listForParty: vi.fn(async () => [log]),
    add: vi.fn(async () => 'l2'),
    remove: vi.fn(async () => {}),
    ...over,
  }
  overrideContainer({ raidLogRepository: repo })
  return repo
}

describe('usePartyLogs', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('carrega os logs da party', async () => {
    const repo = setup()
    const p = usePartyLogs(() => 'p1')
    await p.load()
    expect(repo.listForParty).toHaveBeenCalledWith('p1')
    expect(p.logs.value).toEqual([log])
    expect(p.loaded.value).toBe(true)
  })

  it('adicionar limpa o link, grava na party e recarrega', async () => {
    const repo = setup()
    const p = usePartyLogs(() => 'p1')
    await p.add(`  ${URL_} `)
    expect(repo.add).toHaveBeenCalledWith('p1', URL_)
    expect(repo.listForParty).toHaveBeenCalledTimes(1)
  })

  it('link inválido nem chega ao banco', async () => {
    const repo = setup()
    await expect(usePartyLogs(() => 'p1').add('questlog.gg/x')).rejects.toMatchObject({ code: 'raidlogs.url_invalid' })
    expect(repo.add).not.toHaveBeenCalled()
  })

  it('erro ao excluir aparece e a lista recarrega', async () => {
    const repo = setup({ remove: vi.fn(async () => Promise.reject({ code: 'P0001', message: 'Log não encontrado.' })) })
    const p = usePartyLogs(() => 'p1')
    expect(await p.remove(log)).toBe(false)
    await flushPromises()
    expect(p.error.value).toBe('Log não encontrado.')
    expect(repo.listForParty).toHaveBeenCalled()
  })
})
