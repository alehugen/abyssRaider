import type { GearDetail, Leveled } from './CharacterBuild'

/**
 * Linhas de uma peça: os atributos e skills sorteados no vínculo de alma. O que é "ideal"
 * não é opinião nossa: é o que os tops da classe têm naquele espaço.
 */
export interface GearLine {
  /** Código do atributo, ou "skill:nome" (a skill só tem o nome no detalhe da peça). */
  key: string
  name: string
  icon: string | null
  value: number
  unit: '%' | ''
}

export interface IdealLine extends GearLine {
  /** Quantos dos tops têm essa linha nesse espaço. */
  count: number
}

interface LineRow {
  ideal: IdealLine
  /** Seu valor; null = você não tem a linha. */
  mine: number | null
}

export interface LineComparison {
  rows: LineRow[]
  /** Linhas suas que não estão entre as ideais. */
  extra: GearLine[]
}

export function statLine(id: string, name: string, value: string): GearLine {
  return { key: id || name, name, icon: null, value: Number.parseFloat(value) || 0, unit: value.endsWith('%') ? '%' : '' }
}

export function skillLine(s: Leveled): GearLine {
  return { key: `skill:${s.name}`, name: s.name, icon: s.icon, value: s.level, unit: '' }
}

export const isSkillLine = (line: GearLine): boolean => line.key.startsWith('skill:')

export function linesOf(detail: Pick<GearDetail, 'subStats' | 'skills'> | undefined): GearLine[] {
  return detail ? [...detail.subStats.map((s) => statLine(s.id, s.name, s.value)), ...detail.skills.map(skillLine)] : []
}

/** Mediana (dos dois do meio, o maior); 0 sem valores. */
export function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] ?? 0
}

/** Desempate que não muda com o idioma: o código do atributo ou o ícone da skill. */
const stableId = (l: GearLine) => l.icon ?? l.key
const byStableId = (a: GearLine, b: GearLine) => (stableId(a) < stableId(b) ? -1 : Number(stableId(a) > stableId(b)))
const higherSkill = (a: GearLine, b: GearLine) => (isSkillLine(a) && isSkillLine(b) ? b.value - a.value : 0)

/** As linhas que mais aparecem nas peças de um espaço, tantas quantas uma peça costuma ter. */
export function idealLines(pieces: ReadonlyArray<readonly GearLine[]>): IdealLine[] {
  const all = new Map<string, { line: GearLine; values: number[] }>()
  for (const line of pieces.flat()) {
    const entry = all.get(line.key) ?? { line, values: [] }
    entry.values.push(line.value)
    all.set(line.key, entry)
  }
  return [...all.values()]
    .map(({ line, values }) => ({ ...line, value: median(values), count: values.length }))
    .sort((a, b) => b.count - a.count || Number(isSkillLine(a)) - Number(isSkillLine(b)) || higherSkill(a, b) || byStableId(a, b))
    .slice(0, median(pieces.map((p) => p.length)))
}

export function compareLines(mine: readonly GearLine[], ideal: readonly IdealLine[]): LineComparison {
  const my = new Map(mine.map((l) => [l.key, l]))
  const wanted = new Set(ideal.map((l) => l.key))
  return {
    rows: ideal.map((line) => ({ ideal: line, mine: my.get(line.key)?.value ?? null })),
    extra: mine.filter((l) => !wanted.has(l.key)),
  }
}

export interface LineTotal {
  key: string
  name: string
  unit: '%' | ''
  mine: number
  ideal: number
  /** Em quantas peças a linha é ideal. */
  pieces: number
}

/** Soma de cada atributo nas peças comparadas: o seu total e o da build a seguir. */
export function lineTotals(
  rows: ReadonlyArray<{ mineLines: readonly GearLine[]; theirs: { lines: readonly IdealLine[] } | null }>,
): LineTotal[] {
  const compared = rows.filter((r) => r.theirs)
  const totals = new Map<string, LineTotal>()
  for (const l of compared.flatMap((r) => r.theirs!.lines)) {
    if (isSkillLine(l)) continue
    const total = totals.get(l.key) ?? { key: l.key, name: l.name, unit: l.unit, mine: 0, ideal: 0, pieces: 0 }
    total.ideal += l.value
    total.pieces++
    totals.set(l.key, total)
  }
  for (const l of compared.flatMap((r) => r.mineLines)) {
    const total = totals.get(l.key)
    if (total) total.mine += l.value
  }
  const round = (n: number) => Math.round(n * 10) / 10
  return [...totals.values()]
    .map((x) => ({ ...x, mine: round(x.mine), ideal: round(x.ideal) }))
    .sort((a, b) => b.pieces - a.pieces || a.name.localeCompare(b.name))
}
