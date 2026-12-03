import { expect, it } from 'vitest'
import { toTopBuild } from './SupabaseClassTopsRepository'

it('junta a build guardada (só ids) com os textos do idioma', () => {
  const build = toTopBuild(
    {
      equipment: [
        { slot: 41, slotName: 'Arcana1', itemId: 7, grade: 'Unique', icon: null, enchantLevel: 5, exceedLevel: 0, level: 80, skills: [{ id: 1, icon: 'i', level: 3 }], set: 'A' },
        { slot: 1, slotName: 'MainHand', itemId: 9, grade: 'Unique', icon: null, enchantLevel: 15, exceedLevel: 5, level: 102, lines: [{ id: 'CombatSpeed', value: '13%' }], skills: [], set: null },
      ],
      skills: [{ id: 1, icon: 'i', category: 'active', level: 21, equipped: true }],
      boards: [{ id: 41, open: [5] }],
    },
    {
      items: { 7: 'Chalice of Vigor', 9: 'Dagger' },
      skills: { 1: 'Ambush' },
      stats: { CombatSpeed: 'Combat Speed' },
      categories: { 7: 'Chalice' },
      sets: { A: { name: 'Primal Vigor', bonuses: [{ pieces: 2, effects: ['+60 PvE Attack'] }] } },
    },
  )
  expect(build.equipment.map((g) => [g.name, g.category, g.set?.name])).toEqual([
    ['Chalice of Vigor', 'Chalice', 'Primal Vigor'],
    ['Dagger', '', undefined],
  ])
  expect(build.equipment[1]!.lines).toEqual([{ key: 'CombatSpeed', name: 'Combat Speed', icon: null, value: 13, unit: '%' }])
  expect(build.equipment[0]!.lines).toEqual([{ key: 'skill:Ambush', name: 'Ambush', icon: 'i', value: 3, unit: '' }])
  expect(build.openNodes).toEqual([5])
  expect(build.skills).toEqual([{ name: 'Ambush', icon: 'i', category: 'active', level: 21, equipped: true }])
})
