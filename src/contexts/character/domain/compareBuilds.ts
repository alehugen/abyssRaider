import { EXPECTED_SLOTS, isArcana, SLOT_PAIRS, type Gear, type GearDetail, type Leveled } from './CharacterBuild'
import { compareLines, linesOf, type GearLine, type LineComparison } from './gearLines'
import type { GuidePiece } from './guideBuild'

/** Comparação de um personagem com a build a seguir, com o que está equipado agora. */

/** ok = no nível dela ou acima; empty = espaço vazio; item = a dela é de nível maior; enchant = falta encantar ou superar. */
type GearVerdict = 'ok' | 'empty' | 'item' | 'enchant'

export interface GearRow {
  slotName: string
  mine: Gear | null
  mineLevel: number | null
  mineLines: GearLine[]
  theirs: GuidePiece | null
  verdict: GearVerdict
  lines: LineComparison
}

export function compareGear(
  mine: { build: { equipment: readonly Gear[] }; details: ReadonlyMap<string, GearDetail> },
  pieces: ReadonlyMap<string, GuidePiece> = new Map(),
): GearRow[] {
  const my = new Map(mine.build.equipment.map((g) => [g.slotName, g]))
  const their = new Map(pieces)
  const same = (m?: Gear, t?: GuidePiece) => !!m && m.itemId === t?.gear.itemId
  for (const [a, b] of SLOT_PAIRS) {
    const [m1, m2, t1, t2] = [my.get(a), my.get(b), their.get(a), their.get(b)]
    if (!t1 || !t2 || same(m1, t1) || same(m2, t2)) continue
    if (same(m1, t2) || same(m2, t1)) their.set(a, t2).set(b, t1)
  }

  // Espaços fixos e, depois, arcanas em espaços novos (a Balança da temporada 2) de um dos lados.
  const arcanaNumber = (slotName: string) => Number(slotName.replace(/\D/g, '')) || 0
  const extraArcana = [...new Set([...my.keys(), ...their.keys()])]
    .filter((s) => isArcana(s) && !EXPECTED_SLOTS.includes(s))
    .sort((a, b) => arcanaNumber(a) - arcanaNumber(b))
  return [...EXPECTED_SLOTS, ...extraArcana].flatMap((slotName) => {
    const m = my.get(slotName) ?? null
    const t = their.get(slotName) ?? null
    if (!m && !t) return []
    const detail = mine.details.get(slotName)
    const mineLevel = detail?.level ?? null
    const mineLines = linesOf(detail)
    return [
      {
        slotName,
        mine: m,
        mineLevel,
        mineLines,
        theirs: t,
        verdict: verdictOf(m, mineLevel, t),
        lines: compareLines(mineLines, t?.lines ?? []),
      },
    ]
  })
}

function verdictOf(mine: Gear | null, mineLevel: number | null, theirs: GuidePiece | null): GearVerdict {
  if (!theirs) return 'ok'
  if (!mine) return 'empty'
  // Sem o nível das duas peças (não carregou), só o encantamento é comparável.
  const gap = mineLevel != null && theirs.level != null ? theirs.level - mineLevel : 0
  if (gap > 0) return 'item'
  if (gap < 0) return 'ok'
  return enchantTotal(mine) < enchantTotal(theirs.gear) ? 'enchant' : 'ok'
}

/** Encantar e superar somados: +15 +3 = 18. */
export const enchantTotal = (g: Gear): number => g.enchantLevel + g.exceedLevel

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
export function compareLevels(mine: readonly Leveled[], theirs?: readonly Leveled[] | null): LevelRow[] {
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

/** Quanto da build a seguir você já tem. */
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
