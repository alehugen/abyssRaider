import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { SupabaseRaidLogRepository } from './SupabaseRaidLogRepository'

const row = {
  id: 'l1',
  party_id: 'p1',
  party_name: 'PT',
  url: 'https://questlog.gg/aion-2/combat-logs/reports/x',
  created_by: 'u1',
  created_at: '2026-12-19T01:00:00Z',
  boss: null,
  author: { display_name: 'Ana' },
}

function fakeClient(result: unknown) {
  const calls: Array<[string, unknown[]]> = []
  const builder: Record<string, unknown> = {}
  for (const m of ['select', 'delete', 'eq', 'not', 'order', 'limit']) {
    builder[m] = (...args: unknown[]) => {
      calls.push([m, args])
      return builder
    }
  }
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve)
  const rpc = vi.fn(async () => result)
  return { client: { from: vi.fn(() => builder), rpc } as unknown as SupabaseClient, calls, rpc }
}

const LOG = {
  id: 'l1',
  partyId: 'p1',
  partyName: 'PT',
  url: row.url,
  createdBy: 'u1',
  authorName: 'Ana',
  createdAt: row.created_at,
  bossName: null,
}

describe('SupabaseRaidLogRepository', () => {
  it('lista os logs com link da party, do mais novo para o mais antigo', async () => {
    const { client, calls } = fakeClient({ data: [row, { ...row, id: 'l0', boss: { name: 'Eternal Ludra' } }], error: null })
    const logs = await new SupabaseRaidLogRepository(client).listForParty('p1')

    expect(calls).toContainEqual(['eq', ['party_id', 'p1']])
    expect(calls).toContainEqual(['not', ['url', 'is', null]])
    expect(calls).toContainEqual(['order', ['created_at', { ascending: false }]])
    expect(logs[0]).toEqual(LOG)
    expect(logs[1].bossName).toBe('Eternal Ludra')
  })

  it('adiciona pela função do banco', async () => {
    const { client, rpc } = fakeClient({ data: 'l2', error: null })
    expect(await new SupabaseRaidLogRepository(client).add('p1', row.url)).toBe('l2')
    expect(rpc).toHaveBeenCalledWith('add_party_log', { p_party_id: 'p1', p_url: row.url })
  })

  it('regra do banco vira DomainError com a mensagem dele', async () => {
    const { client } = fakeClient({ data: null, error: { code: 'P0001', message: 'Só o líder pode adicionar logs.' } })
    await expect(new SupabaseRaidLogRepository(client).add('p1', row.url)).rejects.toMatchObject({
      name: 'DomainError',
      message: 'Só o líder pode adicionar logs.',
    })
  })

  it('excluir sem permissão (nada apagado) avisa', async () => {
    const { client } = fakeClient({ data: [], error: null })
    await expect(new SupabaseRaidLogRepository(client).remove(LOG)).rejects.toMatchObject({ code: 'raidlogs.forbidden' })
  })

  it('avisar no Discord manda a formação da tela', async () => {
    const { client, rpc } = fakeClient({ data: 4, error: null })
    expect(await new SupabaseRaidLogRepository(client).notifyDiscord(LOG, [['c1'], ['c2']])).toBe(4)
    expect(rpc).toHaveBeenCalledWith('announce_raid_log', { p_log_id: 'l1', p_groups: [['c1'], ['c2']] })
  })
})
