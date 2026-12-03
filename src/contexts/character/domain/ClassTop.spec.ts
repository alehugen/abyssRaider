import { describe, expect, it } from 'vitest'
import { pickCohort, type ClassTop } from './ClassTop'
import type { Region } from './Character'

const top = (topId: number, region: Region, itemLevel: number): ClassTop => ({
  topId,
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
