import { describe, expect, it } from 'vitest'
import type { Gear, GearDetail } from './CharacterBuild'
import { compareGear, compareLevels, gearMatch, levelMatch } from './compareBuilds'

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
const side = (equipment: Gear[], levels: Record<string, number> = {}) => ({
  equipment,
  details: new Map(Object.entries(levels).map(([slot, level]) => [slot, { level } as GearDetail])),
})

describe('compareGear', () => {
  const SLOTS = ['MainHand', 'Torso', 'Boots', 'Cape', 'Belt']

  it('diz o que falta em cada espaço', () => {
    const rows = compareGear(
      SLOTS,
      side([gear('MainHand', 1), gear('Torso', 2), gear('Boots', 3, 15, 5), gear('Belt', 9)], { MainHand: 86, Torso: 86, Boots: 90 }),
      side([gear('MainHand', 11), gear('Torso', 2, 15, 3), gear('Boots', 13, 15, 5), gear('Cape', 14)], {
        MainHand: 90,
        Torso: 86,
        Boots: 86,
      }),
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

  it('anéis trocados de posição são os mesmos anéis', () => {
    const rows = compareGear(
      ['Ring1', 'Ring2'],
      side([gear('Ring1', 1, 10), gear('Ring2', 2)], { Ring1: 80, Ring2: 90 }),
      side([gear('Ring1', 2), gear('Ring2', 1, 15)], { Ring1: 90, Ring2: 80 }),
    )
    expect(rows.map((r) => [r.theirs!.itemId, r.theirsLevel, r.verdict])).toEqual([
      [1, 80, 'enchant'],
      [2, 90, 'ok'],
    ])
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
