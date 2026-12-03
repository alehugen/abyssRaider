import type { Character, Region } from './Character'
import type { Gear, GearDetail, Skill } from './CharacterBuild'
import { median, SLOT_PAIRS, type Leveled } from './compareBuilds'
import { idealLines, type GearLine, type IdealLine } from './gearLines'

/** Um dos jogadores mais fortes de uma classe, da lista coletada toda semana. */
export interface ClassTop {
  topId: number
  character: Character
  syncedAt: Date
}

/** Build guardada na coleta, com os textos no idioma da tela. */
export interface TopBuild {
  equipment: Array<Gear & Pick<GearDetail, 'level' | 'category' | 'skills' | 'set'> & { lines: GearLine[] }>
  skills: Array<Omit<Skill, 'id'>>
  /** Nós abertos de cada tabuleiro. */
  boards: Array<{ id: number; open: number[] }>
}

export interface ClassTopsRepository {
  /** Já coletados e em dia, do maior item level para o menor. */
  list(className: string): Promise<ClassTop[]>
  builds(topIds: readonly number[]): Promise<Map<number, TopBuild>>
}

/**
 * Guias prontos, sem escolher ninguém: a build mais comum entre os tops e a dos 3 primeiros.
 */
export type Guide = 'popular' | 'top3'
export const COHORT_SIZE = 10
export const TOP_RANK_SIZE = 3
/** Com menos que isso, uma pessoa só já muda o resultado. */
export const MIN_COHORT = 5

export interface Cohort {
  scope: 'region' | 'global'
  tops: ClassTop[]
}

/**
 * Os tops da sua região; se forem poucos, os de todas juntas. A ordem é por item level:
 * o CP do armory às vezes vem inflado (efeitos temporários).
 */
export function pickCohort(tops: readonly ClassTop[], region: Region, selfId: string): Cohort | null {
  const others = tops
    .filter((t) => t.character.id !== selfId)
    .sort((a, b) => (b.character.itemLevel ?? 0) - (a.character.itemLevel ?? 0))
  const local = others.filter((t) => t.character.region === region)
  const scope = local.length >= MIN_COHORT ? 'region' : 'global'
  const chosen = (scope === 'region' ? local : others).slice(0, COHORT_SIZE)
  return chosen.length >= MIN_COHORT ? { scope, tops: chosen } : null
}

export interface TypicalBuild {
  size: number
  /** A peça mais usada em cada espaço, com o encantamento mediano. */
  equipment: Gear[]
  details: Map<string, GearDetail>
  /** Linhas ideais de cada espaço e de quantas peças elas saíram. */
  lines: Map<string, { ideal: IdealLine[]; total: number }>
  skills: Array<Leveled & { category: Skill['category'] }>
  /** Quantos têm cada skill na barra, pelo nome. */
  onBar: Map<string, number>
  /** Nós que a maioria abre, por tabuleiro. */
  openNodes: Map<number, ReadonlySet<number>>
  /** Quantos usam a peça de cada espaço, e quem é o exemplo dela (para ver os atributos). */
  wearers: Map<string, { count: number; topId: number }>
  /** Quantos abrem cada nó. */
  nodeCount: Map<number, number>
}

type Piece = TopBuild['equipment'][number]

/** Nos pares a posição não quer dizer nada: o mesmo item fica sempre no mesmo espaço. */
function bySlot(equipment: readonly Piece[]): Map<string, Piece> {
  const slots = new Map(equipment.map((g) => [g.slotName, g]))
  for (const [a, b] of SLOT_PAIRS) {
    const [x, y] = [slots.get(a), slots.get(b)]
    if (x && y && x.itemId < y.itemId) slots.set(a, y).set(b, x)
  }
  return slots
}

function tally<K>(keys: Iterable<K>): Map<K, number> {
  const counts = new Map<K, number>()
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
  return counts
}

