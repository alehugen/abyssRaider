import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { SupabaseRaidLogRepository } from './SupabaseRaidLogRepository'

const row = {
  id: 'l1',
  party_id: 'p1',
  party_name: 'PT',
  boss_id: 'ludra-rahu',
  difficulty: 'normal',
  fought_at: '2026-12-18T21:00:00Z',
  duration_seconds: 272,
  url: 'https://shugo.gg/x',
  image_path: null,
  note: null,
  created_by: 'u1',
  boss: { name: 'Isolation Specialist Rahu', sort_order: 20 },
  author: { display_name: 'Ana' },
  entries: [
    { character_id: 'c2', owner_id: 'u2', dps: null, character: { name: 'Bia', class_name: 'Cleric' } },
    { character_id: 'c1', owner_id: 'u1', dps: 150000, character: { name: 'Ana', class_name: 'Sorcerer' } },
    { character_id: 'c3', owner_id: 'u3', dps: 90000, character: { name: 'Caio', class_name: 'Ranger' } },
  ],
}

function fakeClient(result: unknown, storage: Record<string, unknown> = {}) {
  const calls: Array<[string, unknown[]]> = []
  const builder: Record<string, unknown> = {}
  for (const m of ['select', 'delete', 'eq', 'order', 'limit']) {
    builder[m] = (...args: unknown[]) => {
      calls.push([m, args])
      return builder
    }
  }
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve)
  const from = vi.fn(() => builder)
  const rpc = vi.fn(async () => result)
  const bucket = vi.fn(() => storage)
  return { client: { from, rpc, storage: { from: bucket } } as unknown as SupabaseClient, calls, from, rpc, bucket }
}

