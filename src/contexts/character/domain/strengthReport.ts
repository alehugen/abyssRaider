import { isArcana, type CharacterBuild, type GearDetail } from './CharacterBuild'
import { compareGear, compareLevels, gearMatch, levelMatch, type GearRow, type LevelRow, type Match } from './compareBuilds'
import { compareBoard, countStatus, type ComparedNode, type DaevanionBoard } from './DaevanionBoard'
import { lineTotals, type LineTotal } from './gearLines'
import type { GuideBuild } from './guideBuild'
import { strengthPath, type PathStep } from './strengthPath'

export type StrengthArea = 'gear' | 'arcana' | 'daevanion' | 'skills'

/** Tudo que a página do Caminho de Fortalecimento mostra. */
export interface StrengthReport {
  /** Quanto da build a seguir o personagem já tem, por área; vazio sem build a seguir. */
  areas: Array<Match & { id: StrengthArea }>
  steps: PathStep[]
  /** Armas, armadura, acessórios e runas. */
  gear: GearRow[]
  lineTotals: LineTotal[]
  arcana: GearRow[]
  arcanaLevels: LevelRow[]
  boards: Array<{ id: number; name: string; nodes: ComparedNode[] }>
  skills: Array<{ category: CharacterBuild['skills'][number]['category']; rows: LevelRow[] }>
  /** Ícone de cada skill pelo nome. */
  skillIcons: Map<string, string>
}

export interface AnalyzedCharacter {
  build: CharacterBuild
  details: ReadonlyMap<string, GearDetail>
  boards: readonly DaevanionBoard[]
}

/** Compara o personagem com a build a seguir. Sem ela (ainda carregando, poucos tops), só o que é dele. */
export function strengthReport(mine: AnalyzedCharacter, guide: GuideBuild | null): StrengthReport {
  const rows = compareGear(mine, guide?.pieces)
  const gear = rows.filter((r) => !isArcana(r.slotName))
  const arcana = rows.filter((r) => isArcana(r.slotName))
  const arcanaLevels = compareLevels(
    arcana.flatMap((r) => (r.mine && mine.details.get(r.mine.slotName)?.skills) || []),
    guide && arcana.flatMap((r) => r.theirs?.skills ?? []),
  )
  const skills = compareLevels(mine.build.skills, guide?.skills)
  const boards = compareBoards(mine, guide)
  const gaps = boards.map(({ id, name, nodes }) => {
    const missing = countStatus(nodes, 'missing')
    return { id, name, missing, opened: missing + countStatus(nodes, 'open') }
  })
  const sum = (key: 'missing' | 'opened') => gaps.reduce((n, b) => n + b[key], 0)

  const areas: StrengthReport['areas'] = [
    { id: 'gear', ...gearMatch(gear) },
    { id: 'arcana', ...levelMatch(arcanaLevels) },
    { id: 'daevanion', done: sum('opened') - sum('missing'), total: sum('opened') },
    { id: 'skills', ...levelMatch(skills) },
  ]
  const known = [...mine.build.skills, ...(guide?.skills ?? [])]
  return {
    areas: guide ? areas.filter((a) => a.total) : [],
    steps: strengthPath(mine.build, mine.details, guide ? { name: guide.name, gear: rows, boards: gaps } : undefined),
    gear,
    lineTotals: lineTotals(gear),
    arcana,
    arcanaLevels,
    boards,
    skills: (['active', 'passive', 'dp'] as const)
      .map((category) => {
        const names = new Set(known.filter((s) => s.category === category).map((s) => s.name))
        const uses = (r: LevelRow) => guide?.onBar.get(r.name) ?? 0
        // O que mais se usa na barra primeiro; o empate mantém a ordem de quem está mais atrás.
        return { category, rows: skills.filter((r) => names.has(r.name)).sort((a, b) => uses(b) - uses(a)) }
      })
      .filter((g) => g.rows.length),
    skillIcons: new Map(known.flatMap((s) => (s.icon ? [[s.name, s.icon] as const] : []))),
  }
}

/**
 * Tabuleiro que só o guia liberou também entra, todo fechado para o personagem. Um que o
 * personagem liberou mas não carregou (falha na consulta) fica de fora: fechado, ele viraria
 * uma lista de nós "faltando" que não faltam.
 */
function compareBoards(mine: AnalyzedCharacter, guide: GuideBuild | null): StrengthReport['boards'] {
  const names = new Map([...(guide?.boards ?? []), ...mine.build.daevanion].map((b) => [b.id, b.name]))
  const unlocked = new Set(mine.build.daevanion.map((b) => b.id))
  return [...names]
    .sort(([a], [b]) => a - b)
    .flatMap(([id, name]) => {
      const theirs = guide?.boards.find((b) => b.id === id)
      const board =
        mine.boards.find((b) => b.id === id) ??
        (theirs && !unlocked.has(id) ? { id, nodes: theirs.nodes.map((n) => ({ ...n, open: false })) } : undefined)
      return board ? [{ id, name, nodes: compareBoard(board, guide?.openNodes) }] : []
    })
}
