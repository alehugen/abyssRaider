import { discordLineup, groups, type LineupSlot } from '../domain/Party'
import type { PartyRepository } from '../domain/PartyRepository'

/**
 * Formação salva da party, para o Discord (quem chama não tem a tela da party aberta,
 * como o "Lembrar" da Agenda). Se a party não carregar, devolve null: o aviso sai sem ela.
 */
export async function currentLineup(repo: Pick<PartyRepository, 'get'>, partyId: string): Promise<LineupSlot[][] | null> {
  const details = await repo.get(partyId).catch(() => null)
  if (!details) return null
  return discordLineup(details.party, groups(details.party, details.members))
}
