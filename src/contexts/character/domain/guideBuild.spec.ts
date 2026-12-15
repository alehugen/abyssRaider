import { describe, expect, it } from 'vitest'
import type { CharacterBuild, GearDetail } from './CharacterBuild'
import type { TopBuild } from './ClassTop'
import { skillLine, statLine } from './gearLines'
import { playerBuild, typicalBuild } from './guideBuild'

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
  set: null,
  lines: [],
  ...over,
})
const build = (over: Partial<TopBuild>): TopBuild => ({ equipment: [], skills: [], openNodes: [], ...over })
const owner = (i: number) => ({ region: 'la' as const, serverId: 1, id: `t${i}` })
const typical = (...builds: TopBuild[]) => typicalBuild(builds.map((b, i) => ({ character: owner(i + 1), build: b })))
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
    const weapon = t.pieces.get('MainHand')!
    expect(weapon.gear).toMatchObject({ itemId: 2, enchantLevel: 15, exceedLevel: 3 })
    expect([weapon.count, t.size, weapon.owner.id]).toEqual([3, 4, 't2'])
  })

  it('anéis em ordem trocada contam como os mesmos', () => {
    const t = typical(
      build({ equipment: [piece('Ring1', 1), piece('Ring2', 2)] }),
      build({ equipment: [piece('Ring1', 2), piece('Ring2', 1)] }),
    )
    expect([...t.pieces].map(([slot, p]) => [slot, p.gear.slotName, p.gear.itemId, p.count])).toEqual([
      ['Ring1', 'Ring1', 2, 2],
      ['Ring2', 'Ring2', 1, 2],
    ])
  })

  it('arcanas: skills que mais saem no espaço (empate: a de nível maior) e conjunto recontado', () => {
    const set = { name: 'Vigor', equipped: 1, bonuses: [] }
    const cards = (...skills: Array<[string, number]>) =>
      build({
        equipment: [
          piece('Arcana1', 1, { set, lines: skills.map(([name, level]) => skillLine(skill(name, level))) }),
          piece('Arcana2', 5, { set }),
        ],
      })
    const card = typical(cards(['A', 3], ['B', 1]), cards(['A', 4], ['C', 4]), cards(['A', 4], ['D', 2])).pieces.get('Arcana1')!
    expect(card.skills).toEqual([skill('A', 4), skill('C', 4)])
    expect(card.set!.equipped).toBe(2)
  })

  it('nós que a maioria abre e nível mediano de skill, com ausência valendo zero', () => {
    const t = typical(
      build({ openNodes: [1, 2], skills: [known('A', 20), known('Rara', 9)] }),
      build({ openNodes: [1, 2], skills: [known('A', 22)] }),
      build({ openNodes: [1, 3], skills: [known('A', 21, false)] }),
      build({ openNodes: [1], skills: [known('A', 21)] }),
    )
    expect([...t.openNodes]).toEqual([1]) // metade não é maioria
    expect(t.nodeCount.get(2)).toBe(2)
    expect(t.skills).toEqual([{ ...skill('A', 21), category: 'active' }])
    expect([...t.onBar]).toEqual([['A', 3], ['Rara', 1]])
  })

  it('passiva não conta como "na barra" (igual a um jogador só)', () => {
    const passive = { ...skill('Emboscada', 5), category: 'passive' as const, equipped: true }
    const t = typical(build({ skills: [known('A', 20), passive] }), build({ skills: [passive] }))
    expect([...t.onBar]).toEqual([['A', 1]])
  })
})

it('playerBuild: a build de um jogador na mesma forma, com as linhas dele como ideais', () => {
  const detail = { level: 90, category: 'Adaga', skills: [], set: null, subStats: [{ id: 'Speed', name: 'Velocidade', value: '13%' }] }
  const guide = playerBuild(
    { ...owner(1), name: 'Dreger' },
    {
      equipment: [piece('MainHand', 1), piece('Torso', 2)],
      daevanion: [{ id: 41, name: 'Nezekan', icon: null, openNodes: 1, totalNodes: 2 }],
      skills: [{ ...known('Emboscada', 21), id: 1 }, { ...known('Passiva', 9), id: 2, category: 'passive' }],
    } as unknown as CharacterBuild,
    new Map([['MainHand', detail as unknown as GearDetail]]),
    [{ id: 41, nodes: [{ id: 7, row: 1, col: 1, kind: 'stat', effects: [], open: true }, { id: 8, row: 1, col: 2, kind: 'stat', effects: [], open: false }] }],
  )
  expect([guide.name, guide.size]).toEqual(['Dreger', 0])
  expect(guide.pieces.get('MainHand')).toMatchObject({ level: 90, owner: { id: 't1' }, lines: [{ ...statLine('Speed', 'Velocidade', '13%'), count: 1 }] })
  expect(guide.pieces.get('Torso')).toMatchObject({ level: null, lines: [] }) // o detalhe não carregou
  expect([...guide.onBar.keys()]).toEqual(['Emboscada']) // passiva não vai na barra
  expect([...guide.openNodes]).toEqual([7])
  expect(guide.boards[0]!.name).toBe('Nezekan')
})
