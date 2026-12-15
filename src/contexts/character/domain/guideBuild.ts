import { SLOT_PAIRS, type CharacterBuild, type Gear, type GearDetail, type Leveled, type Skill } from './CharacterBuild'
import type { CharacterRef } from './CharacterDirectory'
import type { TopBuild } from './ClassTop'
import type { DaevanionBoard } from './DaevanionBoard'
import { idealLines, isSkillLine, linesOf, median, type IdealLine } from './gearLines'

/** A peça recomendada de um espaço. */
export interface GuidePiece {
  gear: Gear
  level: number | null
  /** Tipo, skills e conjunto (o que as cartas de arcana mostram). */
  category: string
  skills: Leveled[]
  set: GearDetail['set']
  lines: IdealLine[]
  /** Quantos dos tops usam esta peça. */
  count: number
  /** De quem é a peça: os atributos mostrados ao abrir são os dele. */
  owner: CharacterRef
}

/** Build a seguir. Tem a mesma forma venha de um grupo de tops ou de um jogador só. */
/** Skills na barra de habilidades: as equipadas, menos as passivas (que não vão na barra). */
const onBarNames = (skills: ReadonlyArray<{ name: string; equipped: boolean; category: string }>) =>
  skills.filter((s) => s.equipped && s.category !== 'passive').map((s) => s.name)

export interface GuideBuild {
  name: string
  /** De quantos tops ela saiu; 0 = de um jogador só (sem "7 de 10 usam"). */
  size: number
  /** Por espaço (slotName). */
  pieces: Map<string, GuidePiece>
  skills: Array<Leveled & { category: Skill['category'] }>
  /** Quantos têm cada skill na barra, pelo nome. */
  onBar: Map<string, number>
  openNodes: ReadonlySet<number>
  /** Quantos abrem cada nó (vazio com um jogador só). */
  nodeCount: ReadonlyMap<number, number>
  /** Tabuleiros inteiros, para mostrar um que o personagem ainda não liberou. */
  boards: NamedBoard[]
}

export type NamedBoard = DaevanionBoard & { name: string }

/** A build de um jogador, como está equipada. */
export function playerBuild(
  owner: CharacterRef & { name: string },
  build: CharacterBuild,
  details: ReadonlyMap<string, GearDetail>,
  boards: readonly DaevanionBoard[],
): GuideBuild {
  return {
    name: owner.name,
    size: 0,
    pieces: new Map(
      build.equipment.map((gear) => {
        const detail = details.get(gear.slotName)
        const piece: GuidePiece = {
          gear,
          level: detail?.level ?? null,
          category: detail?.category ?? '',
          skills: detail?.skills ?? [],
          set: detail?.set ?? null,
          lines: idealLines([linesOf(detail)]),
          count: 1,
          owner,
        }
        return [gear.slotName, piece]
      }),
    ),
    skills: build.skills,
    onBar: tally(onBarNames(build.skills)),
    openNodes: new Set(boards.flatMap((b) => b.nodes.filter((n) => n.open).map((n) => n.id))),
    nodeCount: new Map(),
    boards: withNames(boards, build),
  }
}

export function withNames(boards: readonly DaevanionBoard[], build: CharacterBuild): NamedBoard[] {
  const names = new Map(build.daevanion.map((b) => [b.id, b.name]))
  return boards.map((b) => ({ ...b, name: names.get(b.id) ?? '' }))
}

/** A build que representa um grupo. Os tops vêm em ordem: o primeiro desempata. */
export function typicalBuild(
  tops: ReadonlyArray<{ character: CharacterRef; build: TopBuild }>,
): Omit<GuideBuild, 'name' | 'boards'> {
  const people = tops.map(({ character, build }) => ({ owner: character, slots: bySlot(build.equipment) }))

  const pieces = new Map<string, GuidePiece>()
  for (const slotName of new Set(people.flatMap((p) => [...p.slots.keys()]))) {
    const worn = people.flatMap(({ owner, slots }) => {
      const piece = slots.get(slotName)
      return piece ? [{ owner, piece }] : []
    })
    const counts = tally(worn.map((w) => w.piece.itemId))
    const best = worn.reduce((a, b) => (counts.get(b.piece.itemId)! > counts.get(a.piece.itemId)! ? b : a))
    const same = worn.filter((w) => w.piece.itemId === best.piece.itemId)
    const { level, category, set, lines: _, ...gear } = best.piece
    const lines = idealLines(worn.map((w) => w.piece.lines))
    pieces.set(slotName, {
      gear: {
        ...gear,
        slotName,
        enchantLevel: median(same.map((w) => w.piece.enchantLevel)),
        exceedLevel: median(same.map((w) => w.piece.exceedLevel)),
      },
      level,
      category,
      set,
      skills: lines.filter(isSkillLine).map(({ name, icon, value }) => ({ name, icon, level: value })),
      lines,
      count: same.length,
      owner: best.owner,
    })
  }
  // As peças vêm de gente diferente: o conjunto é recontado entre as escolhidas.
  const inSet = tally([...pieces.values()].flatMap((p) => p.set?.name ?? []))
  for (const piece of pieces.values()) {
    if (piece.set) piece.set = { ...piece.set, equipped: inSet.get(piece.set.name)! }
  }

  const nodeCount = tally(tops.flatMap(({ build }) => build.openNodes))
  return {
    size: tops.length,
    pieces,
    skills: typicalSkills(tops.map(({ build }) => build.skills)),
    onBar: tally(tops.flatMap(({ build }) => onBarNames(build.skills))),
    openNodes: new Set([...nodeCount].filter(([, n]) => n * 2 > tops.length).map(([id]) => id)),
    nodeCount,
  }
}

/** Nos pares a posição não quer dizer nada: o mesmo item fica sempre no mesmo espaço. */
function bySlot(equipment: TopBuild['equipment']): Map<string, TopBuild['equipment'][number]> {
  const slots = new Map(equipment.map((g) => [g.slotName, g]))
  for (const [a, b] of SLOT_PAIRS) {
    const [x, y] = [slots.get(a), slots.get(b)]
    if (x && y && x.itemId < y.itemId) slots.set(a, y).set(b, x)
  }
  return slots
}

/** Nível mediano de cada skill, contando quem não tem como zero. */
function typicalSkills(lists: ReadonlyArray<TopBuild['skills']>): GuideBuild['skills'] {
  const all = new Map(lists.flat().map((s) => [s.name, s]))
  return [...all.values()]
    .map(({ name, icon, category }) => ({
      name,
      icon,
      category,
      level: median(lists.map((skills) => skills.find((s) => s.name === name)?.level ?? 0)),
    }))
    .filter((s) => s.level)
}

function tally<K>(keys: Iterable<K>): Map<K, number> {
  const counts = new Map<K, number>()
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
  return counts
}
