import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { DomainError } from '@/shared/domain/DomainError'
import { SupabaseRaidEventRepository } from './SupabaseRaidEventRepository'

/** Cliente falso: insert em raid_events devolve o erro dado. */
const clientWithInsertError = (error: { code: string; message: string } | null) =>
  ({ from: () => ({ insert: async () => ({ error }) }) }) as unknown as SupabaseClient

describe('SupabaseRaidEventRepository.schedule', () => {
  it('horário que já tem raid nesta party: mensagem clara em vez de "isso já existe"', async () => {
    const repo = new SupabaseRaidEventRepository(clientWithInsertError({ code: '23505', message: 'duplicate key' }))
    const err = await repo.schedule('p1', [new Date('2030-01-01T00:00:00Z')], null).catch((e) => e)
    expect(err).toBeInstanceOf(DomainError)
    expect((err as DomainError).message).toBe('Já tem raid marcada nesse horário.')
  })

  it('regra do banco (P0001) vira erro de domínio com a mesma mensagem', async () => {
    const repo = new SupabaseRaidEventRepository(clientWithInsertError({ code: 'P0001', message: 'Escolha um horário no futuro.' }))
    await expect(repo.schedule('p1', [new Date()], null)).rejects.toMatchObject({ message: 'Escolha um horário no futuro.' })
  })
})

describe('SupabaseRaidEventRepository.update', () => {
  it('manda o horário novo e o recado para o banco', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null })
    const repo = new SupabaseRaidEventRepository({ rpc } as unknown as SupabaseClient)

    await repo.update('e1', new Date('2030-01-01T23:00:00Z'), 'levar poções')

    expect(rpc).toHaveBeenCalledWith('update_raid_event', {
      p_event_id: 'e1',
      p_starts_at: '2030-01-01T23:00:00.000Z',
      p_note: 'levar poções',
    })
  })

  it('regra do banco (P0001) vira erro de domínio com a mesma mensagem', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Já tem raid marcada nesse horário.' } })
    const repo = new SupabaseRaidEventRepository({ rpc } as unknown as SupabaseClient)
    await expect(repo.update('e1', new Date(), null)).rejects.toMatchObject({ message: 'Já tem raid marcada nesse horário.' })
  })
})

describe('SupabaseRaidEventRepository.remind', () => {
  it('manda a formação no formato do banco', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { notified: 3, discord: true }, error: null })
    const repo = new SupabaseRaidEventRepository({ rpc } as unknown as SupabaseClient)

    const r = await repo.remind('e1', [[{ memberId: 'm1' }, { open: 'healer' }]])

    expect(r).toEqual({ notified: 3, discord: true })
    expect(rpc).toHaveBeenCalledWith('send_manual_reminder', {
      p_event_id: 'e1',
      p_lineup: [[{ member_id: 'm1' }, { open: 'healer' }]],
    })
  })

  it('sem formação (party não carregou): lembra do jeito antigo', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { notified: 1, discord: false }, error: null })
    const repo = new SupabaseRaidEventRepository({ rpc } as unknown as SupabaseClient)

    await repo.remind('e1', null)

    expect(rpc).toHaveBeenCalledWith('send_manual_reminder', { p_event_id: 'e1', p_lineup: null })
  })
})
