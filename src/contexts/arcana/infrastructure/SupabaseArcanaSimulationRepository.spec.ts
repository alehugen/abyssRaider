import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { SupabaseArcanaSimulationRepository } from './SupabaseArcanaSimulationRepository'

const row = {
  id: 's1',
  name: 'PvE',
  class_name: 'Cleric',
  setup: { enchant: 5, targets: { '101': 12 }, series: { Arcana1: 'Arcana_A_set_001' } },
  updated_at: '2026-12-15T12:00:00Z',
}

/** Cliente falso: cada método do query builder devolve o próprio builder; o fim resolve `result`. */
function fakeClient(result: unknown) {
  const calls: Array<[string, unknown[]]> = []
  const builder: Record<string, unknown> = {}
  for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'maybeSingle', 'single']) {
    builder[m] = (...args: unknown[]) => {
      calls.push([m, args])
      return builder
    }
  }
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve)
  const from = vi.fn(() => builder)
  return { client: { from } as unknown as SupabaseClient, calls, from }
}

describe('SupabaseArcanaSimulationRepository', () => {
  it('lista da mais recente para a mais antiga e converte a linha', async () => {
    const { client, calls, from } = fakeClient({ data: [row], error: null })
    const list = await new SupabaseArcanaSimulationRepository(client).list()

    expect(from).toHaveBeenCalledWith('arcana_simulations')
    expect(calls).toContainEqual(['order', ['updated_at', { ascending: false }]])
    expect(list).toEqual([
      {
        id: 's1',
        name: 'PvE',
        className: 'Cleric',
        setup: { enchant: 5, targets: { 101: 12 }, series: { Arcana1: 'Arcana_A_set_001' } },
        updatedAt: '2026-12-15T12:00:00Z',
      },
    ])
  })

  it('setup incompleto (gravado por versão antiga) vira o padrão', async () => {
    const { client } = fakeClient({ data: { ...row, setup: {} }, error: null })
    const sim = await new SupabaseArcanaSimulationRepository(client).get('s1')
    expect(sim?.setup).toEqual({ enchant: 0, targets: {}, series: {} })
  })

  it('grava no formato do banco', async () => {
    const { client, calls } = fakeClient({ data: row, error: null })
    await new SupabaseArcanaSimulationRepository(client).create({
      name: 'PvE',
      className: 'Cleric',
      setup: { enchant: 5, targets: { 101: 12 }, series: {} },
    })
    expect(calls[0]).toEqual(['insert', [{ name: 'PvE', class_name: 'Cleric', setup: { enchant: 5, targets: { 101: 12 }, series: {} } }]])
  })

  it('atualiza só nome, classe e configuração (a data de edição é do banco)', async () => {
    const { client, calls } = fakeClient({ data: row, error: null })
    await new SupabaseArcanaSimulationRepository(client).update('s1', {
      name: 'PvE',
      className: 'Cleric',
      setup: { enchant: 5, targets: {}, series: {} },
    })
    expect(calls[0]).toEqual(['update', [{ name: 'PvE', class_name: 'Cleric', setup: { enchant: 5, targets: {}, series: {} } }]])
    expect(calls).toContainEqual(['eq', ['id', 's1']])
  })

  it('simulação excluída (em outra aba) não volta: avisa para salvar como nova', async () => {
    const { client } = fakeClient({ data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } })
    await expect(
      new SupabaseArcanaSimulationRepository(client).update('s1', { name: 'x', className: 'Cleric', setup: { enchant: 0, targets: {}, series: {} } }),
    ).rejects.toMatchObject({ name: 'DomainError', message: 'Esta simulação não existe mais. Use "Salvar como nova".' })
  })

  it('erro de regra do banco vira erro de domínio com a mensagem dele', async () => {
    const { client } = fakeClient({ data: null, error: { code: 'P0001', message: 'Limite de 50 simulações por conta.' } })
    await expect(
      new SupabaseArcanaSimulationRepository(client).create({ name: 'x', className: 'Cleric', setup: { enchant: 0, targets: {}, series: {} } }),
    ).rejects.toMatchObject({ name: 'DomainError', message: 'Limite de 50 simulações por conta.' })
  })
})
