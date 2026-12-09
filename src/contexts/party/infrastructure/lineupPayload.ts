import type { LineupSlot } from '../domain/Party'

/** Formação no formato das funções do Discord no banco (p_lineup). */
export function lineupPayload(lineup: LineupSlot[][]) {
  return lineup.map((group) => group.map((s) => ('memberId' in s ? { member_id: s.memberId } : { open: s.open })))
}
