import { t } from '@/shared/i18n'
import type { Character } from '@/contexts/character/domain/Character'

/** Santuário: conteúdo de raid do Aion 2 (ex.: Abyssal Forge: Ludra). */
export interface Sanctuary {
  /** slug estável, ex.: "ludra" */
  id: string
  name: string
  /** Item level pedido pelo santuário; null = sem requisito. É aviso, não bloqueia a entrada. */
  minItemLevel: number | null
  /** Tamanho do grupo (Ludra: 10, em duas parties de 5). */
  groupSize: number
  /** Arte de fundo (opcional), usada no topo da página da party. */
  imageUrl?: string | null
}

/**
 * Quanto falta para o item level do santuário, ou null se já alcança. Não impede de entrar:
 * quem ainda está chegando lá pode pedir vaga antes, e o líder decide.
 */
export function itemLevelWarning(character: Pick<Character, 'itemLevel'>, sanctuary: Sanctuary): string | null {
  const min = sanctuary.minItemLevel
  if (min == null) return null
  if (character.itemLevel == null) return t('party.eligibility.refreshCharacter')
  return character.itemLevel < min ? t('party.eligibility.itemLevel', { min, missing: min - character.itemLevel }) : null
}
