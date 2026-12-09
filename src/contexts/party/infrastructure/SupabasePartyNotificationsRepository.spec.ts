import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { SupabasePartyNotificationsRepository } from './SupabasePartyNotificationsRepository'

describe('SupabasePartyNotificationsRepository.announce', () => {
  it('manda a formação no formato do banco e devolve quantos convidados foram marcados', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 2, error: null })
    const repo = new SupabasePartyNotificationsRepository({ rpc } as unknown as SupabaseClient)

    const marked = await repo.announce('p1', [[{ memberId: 'm1' }, { open: 'tank' }]])

    expect(marked).toBe(2)
    expect(rpc).toHaveBeenCalledWith('announce_party', {
      p_party_id: 'p1',
      p_lineup: [[{ member_id: 'm1' }, { open: 'tank' }]],
    })
  })
})
