import { describe, expect, it } from 'vitest'
import { activeSets, buildCatalog, type ObservedCard, type ObservedSkill } from './ArcanaCatalog'

const skills: ObservedSkill[] = [
  { id: 1, name: 'Bolt', icon: 'bolt.png', kind: 'active' },
  { id: 2, name: 'Divine Aura', icon: null, kind: 'active' },
  { id: 3, name: 'Condemnation', icon: null, kind: 'active' },
  { id: 4, name: 'Warm Benediction', icon: null, kind: 'passive' },
  { id: 5, name: 'Heal Block', icon: null, kind: 'passive' },
  { id: 9, name: 'Stigma (fora das cartas)', icon: null, kind: 'active' },
]

const vigor = { id: 'Arcana_A_set_001', name: 'Primal Vigor', bonuses: [{ pieces: 2, effects: ['+60 PvE Attack'] }, { pieces: 4, effects: ['+150 PvE Attack'] }] }
const magic = { id: 'Arcana_A_set_002', name: 'Magic Armor', bonuses: [{ pieces: 2, effects: ['MP'] }] }

const card = (over: Partial<ObservedCard>): ObservedCard => ({
  slot: 'Arcana1',
  itemId: 810130001,
  name: 'Chalice of Vigor',
  category: 'Chalice',
  icon: 'chalice.png',
  enchant: 5,
  set: vigor,
  skills: [],
  ...over,
})

const cards: ObservedCard[] = [
  // Cálice: ativas e passivas, então aceita qualquer skill que já apareceu nas cartas.
  card({ skills: [{ id: 1, level: 4 }, { id: 4, level: 3 }, { id: 3, level: 1 }, { id: 5, level: 1 }] }),
  card({ itemId: 810130002, name: 'Chalice of Magic', set: magic, enchant: 3, skills: [{ id: 1, level: 2 }, { id: 3, level: 2 }, { id: 4, level: 2 }, { id: 5, level: 1 }] }),
  // Pergaminho: só ativas.
  card({ slot: 'Arcana2', itemId: 810230001, name: 'Parchment of Vigor', category: 'Parchment', skills: [{ id: 1, level: 4 }, { id: 3, level: 3 }, { id: 2, level: 1 }] }),
  // Sino: só passivas, carta Rara (2 linhas, +3).
  card({ slot: 'Arcana4', itemId: 810450001, name: 'Bell of Vigor', category: 'Bell', enchant: 3, skills: [{ id: 4, level: 4 }, { id: 5, level: 1 }] }),
]

describe('buildCatalog', () => {
  const catalog = buildCatalog(cards, skills)!

  it('sem cartas observadas não há catálogo', () => {
    expect(buildCatalog([], skills)).toBeNull()
  })

  it('lista só as skills que aparecem em cartas, ativas antes das passivas', () => {
    expect(catalog.skills.map((s) => s.id)).toEqual([1, 2, 3, 4, 5])
    expect(catalog.skills[0]).toEqual({ id: 1, name: 'Bolt', icon: 'bolt.png', kind: 'active' })
  })

  it('cada espaço traz as skills vistas nele, na ordem dos espaços', () => {
    expect(catalog.slots.map((s) => [s.slot, s.label])).toEqual([
      ['Arcana1', 'Chalice'],
      ['Arcana2', 'Parchment'],
      ['Arcana4', 'Bell'],
    ])
    expect(catalog.slots[1]!.pool).toEqual([1, 2, 3])
    expect(catalog.slots[2]!.pool).toEqual([4, 5])
  })

  it('espaço com ativas e passivas aceita qualquer skill das cartas', () => {
    expect(catalog.slots[0]!.pool).toEqual([1, 2, 3, 4, 5])
  })

  it('separa as séries de cada espaço, com o conjunto de cada uma', () => {
    expect(catalog.slots[0]!.series.map((s) => [s.setId, s.cardName])).toEqual([
      ['Arcana_A_set_001', 'Chalice of Vigor'],
      ['Arcana_A_set_002', 'Chalice of Magic'],
    ])
    expect(catalog.sets.get('Arcana_A_set_001')).toEqual({ name: 'Primal Vigor', bonuses: vigor.bonuses })
  })

  it('usa as regras confirmadas da carta Única quando os dados não mostram mais que isso', () => {
    expect(catalog.rules).toEqual({ lines: 4, enchant: 5, maxLineLevel: 4 })
  })

  it('adota um limite maior se aparecer depois de um patch (em várias cartas)', () => {
    const plus6 = card({ enchant: 6, skills: [{ id: 1, level: 5 }, { id: 3, level: 3 }, { id: 4, level: 1 }, { id: 5, level: 1 }] })
    const patched = buildCatalog([plus6, plus6, plus6], skills)!
    expect(patched.rules).toEqual({ lines: 4, enchant: 6, maxLineLevel: 5 })
  })

  it('uma carta só com dado estranho não muda a carta de todo mundo', () => {
    // Encantamento veio 0 com os níveis de uma +5: pareceria uma carta de 9 linhas.
    const odd = card({ enchant: 0, skills: [{ id: 1, level: 4 }, { id: 3, level: 3 }, { id: 4, level: 1 }, { id: 5, level: 1 }] })
    expect(buildCatalog([...cards, odd], skills)!.rules).toEqual({ lines: 4, enchant: 5, maxLineLevel: 4 })
  })
})

describe('buildCatalog: raridade da carta', () => {
  it('a carta do simulador tem a raridade que os tops usam (Épica na temporada 2), vista em várias cartas', () => {
    const epic = card({ grade: 'Epic', skills: [{ id: 1, level: 4 }, { id: 3, level: 3 }, { id: 4, level: 1 }, { id: 5, level: 1 }] })
    expect(buildCatalog([...cards, epic, epic, epic], skills)!.grade).toBe('Epic')
    // Uma só (dado estranho) não muda a carta de ninguém; sem raridade nos dados, Única.
    expect(buildCatalog([...cards, epic], skills)!.grade).toBe('Unique')
  })
})

describe('activeSets', () => {
  it('conta as cartas de cada série e marca os bônus que já valem', () => {
    const { sets } = buildCatalog(cards, skills)!
    const result = activeSets({ Arcana1: vigor.id, Arcana2: vigor.id, Arcana4: magic.id, Arcana5: 'desconhecido' }, sets)
    expect(result).toEqual([
      { setId: vigor.id, name: 'Primal Vigor', pieces: 2, bonuses: [{ pieces: 2, effects: ['+60 PvE Attack'], active: true }, { pieces: 4, effects: ['+150 PvE Attack'], active: false }] },
      { setId: magic.id, name: 'Magic Armor', pieces: 1, bonuses: [{ pieces: 2, effects: ['MP'], active: false }] },
    ])
  })
})
