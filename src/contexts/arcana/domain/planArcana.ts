/**
 * Planejador de arcanas: dado o nível que a pessoa quer em cada skill, monta as linhas de
 * cada carta para chegar lá. Tudo que o jogo define (linhas, encantamento, teto da linha,
 * skills de cada carta) entra como dado, para um patch não exigir mudança aqui.
 */

/** Um espaço de carta e as skills (ids) que a carta desse espaço pode trazer na classe. */
export interface CardSlot {
  slot: string
  pool: readonly number[]
}

/**
 * A carta que se quer montar: cada linha começa no nível 1 e cada encantamento dá +1 a uma
 * linha, sem passar de `maxLineLevel`. (Única +5 do global: 4 linhas, soma 9, teto 4.)
 */
export interface CardRules {
  lines: number
  enchant: number
  maxLineLevel: number
}

export interface PlannedLine {
  skillId: number
  level: number
}

export interface PlannedCard {
  slot: string
  lines: PlannedLine[]
}

export interface ArcanaPlan {
  cards: PlannedCard[]
  /** Nível que cada skill recebe somando todas as cartas. */
  levels: Map<number, number>
  /** Quanto falta para cada meta que não coube nas cartas. */
  missing: Map<number, number>
}

export const cardBudget = (rules: CardRules): number => rules.lines + rules.enchant

const sumOf = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

/**
 * Em cada carta, só as metas que mais faltam entram na busca (sem isso, o Cálice com 22 metas
 * levava quase 1 s). Só o Cálice passa desse número hoje, e ele é a última carta: as maiores
 * faltas são exatamente as que ele deve cobrir. Se aparecer plano pior que o possível, subir.
 */
const MAX_OPEN_TARGETS = 8

const linesOf = (slot: CardSlot, rules: CardRules) => Math.min(rules.lines, slot.pool.length)
const budgetOf = (slot: CardSlot, rules: CardRules) => Math.min(cardBudget(rules), linesOf(slot, rules) * rules.maxLineLevel)
/** Uma linha só pode receber o que sobra depois de as outras ficarem no nível 1. */
const lineCapOf = (slot: CardSlot, rules: CardRules) =>
  Math.min(rules.maxLineLevel, budgetOf(slot, rules) - (linesOf(slot, rules) - 1))

/** O máximo que as arcanas podem dar a uma skill. */
export function maxFromArcana(skillId: number, slots: readonly CardSlot[], rules: CardRules): number {
  return slots.filter((s) => s.pool.includes(skillId)).reduce((total, s) => total + lineCapOf(s, rules), 0)
}

/**
 * Formas de uma carta ajudar as metas: quanto cada meta (pelo índice) recebe, sem passar do
 * que ainda falta. As linhas que sobram ficam no nível 1, por isso entram no orçamento.
 * As que dão mais vêm primeiro, assim a primeira solução ótima concentra os níveis.
 */
function allocations(slot: CardSlot, rules: CardRules, targetIds: readonly number[], needs: readonly number[]): number[][] {
  const lines = linesOf(slot, rules)
  const budget = budgetOf(slot, rules)
  const cap = lineCapOf(slot, rules)
  const open = targetIds
    .flatMap((id, i) => (needs[i]! > 0 && slot.pool.includes(id) ? [i] : []))
    .sort((a, b) => needs[b]! - needs[a]!)
    .slice(0, MAX_OPEN_TARGETS)
  const result: number[][] = []
  const current = new Array<number>(targetIds.length).fill(0)

  const walk = (k: number, used: number, spent: number) => {
    if (k === open.length) {
      result.push([...current])
      return
    }
    const i = open[k]!
    for (let level = Math.min(cap, needs[i]!); level >= 0; level--) {
      const nextUsed = used + (level > 0 ? 1 : 0)
      const nextSpent = spent + level
      if (nextUsed > lines || nextSpent + (lines - nextUsed) > budget) continue
      current[i] = level
      walk(k + 1, nextUsed, nextSpent)
    }
    current[i] = 0
  }
  walk(0, 0, 0)
  return result.sort((a, b) => sumOf(b) - sumOf(a))
}

