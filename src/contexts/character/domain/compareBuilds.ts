import type { Gear, GearDetail } from './CharacterBuild'

/** Comparação de um personagem com outro da mesma classe, com o que está equipado agora. */

/** ok = no nível dele ou acima; empty = espaço vazio; item = a dele é de nível maior; enchant = falta encantar ou superar. */
export type GearVerdict = 'ok' | 'empty' | 'item' | 'enchant'

export interface GearRow {
  slotName: string
  mine: Gear | null
  theirs: Gear | null
  mineLevel: number | null
  theirsLevel: number | null
  verdict: GearVerdict
}

type Details = ReadonlyMap<string, GearDetail>

/** Peças que cabem nos dois espaços do par: a ordem não quer dizer nada. */
export const SLOT_PAIRS = [
  ['Earring1', 'Earring2'],
  ['Ring1', 'Ring2'],
  ['Bracelet1', 'Bracelet2'],
  ['Rune1', 'Rune2'],
] as const

export function compareGear(
  slots: readonly string[],
  mine: { equipment: readonly Gear[]; details: Details },
  theirs: { equipment: readonly Gear[]; details: Details },
): GearRow[] {
  const my = new Map(mine.equipment.map((g) => [g.slotName, g]))
  const their = new Map(theirs.equipment.map((g) => [g.slotName, g]))
  const same = (a?: Gear, b?: Gear) => !!a && a.itemId === b?.itemId
  for (const [a, b] of SLOT_PAIRS) {
    const [m1, m2, t1, t2] = [my.get(a), my.get(b), their.get(a), their.get(b)]
    if (!t1 || !t2 || same(m1, t1) || same(m2, t2)) continue
    if (same(m1, t2) || same(m2, t1)) their.set(a, t2).set(b, t1)
  }

  return slots.flatMap((slotName) => {
    const m = my.get(slotName) ?? null
    const t = their.get(slotName) ?? null
    if (!m && !t) return []
    const mineLevel = m ? (mine.details.get(m.slotName)?.level ?? null) : null
    const theirsLevel = t ? (theirs.details.get(t.slotName)?.level ?? null) : null
    return [{ slotName, mine: m, theirs: t, mineLevel, theirsLevel, verdict: verdictOf(m, t, mineLevel, theirsLevel) }]
  })
}

function verdictOf(m: Gear | null, t: Gear | null, mineLevel: number | null, theirsLevel: number | null): GearVerdict {
  if (!t) return 'ok'
  if (!m) return 'empty'
  // Sem o nível das duas peças (não carregou), só o encantamento é comparável.
  const gap = mineLevel != null && theirsLevel != null ? theirsLevel - mineLevel : 0
  if (gap > 0) return 'item'
  if (gap < 0) return 'ok'
  return m.enchantLevel + m.exceedLevel < t.enchantLevel + t.exceedLevel ? 'enchant' : 'ok'
}

/** Mediana (dos dois do meio, o maior); 0 sem valores. */
export function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] ?? 0
}

export interface Leveled {
  name: string
  icon: string | null
  level: number
}

export interface LevelRow {
  name: string
  icon: string | null
  mine: number
  /** null = sem comparação. */
  theirs: number | null
}

/**
 * Níveis de skill lado a lado; a mesma skill em várias fontes (cartas) é somada.
 * Primeiro as que mais faltam, depois as de nível maior.
 */
export function compareLevels(mine: readonly Leveled[], theirs: readonly Leveled[] | null): LevelRow[] {
  const rows = new Map<string, LevelRow>()
  const row = (s: Leveled) => {
    const r = rows.get(s.name) ?? { name: s.name, icon: s.icon, mine: 0, theirs: theirs ? 0 : null }
    rows.set(s.name, r)
    return r
  }
  for (const s of mine) row(s).mine += s.level
  for (const s of theirs ?? []) {
    const r = row(s)
    r.theirs = (r.theirs ?? 0) + s.level
  }
  const gap = (r: LevelRow) => Math.max(0, (r.theirs ?? 0) - r.mine)
  return [...rows.values()].filter((r) => r.mine || r.theirs).sort(
    (a, b) => gap(b) - gap(a) || Math.max(b.mine, b.theirs ?? 0) - Math.max(a.mine, a.theirs ?? 0) || a.name.localeCompare(b.name),
  )
}

/** Quanto do que o outro tem você já igualou. */
export interface Match {
  done: number
  total: number
}

export const gearMatch = (rows: readonly GearRow[]): Match => {
  const compared = rows.filter((r) => r.theirs)
  return { done: compared.filter((r) => r.verdict === 'ok').length, total: compared.length }
}

export const levelMatch = (rows: readonly LevelRow[]): Match => {
  const compared = rows.filter((r) => r.theirs)
  return { done: compared.filter((r) => r.mine >= r.theirs!).length, total: compared.length }
}
