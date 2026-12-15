import { describe, expect, it } from 'vitest'
import { DomainError } from '@/shared/domain/DomainError'
import { rethrow } from './rethrow'

const caught = (fn: () => never) => {
  try {
    fn()
  } catch (e) {
    return e
  }
}

describe('rethrow', () => {
  it('regra do banco (P0001) vira erro de domínio com a mensagem dele, que já vem em português', () => {
    const e = caught(() => rethrow({ code: 'P0001', message: 'A party já está completa.' }))
    expect(e).toBeInstanceOf(DomainError)
    expect((e as DomainError).message).toBe('A party já está completa.')
  })

  it('caso especial do contexto vem antes; o resto sobe como veio', () => {
    const special = (err: { code?: string }) => (err.code === '23505' ? new DomainError('dup', 'Já existe.') : undefined)
    expect((caught(() => rethrow({ code: '23505', message: 'duplicate key' }, special)) as Error).message).toBe('Já existe.')
    const raw = { code: '42501', message: 'permission denied' }
    expect(caught(() => rethrow(raw, special))).toBe(raw)
  })
})
