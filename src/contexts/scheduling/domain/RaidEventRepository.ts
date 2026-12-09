import type { LineupSlot } from '@/contexts/party/domain/Party'
import type { AgendaEntry, RaidEvent, RsvpStatus } from './RaidEvent'

export interface RaidEventRepository {
  /** Próximas raids da party (inclui as das últimas 6 horas, que podem estar acontecendo). */
  listForParty(partyId: string): Promise<RaidEvent[]>
  /** Próximas raids de todas as parties em que o usuário é membro aceito. */
  listAgenda(userId: string): Promise<AgendaEntry[]>
  schedule(partyId: string, startsAt: readonly Date[], note: string | null): Promise<void>
  /** Líder: muda horário e recado (quem respondeu continua respondido; os membros são avisados). */
  update(eventId: string, startsAt: Date, note: string | null): Promise<void>
  cancel(eventId: string): Promise<void>
  respond(eventId: string, memberId: string, status: RsvpStatus): Promise<void>
  /** Líder: lembrete manual (sino dos membros e, se configurado, o canal do Discord com a formação, se veio). */
  remind(eventId: string, lineup: LineupSlot[][] | null): Promise<{ notified: number; discord: boolean }>
}
