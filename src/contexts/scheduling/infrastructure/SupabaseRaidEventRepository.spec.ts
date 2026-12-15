import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { SupabaseRaidEventRepository } from './SupabaseRaidEventRepository'

/** Cliente falso: upsert em raid_events devolve o erro dado e guarda os argumentos. */
function clientWithUpsert(error: { code: string; message: string } | null) {
  const upsert = vi.fn(async () => ({ error }))
  return { upsert, client: { from: () => ({ upsert }) } as unknown as SupabaseClient }
}

describe('SupabaseRaidEventRepository.schedule', () => {
  it('data que já tem raid (ex.: criada pela recorrência) é pulada, sem derrubar as outras', async () => {
    const { client, upsert } = clientWithUpsert(null)
    await new SupabaseRaidEventRepository(client).schedule('p1', [new Date('2030-01-01T00:00:00Z'), new Date('2030-01-02T00:00:00Z')], 'x')
    expect(upsert).toHaveBeenCalledWith(
      [
        { party_id: 'p1', starts_at: '2030-01-01T00:00:00.000Z', note: 'x' },
        { party_id: 'p1', starts_at: '2030-01-02T00:00:00.000Z', note: 'x' },
      ],
      { onConflict: 'party_id,starts_at', ignoreDuplicates: true },
    )
  })

  it('regra do banco (P0001) vira erro de domínio com a mesma mensagem', async () => {
    const { client } = clientWithUpsert({ code: 'P0001', message: 'Escolha um horário no futuro.' })
    await expect(new SupabaseRaidEventRepository(client).schedule('p1', [new Date()], null)).rejects.toMatchObject({
      message: 'Escolha um horário no futuro.',
    })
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
