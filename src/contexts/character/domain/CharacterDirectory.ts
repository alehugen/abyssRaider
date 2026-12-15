import { REGIONS, type Character, type CharacterSummary, type Region, type Server } from './Character'
import type { CharacterBuild, Gear, GearDetail } from './CharacterBuild'
import type { DaevanionBoard } from './DaevanionBoard'

export interface CharacterRef {
  region: Region
  serverId: number
  id: string
}

/** Chave estável de um personagem do jogo (o characterId só é único por servidor): "região:servidor:id". */
export function characterKey(c: { region: string; serverId: number; id: string }): string {
  return `${c.region}:${c.serverId}:${c.id}`
}

/** Inverso de characterKey; null para o que não é chave (ex.: um parâmetro da URL). */
export function parseCharacterKey(value: unknown): CharacterRef | null {
  const [region, serverId, ...id] = typeof value === 'string' ? value.split(':') : []
  if (!(REGIONS as readonly string[]).includes(region ?? '') || !Number(serverId) || !id.join(':')) return null
  return { region: region as Region, serverId: Number(serverId), id: id.join(':') }
}

/** Porta para o diretório oficial do jogo (API do Aion 2, via proxy). Somente leitura. */
export interface CharacterDirectory {
  search(query: { region: Region; name: string; serverId?: number }): Promise<CharacterSummary[]>
  get(ref: CharacterRef): Promise<Character | null>
  servers(region: Region): Promise<Server[]>
  /** Equipamento, atributos e skills; null se o personagem não existe mais. */
  build(ref: CharacterRef): Promise<CharacterBuild | null>
  /** Detalhe de uma peça equipada (atributos, pedras de mana). */
  gear(ref: CharacterRef, gear: Pick<Gear, 'itemId' | 'slot' | 'enchantLevel'>): Promise<GearDetail>
  /** Tabuleiros de Daevanion nó a nó. */
  boards(ref: CharacterRef, boardIds: readonly number[]): Promise<DaevanionBoard[]>
}
