import type { CardRules } from './planArcana'

/**
 * O que o simulador sabe das arcanas de uma classe, tirado das cartas dos tops coletados.
 * Nada é tabela feita à mão: carta, série ou skill nova de um patch aparece sozinha na
 * próxima coleta.
 */

export interface ObservedSkill {
  id: number
  name: string
  icon: string | null
  kind: 'active' | 'passive'
}

export interface SetInfo {
  name: string
  bonuses: Array<{ pieces: number; effects: string[] }>
}

/** Uma carta equipada por algum top. */
export interface ObservedCard {
  slot: string
  itemId: number
  name: string
  /** Tipo da carta no idioma da tela ("Cálice"). */
  category: string
  icon: string | null
  /** Raridade como a API manda ("Unique", "Epic"); ausente em dados antigos. */
  grade?: string
  enchant: number
  set: (SetInfo & { id: string }) | null
  skills: Array<{ id: number; level: number }>
}

export interface SlotSeries {
  setId: string
  cardName: string
  icon: string | null
}

export interface SlotInfo {
  slot: string
  label: string
  /** Skills que a carta deste espaço pode trazer. */
  pool: number[]
  series: SlotSeries[]
}

/** De onde vêm as cartas observadas (hoje, os tops coletados). */
export interface ArcanaCatalogSource {
  observe(className: string): Promise<{ cards: ObservedCard[]; skills: ObservedSkill[] }>
}

export interface ClassArcana {
  skills: ObservedSkill[]
  slots: SlotInfo[]
  sets: Map<string, SetInfo>
  /** A melhor carta possível. */
  rules: CardRules
  /** Raridade dessa carta (a moldura no simulador). */
  grade: string
}

/** Carta Única do global (pesquisa de 12/2026): 4 linhas, até +5, nenhuma linha passa de 4. */
const KNOWN_RULES: CardRules = { lines: 4, enchant: 5, maxLineLevel: 4 }

/** Um limite acima do confirmado só vale visto em tantas cartas: um dado errado de um top não muda a carta de todos. */
const MIN_SIGHTINGS = 3

/** O maior valor que pelo menos MIN_SIGHTINGS cartas alcançam, nunca abaixo do confirmado. */
function observedLimit(known: number, perCard: readonly number[]): number {
  return Math.max(known, [...perCard].sort((a, b) => b - a)[MIN_SIGHTINGS - 1] ?? known)
}

/** Da menor para a maior: a carta do simulador é a melhor que os tops usam. */
const GRADE_ORDER = ['Common', 'Rare', 'Legend', 'Unique', 'Epic', 'Mythic']

/** A maior raridade vista em pelo menos MIN_SIGHTINGS cartas (como os limites); sem dados, Única. */
function observedGrade(cards: readonly ObservedCard[]): string {
  const rank = (grade: string | undefined) => GRADE_ORDER.indexOf(grade ?? '')
  const known = GRADE_ORDER.indexOf('Unique')
  return GRADE_ORDER[observedLimit(known, cards.map((c) => rank(c.grade)))]!
}

const slotNumber = (slot: string) => Number(slot.replace(/\D/g, '')) || 0

export function buildCatalog(cards: readonly ObservedCard[], classSkills: readonly ObservedSkill[]): ClassArcana | null {
  if (!cards.length) return null
  const skillById = new Map(classSkills.map((s) => [s.id, s]))
  const onCards = new Set(cards.flatMap((c) => c.skills.map((s) => s.id)).filter((id) => skillById.has(id)))
  const skills = classSkills
    .filter((s) => onCards.has(s.id))
    .sort((a, b) => Number(a.kind === 'passive') - Number(b.kind === 'passive'))
  const order = new Map(skills.map((s, i) => [s.id, i]))
  const byOrder = (ids: Iterable<number>) => [...ids].filter((id) => order.has(id)).sort((a, b) => order.get(a)! - order.get(b)!)

  const slots = [...new Set(cards.map((c) => c.slot))]
    .sort((a, b) => slotNumber(a) - slotNumber(b))
    .map((slot): SlotInfo => {
      const here = cards.filter((c) => c.slot === slot)
      const seen = new Set(here.flatMap((c) => c.skills.map((s) => s.id)))
      const kinds = new Set([...seen].map((id) => skillById.get(id)?.kind))
      // Carta que já trouxe ativa e passiva (o Cálice) aceita qualquer skill das cartas.
      const pool = kinds.has('active') && kinds.has('passive') ? byOrder(onCards) : byOrder(seen)
      const series = new Map<string, SlotSeries>()
      for (const c of here) if (c.set && !series.has(c.set.id)) series.set(c.set.id, { setId: c.set.id, cardName: c.name, icon: c.icon })
      return { slot, label: here.find((c) => c.category)?.category ?? slot, pool, series: [...series.values()] }
    })

  const sets = new Map<string, SetInfo>()
  for (const c of cards) if (c.set && !sets.has(c.set.id)) sets.set(c.set.id, { name: c.set.name, bonuses: c.set.bonuses })

  // Cada linha começa no 1: linhas = soma dos níveis menos o encantamento.
  const lines = observedLimit(KNOWN_RULES.lines, cards.map((c) => c.skills.reduce((t, s) => t + s.level, 0) - c.enchant))
  const enchant = observedLimit(KNOWN_RULES.enchant, cards.map((c) => c.enchant))
  const maxLineLevel = observedLimit(KNOWN_RULES.maxLineLevel, cards.map((c) => Math.max(0, ...c.skills.map((s) => s.level))))
  return { skills, slots, sets, rules: { lines, enchant, maxLineLevel }, grade: observedGrade(cards) }
}

export interface ActiveSet {
  setId: string
  name: string
  pieces: number
  bonuses: Array<{ pieces: number; effects: string[]; active: boolean }>
}

/** Conjuntos formados pela série escolhida em cada espaço; os que têm mais cartas primeiro. */
export function activeSets(series: Readonly<Record<string, string>>, sets: ReadonlyMap<string, SetInfo>): ActiveSet[] {
  const count = new Map<string, number>()
  for (const id of Object.values(series)) if (sets.has(id)) count.set(id, (count.get(id) ?? 0) + 1)
  return [...count]
    .sort((a, b) => b[1] - a[1])
    .map(([setId, pieces]) => {
      const set = sets.get(setId)!
      return { setId, name: set.name, pieces, bonuses: set.bonuses.map((b) => ({ ...b, active: b.pieces <= pieces })) }
    })
}