/** Build que representa o grupo. `builds` vem na ordem dos tops (o primeiro desempata). */
export function typicalBuild(builds: ReadonlyArray<{ topId: number; build: TopBuild }>): TypicalBuild {
  const size = builds.length
  const people = builds.map(({ topId, build }) => ({ topId, slots: bySlot(build.equipment) }))

  const equipment: Gear[] = []
  const picked = new Map<string, Piece>()
  const wearers: TypicalBuild['wearers'] = new Map()
  const usual = new Map<string, Leveled[]>()
  const lines: TypicalBuild['lines'] = new Map()
  for (const slotName of new Set(people.flatMap((p) => [...p.slots.keys()]))) {
    const worn = people.flatMap((p) => {
      const piece = p.slots.get(slotName)
      return piece ? [{ topId: p.topId, piece }] : []
    })
    const counts = tally(worn.map((w) => w.piece.itemId))
    const best = worn.reduce((a, b) => (counts.get(b.piece.itemId)! > counts.get(a.piece.itemId)! ? b : a))
    const same = worn.filter((w) => w.piece.itemId === best.piece.itemId)
    picked.set(slotName, best.piece)
    wearers.set(slotName, { count: same.length, topId: best.topId })
    equipment.push({
      ...best.piece,
      slotName,
      enchantLevel: median(same.map((w) => w.piece.enchantLevel)),
      exceedLevel: median(same.map((w) => w.piece.exceedLevel)),
    })
    usual.set(slotName, usualSkills(worn.map((w) => w.piece)))
    lines.set(slotName, { ideal: idealLines(worn.map((w) => w.piece.lines)), total: worn.length })
  }

  const setCount = tally([...picked.values()].flatMap((p) => p.set?.name ?? []))
  const details = new Map(
    equipment.map((g) => {
      const piece = picked.get(g.slotName)!
      const detail: GearDetail = {
        name: g.name,
        grade: g.grade,
        gradeName: '',
        icon: g.icon,
        category: piece.category,
        level: piece.level,
        enchantLevel: g.enchantLevel,
        maxEnchantLevel: null,
        maxExceedLevel: null,
        enchantable: true,
        surpassable: false,
        stoneSlots: 0,
        mainStats: [],
        subStats: [],
        skills: usual.get(g.slotName)!,
        manastones: [],
        set: piece.set && { ...piece.set, equipped: setCount.get(piece.set.name)! },
      }
      return [g.slotName, detail]
    }),
  )

  const nodeCount = tally(builds.flatMap(({ build }) => build.boards.flatMap((b) => b.open)))
  const openNodes = new Map<number, ReadonlySet<number>>()
  for (const board of builds.flatMap(({ build }) => build.boards)) {
    const set = new Set(openNodes.get(board.id))
    for (const id of board.open) if (nodeCount.get(id)! * 2 > size) set.add(id)
    openNodes.set(board.id, set)
  }

  return {
    size,
    equipment,
    details,
    lines,
    skills: typicalSkills(builds),
    onBar: tally(builds.flatMap(({ build }) => build.skills.filter((s) => s.equipped).map((s) => s.name))),
    openNodes,
    wearers,
    nodeCount,
  }
}

/** As skills que mais saem nesse espaço (as das cartas são sorteadas), com o nível mediano. */
function usualSkills(pieces: readonly Piece[]): Leveled[] {
  const amount = median(pieces.map((p) => p.skills.length))
  return levelsByName(pieces.map((p) => p.skills))
    .sort((a, b) => b.levels.length - a.levels.length || median(b.levels) - median(a.levels))
    .slice(0, amount)
    .map(({ name, icon, levels }) => ({ name, icon, level: median(levels) }))
}

/** Nível mediano contando quem não tem a skill como zero. */
function typicalSkills(builds: ReadonlyArray<{ build: TopBuild }>): TypicalBuild['skills'] {
  const category = new Map(builds.flatMap(({ build }) => build.skills.map((s) => [s.name, s.category])))
  return levelsByName(builds.map(({ build }) => build.skills))
    .map(({ name, icon, levels }) => ({
      name,
      icon,
      category: category.get(name)!,
      level: median([...levels, ...Array.from({ length: builds.length - levels.length }, () => 0)]),
    }))
    .filter((s) => s.level)
}

function levelsByName(lists: ReadonlyArray<readonly Leveled[]>) {
  const all = new Map<string, { name: string; icon: string | null; levels: number[] }>()
  for (const { name, icon, level } of lists.flat()) {
    const entry = all.get(name) ?? { name, icon, levels: [] }
    entry.levels.push(level)
    all.set(name, entry)
  }
  return [...all.values()]
}
