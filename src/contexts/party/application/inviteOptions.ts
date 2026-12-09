import { t } from '@/shared/i18n'
import type { LinkedCharacter } from '@/contexts/character/domain/LinkedCharacter'
import { isFull, type Membership, type PartySummary } from '../domain/Party'

export type { Membership }

export type InviteState =
  | 'can-invite'
  /** Pediu para entrar: convidar = aceitar o pedido. */
  | 'requested'
  | 'invited'
  | 'member'
  | 'blocked'

export interface InviteOption {
  summary: PartySummary
  state: InviteState
  /** Motivo quando bloqueado; em can-invite, aviso de item level abaixo do santuário. */
  reason: string | null
}

/**
 * Para cada party que o usuário lidera, o que dá para fazer com este personagem.
 * As mesmas regras são garantidas no banco (invite_to_party / check_party_member).
 */
export function inviteOptions(
  led: readonly PartySummary[],
  linked: LinkedCharacter,
  memberships: readonly Membership[],
): InviteOption[] {
  const c = linked.character
  return led.map((summary) => {
    const p = summary.party
    const mine = memberships.find((m) => m.partyId === p.id && m.characterLinkId === linked.linkId)
    const option = (state: InviteState, reason: string | null = null): InviteOption => ({ summary, state, reason })

    if (mine?.status === 'accepted') return option('member')
    if (mine?.status === 'invited') return option('invited')
    if (isFull(p, summary.acceptedCount)) return option('blocked', t('party.invite.blocked.full'))
    if (mine?.status === 'pending') return option('requested')

    if (c.region !== p.region) return option('blocked', t('party.invite.blocked.otherRegion'))
    const otherChar = memberships.some(
      (m) => m.partyId === p.id && m.ownerId === linked.ownerId && m.characterLinkId !== linked.linkId && m.status !== 'declined',
    )
    if (otherChar) return option('blocked', t('party.invite.blocked.otherCharacter'))
    // Item level abaixo não barra: quem está chegando lá pode ser convidado antes.
    const min = p.sanctuary.minItemLevel
    if (min && (c.itemLevel ?? 0) < min) return option('can-invite', t('party.invite.belowItemLevel', { min }))
    return option('can-invite')
  })
}
