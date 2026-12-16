import { describe, expect, it } from 'vitest'
import type { Gear, GearDetail } from './CharacterBuild'
import { compareGear, compareLevels, gearMatch, levelMatch } from './compareBuilds'
import type { GuidePiece } from './guideBuild'

const gear = (slotName: string, itemId: number, enchantLevel = 15, exceedLevel = 0): Gear => ({
  slot: 1,
  slotName,
  itemId,
  name: `Peça ${itemId}`,
  grade: 'Unique',
  icon: null,
  enchantLevel,
  exceedLevel,
})
const mine = (equipment: Gear[], levels: Record<string, number> = {}) => ({
  build: { equipment },
  details: new Map(
    Object.entries(levels).map(([slot, level]) => [slot, { level, subStats: [], skills: [] } as unknown as GearDetail]),
  ),
})
const guide = (...pieces: Array<[Gear, number]>) =>
  new Map(pieces.map(([g, level]) => [g.slotName, { gear: g, level, lines: [] } as unknown as GuidePiece]))

describe('compareGear', () => {
  it('diz o que falta em cada espaço', () => {
    const rows = compareGear(
      mine([gear('MainHand', 1), gear('Torso', 2), gear('Boots', 3, 15, 5), gear('Belt', 9)], { MainHand: 86, Torso: 86, Boots: 90 }),
      guide([gear('MainHand', 11), 90], [gear('Torso', 2, 15, 3), 86], [gear('Boots', 13, 15, 5), 86], [gear('Cape', 14), 80]),
    )
    expect(rows.map((r) => [r.slotName, r.verdict])).toEqual([
      ['MainHand', 'item'],
      ['Torso', 'enchant'],
      ['Boots', 'ok'],
      ['Cape', 'empty'],
      ['Belt', 'ok'],
    ])
    expect(gearMatch(rows)).toEqual({ done: 1, total: 4 }) // o cinto só eu tenho
  })

  it('espaço novo de arcana (a Balança da temporada 2) também é comparado, depois das outras', () => {
    const rows = compareGear(mine([gear('Arcana5', 5), gear('Arcana6', 6)]), guide([gear('Arcana6', 16), 0], [gear('Arcana7', 17), 0]))
    expect(rows.map((r) => [r.slotName, r.verdict])).toEqual([
      ['Arcana5', 'ok'],
      ['Arcana6', 'ok'],
      ['Arcana7', 'empty'],
    ])
  })

  it('anéis trocados de posição são os mesmos anéis', () => {
    const rows = compareGear(
      mine([gear('Ring1', 1, 10), gear('Ring2', 2)], { Ring1: 80, Ring2: 90 }),
      guide([gear('Ring1', 2), 90], [gear('Ring2', 1, 15), 80]),
    )
    expect(rows.map((r) => [r.theirs!.gear.itemId, r.theirs!.level, r.verdict])).toEqual([
      [1, 80, 'enchant'],
      [2, 90, 'ok'],
    ])
  })

  it('sem build a seguir, só as peças do personagem', () => {
    expect(compareGear(mine([gear('Torso', 2)])).map((r) => [r.slotName, r.theirs, r.verdict])).toEqual([['Torso', null, 'ok']])
  })
})

describe('compareLevels', () => {
  const s = (name: string, level: number) => ({ name, icon: null, level })

  it('soma a mesma skill de várias cartas e mostra primeiro o que mais falta', () => {
    const rows = compareLevels([s('Emboscada', 1), s('Emboscada', 2), s('Corte', 4)], [s('Corte', 5), s('Emboscada', 2), s('Rugido', 3)])
    expect(rows.map((r) => [r.name, r.mine, r.theirs])).toEqual([
      ['Rugido', 0, 3],
      ['Corte', 4, 5],
      ['Emboscada', 3, 2],
    ])
    expect(levelMatch(rows)).toEqual({ done: 1, total: 3 })
  })

  it('sem comparação, por nível', () => {
    expect(compareLevels([s('A', 1), s('B', 9), s('Sem nível', 0)], null)).toEqual([
      { name: 'B', icon: null, mine: 9, theirs: null },
      { name: 'A', icon: null, mine: 1, theirs: null },
    ])
  })
})
