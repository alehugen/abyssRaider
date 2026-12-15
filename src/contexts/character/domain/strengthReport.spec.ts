import { describe, expect, it } from 'vitest'
import type { CharacterBuild } from './CharacterBuild'
import type { BoardNode } from './DaevanionBoard'
import type { GuideBuild } from './guideBuild'
import { strengthReport } from './strengthReport'

const node = (id: number, open: boolean): BoardNode => ({ id, row: 0, col: id, kind: 'stat', effects: [], open })

const build = (daevanion: CharacterBuild['daevanion']): CharacterBuild => ({
  itemLevel: 3000,
  stats: [],
  daevanion,
  titles: [],
  equipment: [],
  pet: null,
  wing: null,
  skills: [],
})

const guide: GuideBuild = {
  name: 'Tops',
  size: 10,
  pieces: new Map(),
  skills: [],
  onBar: new Map(),
  openNodes: new Set([1, 2, 11]),
  nodeCount: new Map(),
  boards: [
    { id: 41, name: 'Nezakan', nodes: [node(1, true), node(2, true)] },
    { id: 42, name: 'Zikel', nodes: [node(11, true)] },
  ],
}

describe('strengthReport: tabuleiros de Daevanion', () => {
  it('tabuleiro liberado que não carregou fica de fora, sem nós "faltando" falsos', () => {
    const report = strengthReport(
      { build: build([{ id: 41, name: 'Nezakan', icon: null, openNodes: 2, totalNodes: 2 }]), details: new Map(), boards: [] },
      guide,
    )
    expect(report.boards.map((b) => b.id)).toEqual([42])
    expect(report.steps.some((s) => s.kind === 'daevanion' && s.title.includes('Nezakan'))).toBe(false)
  })

  it('tabuleiro que o personagem ainda não liberou aparece todo fechado', () => {
    const report = strengthReport({ build: build([]), details: new Map(), boards: [] }, guide)
    const zikel = report.boards.find((b) => b.id === 42)!
    expect(zikel.nodes.map((n) => n.status)).toEqual(['missing'])
  })
})
