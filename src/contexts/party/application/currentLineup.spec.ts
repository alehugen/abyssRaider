import { describe, expect, it } from 'vitest'
import type { Party, PartyDetails, PartyMember } from '../domain/Party'
import type { PartyRepository } from '../domain/PartyRepository'
import { currentLineup } from './currentLineup'

const party: Party = {
  id: 'p1',
  name: 'Os Daevas',
  sanctuary: { id: 'ludra', name: 'Ludra', minItemLevel: 2800, groupSize: 10 },
  leaderId: 'u-leader',
  leaderCharacterLinkId: 'l-leader',
  region: 'la',
  faction: 'asmodian',
  createdAt: new Date(),
}

function member(key: string, className: string, over: Partial<PartyMember> = {}): PartyMember {
  return {
    id: `m-${key}`,
    partyId: 'p1',
    linked: {
      linkId: `l-${key}`,
      ownerId: `u-${key}`,
      syncedAt: new Date(),
      character: { id: key, name: key, faction: 'asmodian', className, level: 45, region: 'la', serverId: 2401, serverName: 'Siel' },
    },
    ownerName: key,
    ownerAvatarUrl: null,
    status: 'accepted',
    createdAt: new Date(),
    ...over,
  }
}

const repoWith = (get: PartyRepository['get']) => ({ get })

describe('currentLineup', () => {
  it('monta a formação salva da party, com o papel de cada vaga livre', async () => {
    const details: PartyDetails = {
      party,
      members: [
        member('leader', 'Sorcerer', { slot: 0 }),
        member('t', 'Templar', { slot: 5 }),
        member('x', 'Cleric', { status: 'invited' }), // convidado não entra na formação
      ],
    }
    const lineup = await currentLineup(repoWith(async () => details), 'p1')
    expect(lineup).toEqual([
      [{ memberId: 'm-leader' }, { open: 'tank' }, { open: 'healer' }, { open: 'dps' }, { open: 'dps' }],
      [{ memberId: 'm-t' }, { open: 'healer' }, { open: 'dps' }, { open: 'dps' }, { open: 'dps' }],
    ])
  })

  it('party sumiu ou não carregou: sem formação (o lembrete sai do jeito antigo)', async () => {
    expect(await currentLineup(repoWith(async () => null), 'p1')).toBeNull()
    expect(await currentLineup(repoWith(async () => Promise.reject(new Error('offline'))), 'p1')).toBeNull()
  })
})
