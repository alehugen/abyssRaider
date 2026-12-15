import { afterEach, expect, it, vi } from 'vitest'
import { readStored, writeStored } from './storage'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('lê e grava no localStorage', () => {
  writeStored('k', 'v')
  expect(readStored('k')).toBe('v')
})

it('storage bloqueado (aba anônima, cota cheia): lê null e gravar não quebra', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('SecurityError')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError')
  })
  expect(readStored('k')).toBeNull()
  expect(() => writeStored('k', 'v')).not.toThrow()
})
