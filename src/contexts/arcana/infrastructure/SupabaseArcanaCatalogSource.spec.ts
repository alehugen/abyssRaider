import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { toObservations } from './SupabaseArcanaCatalogSource'

const names = {
  items: { 810130001: 'Cálice do Vigor', 1: 'Espada' },
  skills: { 11: 'Raio', 12: 'Bênção Calorosa' },
  categories: { 810130001: 'Cálice' },
  sets: { Arcana_A_set_001: { name: 'Vigor Primordial', bonuses: [{ pieces: 2, effects: ['+60'] }] } },
}

const row = {
  equipment: [
    { slot: 1, slotName: 'MainHand', itemId: 1, grade: 'Unique', icon: null, enchantLevel: 15, exceedLevel: 0, level: 80, skills: [], set: null },
    {
      slot: 41,
      slotName: 'Arcana1',
      itemId: 810130001,
      grade: 'Unique',
      icon: 'chalice.png',
      enchantLevel: 5,
      exceedLevel: 0,
      level: 80,
      skills: [
        { id: 11, icon: 'raio.png', level: 4 },
        { id: 12, icon: 'bencao.png', level: 3 },
      ],
      set: 'Arcana_A_set_001',
    },
  ],
  skills: [
    { id: 11, icon: 'raio-skill.png', category: 'active' as const, level: 10, equipped: true },
    { id: 12, icon: null, category: 'passive' as const, level: 8, equipped: true },
  ],
  names,
}

describe('toObservations', () => {
  it('pega só as cartas, com nomes, tipo e conjunto no idioma da tela', () => {
    const { cards } = toObservations([row])
    expect(cards).toEqual([
      {
        slot: 'Arcana1',
        itemId: 810130001,
        name: 'Cálice do Vigor',
        category: 'Cálice',
        icon: 'chalice.png',
        grade: 'Unique',
        enchant: 5,
        set: { id: 'Arcana_A_set_001', name: 'Vigor Primordial', bonuses: [{ pieces: 2, effects: ['+60'] }] },
        skills: [
          { id: 11, level: 4 },
          { id: 12, level: 3 },
        ],
      },
    ])
  })

  it('junta as skills da classe sem repetir, com o ícone da carta quando a skill não tem', () => {
    const { skills } = toObservations([row, row])
    expect(skills).toEqual([
      { id: 11, name: 'Raio', icon: 'raio-skill.png', kind: 'active' },
      { id: 12, name: 'Bênção Calorosa', icon: 'bencao.png', kind: 'passive' },
    ])
  })

  it('ignora top sem nomes coletados', () => {
    expect(toObservations([{ ...row, names: null }])).toEqual({ cards: [], skills: [] })
  })
})

describe('SupabaseArcanaCatalogSource', () => {
  it('lê só equipamento e skills dos tops da classe, no idioma da tela', async () => {
    const calls: Array<[string, unknown[]]> = []
    const builder: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'not', 'gte', 'order', 'limit']) {
      builder[m] = (...args: unknown[]) => {
        calls.push([m, args])
        return builder
      }
    }
    builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [row], error: null }).then(resolve)
    const { SupabaseArcanaCatalogSource } = await import('./SupabaseArcanaCatalogSource')
    const source = new SupabaseArcanaCatalogSource({ from: vi.fn(() => builder) } as unknown as SupabaseClient)

    const result = await source.observe('Cleric')

    expect(calls[0]).toEqual(['select', ['equipment:build->equipment, skills:build->skills, names:names->pt']])
    expect(calls).toContainEqual(['eq', ['class_name', 'Cleric']])
    // Sempre os mesmos tops (os de maior item level), não 200 quaisquer a cada carregamento.
    expect(calls).toContainEqual(['order', ['item_level', { ascending: false, nullsFirst: false }]])
    expect(result.cards).toHaveLength(1)
  })
})