describe('SupabaseRaidLogRepository', () => {
  it('converte a linha e ordena os participantes pelo DPS', async () => {
    const { client, calls } = fakeClient({ data: [row], error: null })
    const [log] = await new SupabaseRaidLogRepository(client).listForParty('p1')

    expect(calls).toContainEqual(['eq', ['party_id', 'p1']])
    expect(log).toMatchObject({
      id: 'l1',
      partyId: 'p1',
      bossName: 'Isolation Specialist Rahu',
      bossOrder: 20,
      durationSeconds: 272,
      authorName: 'Ana',
    })
    expect(log.entries.map((e) => [e.name, e.dps])).toEqual([
      ['Ana', 150000],
      ['Caio', 90000],
      ['Bia', null],
    ])
  })

  it('"Meus logs" filtra pelas entradas da conta e traz todos os participantes', async () => {
    const { client, calls } = fakeClient({ data: [row], error: null })
    const logs = await new SupabaseRaidLogRepository(client).listMine('u2')

    expect(String(calls.find(([m]) => m === 'select')?.[1][0])).toContain('mine:raid_log_entries!inner(owner_id)')
    expect(calls).toContainEqual(['eq', ['mine.owner_id', 'u2']])
    expect(logs[0].entries).toHaveLength(3)
  })

  it('grava pela função do banco', async () => {
    const { client, rpc } = fakeClient({ data: 'l1', error: null })
    const id = await new SupabaseRaidLogRepository(client).save(
      'p1',
      {
        bossId: 'ludra-rahu',
        difficulty: 'hard',
        foughtAt: '2026-12-18T21:00:00Z',
        durationSeconds: null,
        url: null,
        imagePath: 'p1/a.webp',
        note: 'gg',
        entries: [{ characterId: 'c1', dps: 10 }],
      },
      'l1',
    )
    expect(id).toBe('l1')
    expect(rpc).toHaveBeenCalledWith('save_raid_log', {
      p_id: 'l1',
      p_party_id: 'p1',
      p_boss_id: 'ludra-rahu',
      p_difficulty: 'hard',
      p_fought_at: '2026-12-18T21:00:00Z',
      p_duration_seconds: null,
      p_url: null,
      p_image_path: 'p1/a.webp',
      p_note: 'gg',
      p_entries: [{ character_id: 'c1', dps: 10 }],
    })
  })

  it('regra do banco vira erro de domínio', async () => {
    const { client } = fakeClient({ data: null, error: { code: 'P0001', message: 'Só membros da party podem enviar logs.' } })
    await expect(
      new SupabaseRaidLogRepository(client).save('p1', {
        bossId: 'x',
        difficulty: 'easy',
        foughtAt: '',
        durationSeconds: null,
        url: 'https://a.b',
        imagePath: null,
        note: null,
        entries: [],
      }),
    ).rejects.toMatchObject({ name: 'DomainError', message: 'Só membros da party podem enviar logs.' })
  })

  it('excluir sem permissão (nada apagado) avisa', async () => {
    const { client } = fakeClient({ data: [], error: null })
    const repo = new SupabaseRaidLogRepository(client)
    const [log] = await new SupabaseRaidLogRepository(fakeClient({ data: [row], error: null }).client).listForParty('p1')
    await expect(repo.remove(log)).rejects.toMatchObject({ code: 'raidlogs.forbidden' })
  })

  it('excluir apaga o print junto', async () => {
    const remove = vi.fn(async () => ({ error: null }))
    const { client, bucket } = fakeClient({ data: [{ id: 'l1' }], error: null }, { remove })
    const [log] = await new SupabaseRaidLogRepository(fakeClient({ data: [row], error: null }).client).listForParty('p1')
    await new SupabaseRaidLogRepository(client).remove({ ...log, imagePath: 'p1/a.webp' })
    expect(bucket).toHaveBeenCalledWith('raid-logs')
    expect(remove).toHaveBeenCalledWith(['p1/a.webp'])
  })

  it('sobe o print na pasta da party com a extensão do tipo', async () => {
    const upload = vi.fn(async () => ({ error: null }))
    const { client } = fakeClient(null, { upload })
    const path = await new SupabaseRaidLogRepository(client).uploadImage('p1', new Blob(['x'], { type: 'image/webp' }))
    expect(path).toMatch(/^p1\/[0-9a-f-]{36}\.webp$/)
    expect(upload).toHaveBeenCalledWith(path, expect.any(Blob), { contentType: 'image/webp', upsert: false })
  })

  it('avisar no Discord manda a formação e um link do print que dura (o Discord busca a imagem depois)', async () => {
    const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: 'https://x.supabase.co/storage/v1/object/sign/raid-logs/p1/a.webp?token=t' }, error: null }))
    const { client, rpc } = fakeClient({ data: 3, error: null }, { createSignedUrl })
    const [log] = await new SupabaseRaidLogRepository(fakeClient({ data: [row], error: null }).client).listForParty('p1')

    const n = await new SupabaseRaidLogRepository(client).notifyDiscord({ ...log, imagePath: 'p1/a.webp' }, [['c1'], ['c2', 'c3']])
    expect(n).toBe(3)
    expect(createSignedUrl).toHaveBeenCalledWith('p1/a.webp', 365 * 24 * 3600)
    expect(rpc).toHaveBeenCalledWith('announce_raid_log', {
      p_log_id: 'l1',
      p_groups: [['c1'], ['c2', 'c3']],
      p_image_url: 'https://x.supabase.co/storage/v1/object/sign/raid-logs/p1/a.webp?token=t',
    })
  })

  it('avisar sem print e sem formação', async () => {
    const { client, rpc, bucket } = fakeClient({ data: 0, error: null })
    const [log] = await new SupabaseRaidLogRepository(fakeClient({ data: [row], error: null }).client).listForParty('p1')
    await new SupabaseRaidLogRepository(client).notifyDiscord(log, null)
    expect(bucket).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith('announce_raid_log', { p_log_id: 'l1', p_groups: null, p_image_url: null })
  })

  it('erro do aviso sobe com a mensagem do banco', async () => {
    const { client } = fakeClient({ data: null, error: { code: 'P0001', message: 'O líder ainda não configurou os avisos no Discord desta party.' } })
    const [log] = await new SupabaseRaidLogRepository(fakeClient({ data: [row], error: null }).client).listForParty('p1')
    await expect(new SupabaseRaidLogRepository(client).notifyDiscord(log, null)).rejects.toMatchObject({
      message: 'O líder ainda não configurou os avisos no Discord desta party.',
    })
  })
})
