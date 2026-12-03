import type { Character, Region } from './Character'
import type { Gear, GearDetail, Skill } from './CharacterBuild'
import type { GearLine } from './gearLines'

/** Um dos jogadores mais fortes de uma classe, da lista coletada toda semana. */
export interface ClassTop {
  topId: number
  character: Character
}

/** Build guardada na coleta, com os textos no idioma da tela. */
export interface TopBuild {
  equipment: Array<Gear & Pick<GearDetail, 'level' | 'category' | 'set'> & { lines: GearLine[] }>
  skills: Array<Omit<Skill, 'id'>>
  /** Nós de Daevanion abertos (o id do nó já diz o tabuleiro). */
  openNodes: number[]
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
const COHORT_SIZE = 10
export const TOP_RANK_SIZE = 3
/** Com menos que isso, uma pessoa só já muda o resultado. */
const MIN_COHORT = 5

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
