import { describe, expect, it } from 'vitest'
import { compareBoard, countStatus, effectTotals, nodeInDirection, openingOrder, openNodeIds, type BoardNode, type DaevanionBoard } from './DaevanionBoard'

const node = (id: number, row: number, col: number, open: boolean, ...effects: string[]): BoardNode => ({
  id,
  row,
  col,
  kind: id === 0 ? 'start' : 'stat',
  effects,
  open,
})
const board = (open: number[]): DaevanionBoard => ({
  id: 41,
  nodes: [
    node(0, 2, 2, false),
    node(1, 2, 3, open.includes(1), 'PV +100'),
    node(2, 2, 4, open.includes(2), 'PV +100'),
    node(3, 1, 2, open.includes(3), 'Velocidade de Combate +1.5%'),
    node(4, 4, 2, open.includes(4), 'Ataque em JvA +3', 'Defesa em JvA +30'),
  ],
})

describe('DaevanionBoard', () => {
  it('compara nó a nó; o início conta como aberto, mas não entra nas contagens', () => {
    const nodes = compareBoard(board([1, 3]), openNodeIds(board([1, 2])))
    expect(nodes.map((n) => n.status)).toEqual(['open', 'open', 'missing', 'extra', 'closed'])
    expect(countStatus(nodes, 'open')).toBe(1)
  })

  it('sem comparação, só aberto e fechado', () => {
    expect(compareBoard(board([1])).map((n) => n.status)).toEqual(['open', 'open', 'closed', 'closed', 'closed'])
  })

  it('soma os efeitos, inclusive nós com dois e porcentagem', () => {
    expect(effectTotals(board([]).nodes)).toEqual([
      { name: 'PV', total: 200, unit: '', nodeIds: [1, 2] },
      { name: 'Ataque em JvA', total: 3, unit: '', nodeIds: [4] },
      { name: 'Defesa em JvA', total: 30, unit: '', nodeIds: [4] },
      { name: 'Velocidade de Combate', total: 1.5, unit: '%', nodeIds: [3] },
    ])
  })

  it('ordem de abertura: encosta no que já está aberto, o mais popular antes; ilha fica sem número', () => {
    const nodes = compareBoard(board([]), new Set([1, 2, 3, 4]))
    const order = openingOrder(nodes, new Map([[1, 5], [2, 9], [3, 7], [4, 10]]))
    expect([...order]).toEqual([[3, 1], [1, 2], [2, 3]])
  })

  it('setas: vai ao nó mais próximo na direção e para na borda', () => {
    const { nodes } = board([])
    const start = nodes[0]!
    expect(nodeInDirection(nodes, start, 0, 1)?.id).toBe(1)
    expect(nodeInDirection(nodes, start, 1, 0)?.id).toBe(4) // pula a casa vazia
    expect(nodeInDirection(nodes, start, 0, -1)).toBeNull()
  })
})
