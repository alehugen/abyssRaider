import { describe, expect, it } from 'vitest'
import { pickCohort, typicalBuild, type ClassTop, type TopBuild } from './ClassTop'
import type { Region } from './Character'

const top = (topId: number, region: Region, itemLevel: number): ClassTop => ({
  topId,
  syncedAt: new Date(),
  character: { id: `c${topId}`, name: `T${topId}`, faction: 'elyos', className: 'Assassin', level: 45, region, serverId: 1, serverName: 'Siel', itemLevel },
})
const many = (n: number, region: Region, from = 0) => Array.from({ length: n }, (_, i) => top(from + i, region, 3000 + i))

describe('pickCohort', () => {
  it('10 maiores item levels da região, sem o próprio personagem', () => {
    const cohort = pickCohort(many(12, 'la'), 'la', 'c11')!
    expect(cohort.scope).toBe('region')
    expect(cohort.tops.map((t) => t.topId)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
  })

  it('região com poucos: todas juntas; poucos no total: sem comparação', () => {
    const cohort = pickCohort([...many(4, 'la'), ...many(3, 'eu', 20)], 'la', 'x')!
    expect([cohort.scope, cohort.tops.length]).toEqual(['global', 7])
    expect(pickCohort(many(4, 'la'), 'la', 'x')).toBeNull()
  })
})

const piece = (slotName: string, itemId: number, over: Partial<TopBuild['equipment'][number]> = {}): TopBuild['equipment'][number] => ({
  slot: 1,
  slotName,
  itemId,
  name: `Peça ${itemId}`,
  grade: 'Unique',
  icon: null,
  enchantLevel: 15,
  exceedLevel: 0,
  level: 100,
  category: '',
  skills: [],
  set: null,
  lines: [],
  ...over,
})
const build = (over: Partial<TopBuild>): TopBuild => ({ equipment: [], skills: [], boards: [], ...over })
const typical = (...builds: TopBuild[]) => typicalBuild(builds.map((b, i) => ({ topId: i + 1, build: b })))
const skill = (name: string, level: number) => ({ name, icon: null, level })
const known = (name: string, level: number, equipped = true) => ({ ...skill(name, level), category: 'active' as const, equipped })

describe('typicalBuild', () => {
  it('peça mais usada, com o encantamento mediano de quem usa', () => {
    const t = typical(
      build({ equipment: [piece('MainHand', 1, { exceedLevel: 5 })] }),
      build({ equipment: [piece('MainHand', 2, { exceedLevel: 2 })] }),
      build({ equipment: [piece('MainHand', 2, { exceedLevel: 4 })] }),
      build({ equipment: [piece('MainHand', 2, { exceedLevel: 3 })] }),
    )
    expect(t.equipment[0]).toMatchObject({ itemId: 2, enchantLevel: 15, exceedLevel: 3 })
    expect(t.wearers.get('MainHand')).toEqual({ count: 3, topId: 2 })
  })

  it('anéis em ordem trocada contam como os mesmos', () => {
    const t = typical(
      build({ equipment: [piece('Ring1', 1), piece('Ring2', 2)] }),
      build({ equipment: [piece('Ring1', 2), piece('Ring2', 1)] }),
    )
    expect(t.equipment.map((g) => [g.slotName, g.itemId, t.wearers.get(g.slotName)!.count])).toEqual([
      ['Ring1', 2, 2],
      ['Ring2', 1, 2],
    ])
  })

  it('arcanas: skills que mais saem no espaço e conjunto recontado', () => {
    const set = (equipped: number) => ({ name: 'Vigor', equipped, bonuses: [] })
    const t = typical(
      build({ equipment: [piece('Arcana1', 1, { set: set(1), skills: [skill('A', 3), skill('B', 1)] }), piece('Arcana2', 5, { set: set(1) })] }),
      build({ equipment: [piece('Arcana1', 1, { set: set(1), skills: [skill('A', 4), skill('C', 4)] }), piece('Arcana2', 5, { set: set(1) })] }),
      build({ equipment: [piece('Arcana1', 1, { set: set(1), skills: [skill('A', 4), skill('C', 2)] }), piece('Arcana2', 5, { set: set(1) })] }),
    )
    expect(t.details.get('Arcana1')!.skills).toEqual([skill('A', 4), skill('C', 4)])
    expect(t.details.get('Arcana1')!.set!.equipped).toBe(2)
  })

  it('nós que a maioria abre e nível mediano de skill, com ausência valendo zero', () => {
    const t = typical(
      build({ boards: [{ id: 41, open: [1, 2] }], skills: [known('A', 20), known('Rara', 9)] }),
      build({ boards: [{ id: 41, open: [1, 2] }], skills: [known('A', 22)] }),
      build({ boards: [{ id: 41, open: [1, 3] }], skills: [known('A', 21, false)] }),
      build({ boards: [{ id: 41, open: [1] }], skills: [known('A', 21)] }),
    )
    expect([...t.openNodes.get(41)!]).toEqual([1]) // metade não é maioria
    expect(t.nodeCount.get(2)).toBe(2)
    expect(t.skills).toEqual([{ ...skill('A', 21), category: 'active' }])
    expect([...t.onBar]).toEqual([['A', 3], ['Rara', 1]])
  })
})