/** Linhas da carta: as metas, depois outras skills no nível 1, e a sobra nas outras primeiro. */
function buildCard(slot: CardSlot, rules: CardRules, targetIds: readonly number[], given: readonly number[]): PlannedCard {
  const lines: PlannedLine[] = targetIds.flatMap((skillId, i) => (given[i]! > 0 ? [{ skillId, level: given[i]! }] : []))
  const taken = new Set(lines.map((l) => l.skillId))
  const isTarget = new Set(targetIds)
  // Completar com skills fora das metas, para não passar do que a pessoa pediu.
  const fillers = [...slot.pool.filter((id) => !isTarget.has(id)), ...slot.pool.filter((id) => isTarget.has(id))]
  const extra: PlannedLine[] = []
  for (const skillId of fillers) {
    if (lines.length + extra.length >= linesOf(slot, rules)) break
    if (!taken.has(skillId)) extra.push({ skillId, level: 1 })
  }

  let left = budgetOf(slot, rules) - sumOf([...lines, ...extra].map((l) => l.level))
  for (const line of [...extra, ...lines]) {
    const add = Math.min(left, rules.maxLineLevel - line.level)
    line.level += add
    left -= add
  }
  return { slot: slot.slot, lines: [...lines, ...extra] }
}

/** O máximo que uma carta ainda pode entregar às metas: as maiores linhas, descontando as de nível 1. */
function cardMax(slot: CardSlot, rules: CardRules, targetIds: readonly number[], needs: readonly number[]): number {
  const lines = linesOf(slot, rules)
  const budget = budgetOf(slot, rules)
  const cap = lineCapOf(slot, rules)
  const gains = targetIds
    .flatMap((id, i) => (needs[i]! > 0 && slot.pool.includes(id) ? [Math.min(cap, needs[i]!)] : []))
    .sort((a, b) => b - a)
  let best = 0
  let taken = 0
  for (let used = 1; used <= Math.min(lines, gains.length); used++) {
    taken += gains[used - 1]!
    best = Math.max(best, Math.min(taken, budget - (lines - used)))
  }
  return best
}

/** Distribui os níveis pedidos pelas cartas, chegando o mais perto possível de cada meta. */
export function planArcana(slots: readonly CardSlot[], rules: CardRules, targets: ReadonlyMap<number, number>): ArcanaPlan {
  const targetIds = [...targets].filter(([, level]) => level > 0).map(([id]) => id)
  // Cartas específicas primeiro e as que aceitam qualquer skill (Cálice) por último: elas cobrem o resto.
  const order = slots.map((_, i) => i).sort((a, b) => slots[a]!.pool.length - slots[b]!.pool.length)
  const memo = new Map<string, { score: number; picks: number[][] }>()

  const bound = (i: number, needs: readonly number[]) =>
    Math.min(
      sumOf(needs),
      order.slice(i).reduce((total, s) => total + cardMax(slots[s]!, rules, targetIds, needs), 0),
    )

  // Melhor soma de níveis entregues às metas da carta `i` (na ordem acima) em diante.
  const best = (i: number, needs: number[]): { score: number; picks: number[][] } => {
    if (i === order.length || sumOf(needs) === 0) return { score: 0, picks: [] }
    const key = `${i}|${needs.join(',')}`
    const known = memo.get(key)
    if (known) return known

    const ceiling = bound(i, needs)
    let found = { score: -1, picks: [] as number[][] }
    for (const given of allocations(slots[order[i]!]!, rules, targetIds, needs)) {
      const rest = needs.map((n, k) => n - given[k]!)
      // Poda: nem no melhor caso este caminho passa do que já foi achado.
      if (sumOf(given) + bound(i + 1, rest) <= found.score) continue
      const next = best(i + 1, rest)
      const score = sumOf(given) + next.score
      if (score > found.score) found = { score, picks: [given, ...next.picks] }
      if (found.score === ceiling) break
    }
    memo.set(key, found)
    return found
  }

  const { picks } = best(0, targetIds.map((id) => targets.get(id)!))
  const none = new Array<number>(targetIds.length).fill(0)
  const given = new Map(order.map((slotIndex, i) => [slotIndex, picks[i] ?? none]))
  const cards = slots.map((slot, i) => buildCard(slot, rules, targetIds, given.get(i)!))

  const levels = new Map<number, number>()
  for (const line of cards.flatMap((c) => c.lines)) levels.set(line.skillId, (levels.get(line.skillId) ?? 0) + line.level)
  const missing = new Map<number, number>()
  for (const id of targetIds) {
    const short = targets.get(id)! - (levels.get(id) ?? 0)
    if (short > 0) missing.set(id, short)
  }
  return { cards, levels, missing }
}
