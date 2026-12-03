/**
 * Tabuleiro de Daevanion. Personagens da mesma classe têm os mesmos tabuleiros,
 * com os mesmos ids de nó: por isso dá para comparar nó a nó.
 */
export interface BoardNode {
  id: number
  row: number
  col: number
  kind: 'start' | 'skill' | 'stat'
  /** "Ataque Adicional +3", "Emboscada +1" (texto do jogo); alguns nós têm dois. */
  effects: string[]
  open: boolean
}

export interface DaevanionBoard {
  id: number
  nodes: BoardNode[]
}

/** open = você abriu; missing = só o outro abriu; extra = só você abriu; closed = ninguém. */
export type NodeStatus = 'open' | 'missing' | 'extra' | 'closed'
export type ComparedNode = BoardNode & { status: NodeStatus }

export const openNodeIds = (board: DaevanionBoard): Set<number> =>
  new Set(board.nodes.filter((n) => n.open).map((n) => n.id))

/** `theirs` = nós que o outro abriu; sem ele, só diz o que está aberto e fechado. */
export function compareBoard(mine: DaevanionBoard, theirs?: ReadonlySet<number>): ComparedNode[] {
  return mine.nodes.map((n) => {
    let status: NodeStatus = n.open ? 'open' : 'closed'
    // O nó inicial vem sempre fechado da API, mas é de onde todo caminho sai.
    if (n.kind === 'start') status = 'open'
    else if (theirs && n.open !== theirs.has(n.id)) status = n.open ? 'extra' : 'missing'
    return { ...n, status }
  })
}

export const isLit = (n: ComparedNode): boolean => n.status === 'open' || n.status === 'extra'

export function countStatus(nodes: readonly ComparedNode[], status: NodeStatus): number {
  return nodes.filter((n) => n.kind !== 'start' && n.status === status).length
}

export interface EffectTotal {
  name: string
  total: number
  unit: '%' | ''
  nodeIds: number[]
}

/** "PV +100" -> PV, 100; texto fora do formato fica inteiro no nome, valendo 0. */
export function parseEffect(effect: string): { name: string; value: number; unit: '%' | '' } {
  const m = /^(.+) \+([\d.]+)(%?)$/.exec(effect)
  return m ? { name: m[1]!, value: Number(m[2]), unit: m[3] as '%' | '' } : { name: effect, value: 0, unit: '' }
}

/** Soma dos efeitos de um grupo de nós, dos que aparecem em mais nós para os que aparecem em menos. */
export function effectTotals(nodes: readonly BoardNode[]): EffectTotal[] {
  const totals = new Map<string, EffectTotal>()
  for (const node of nodes) {
    for (const effect of node.effects) {
      const { name, value, unit } = parseEffect(effect)
      const key = name + unit
      const t = totals.get(key) ?? { name, total: 0, unit, nodeIds: [] }
      // Uma casa decimal basta no jogo; arredondar evita 0,1 + 0,2.
      t.total = Math.round((t.total + value) * 10) / 10
      t.nodeIds.push(node.id)
      totals.set(key, t)
    }
  }
  return [...totals.values()].sort((a, b) => b.nodeIds.length - a.nodeIds.length || a.name.localeCompare(b.name))
}

/** Nó mais próximo numa direção (setas do teclado), de preferência na mesma linha ou coluna. */
export function nodeInDirection<T extends BoardNode>(nodes: readonly T[], from: BoardNode, dRow: number, dCol: number): T | null {
  let best: T | null = null
  let bestCost = Infinity
  for (const n of nodes) {
    const ahead = (n.row - from.row) * dRow + (n.col - from.col) * dCol
    if (ahead <= 0) continue
    const aside = Math.abs((n.row - from.row) * dCol) + Math.abs((n.col - from.col) * dRow)
    const cost = ahead + aside * 3
    if (cost < bestCost) {
      best = n
      bestCost = cost
    }
  }
  return best
}
