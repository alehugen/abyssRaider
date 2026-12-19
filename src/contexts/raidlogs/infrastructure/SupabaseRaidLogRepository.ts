import type { SupabaseClient } from '@supabase/supabase-js'
import { DomainError } from '@/shared/domain/DomainError'
import { rethrow } from '@/shared/infrastructure/supabase/rethrow'
import type { RaidLog, RaidLogRepository } from '../domain/RaidLog'

const LIST_LIMIT = 500

interface Row {
  id: string
  party_id: string | null
  party_name: string
  url: string
  created_by: string
  created_at: string
  boss: { name: string } | null
  author: { display_name: string } | null
}

const COLUMNS = 'id, party_id, party_name, url, created_by, created_at, boss:sanctuary_bosses(name), author:profiles(display_name)'

export function toRaidLog(r: Row): RaidLog {
  return {
    id: r.id,
    partyId: r.party_id,
    partyName: r.party_name,
    url: r.url,
    createdBy: r.created_by,
    authorName: r.author?.display_name ?? '',
    createdAt: r.created_at,
    bossName: r.boss?.name ?? null,
  }
}

export class SupabaseRaidLogRepository implements RaidLogRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async listForParty(partyId: string): Promise<RaidLog[]> {
    // Logs antigos só com print (do formulário completo) não têm o que abrir: ficam de fora.
    const { data, error } = await this.client
      .from('raid_logs')
      .select(COLUMNS)
      .eq('party_id', partyId)
      .not('url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(LIST_LIMIT)
    if (error) rethrow(error)
    return ((data ?? []) as unknown as Row[]).map(toRaidLog)
  }

  async add(partyId: string, url: string): Promise<string> {
    const { data, error } = await this.client.rpc('add_party_log', { p_party_id: partyId, p_url: url })
    if (error) rethrow(error)
    return data as string
  }

  async remove(log: RaidLog): Promise<void> {
    const { data, error } = await this.client.from('raid_logs').delete().eq('id', log.id).select('id')
    if (error) rethrow(error)
    // A RLS não dá erro: só não apaga.
    if (!data?.length) throw new DomainError('raidlogs.forbidden', 'Só quem enviou o log ou o líder pode excluir.')
  }

  async notifyDiscord(log: RaidLog, groups: string[][] | null): Promise<number> {
    const { data, error } = await this.client.rpc('announce_raid_log', { p_log_id: log.id, p_groups: groups })
    if (error) rethrow(error)
    return Number(data) || 0
  }
}
