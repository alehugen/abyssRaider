import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import type { CharacterBuild } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { DaevanionBoard } from '../../domain/DaevanionBoard'
import { loadBoards, loadBuild } from './buildCache'

const ref: CharacterRef = { region: 'la', serverId: 2401, id: `abc-${Math.random()}` }
const build = vi.fn(async (_ref: CharacterRef): Promise<CharacterBuild | null> => null)
const boards = vi.fn(async (_ref: CharacterRef, _ids: readonly number[]): Promise<DaevanionBoard[]> => [])

beforeEach(() => {
  vi.useFakeTimers()
  build.mockClear()
  boards.mockClear()
  overrideContainer({ characterDirectory: { ...getContainer().characterDirectory, build, boards } })
})
afterEach(() => vi.useRealTimers())

it('reaproveita a build por alguns minutos e depois busca de novo (equipamento mudou no jogo)', async () => {
  await loadBuild(ref)
  await loadBuild(ref)
  expect(build).toHaveBeenCalledTimes(1)

  vi.advanceTimersByTime(6 * 60_000)
  await loadBuild(ref)
  expect(build).toHaveBeenCalledTimes(2)
})

it('tabuleiro recém-liberado: outra lista de tabuleiros é outra consulta', async () => {
  await loadBoards(ref, [41])
  await loadBoards(ref, [41, 42])
  expect(boards).toHaveBeenCalledTimes(2)
})
