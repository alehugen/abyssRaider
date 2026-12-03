import type { SupabaseClient } from '@supabase/supabase-js'
import type { Faction, Region } from '../domain/Character'
import type { ClassTop, ClassTopsRepository, TopBuild } from '../domain/ClassTop'

/** A coleta é semanal: quem passou disso sumiu do armory (renomeado, transferido). */
const MAX_AGE_DAYS = 21

interface TopRow {
  id: number
  region: Region
  server_id: number
  aion_id: string
  class_name: string
  name: string
  server_name: string
  faction: Faction
  level: number
  item_level: number | null
  combat_power: number | null
  portrait_url: string | null
  synced_at: string
}

export function rowToTop(row: TopRow): ClassTop {
  return {
    topId: row.id,
    syncedAt: new Date(row.synced_at),
    character: {
      id: row.aion_id,
      name: row.name,
      faction: row.faction,
      className: row.class_name,
      level: row.level,
      region: row.region,
      serverId: row.server_id,
      serverName: row.server_name,
      ...(row.combat_power != null ? { combatPower: row.combat_power } : {}),
      ...(row.item_level != null ? { itemLevel: row.item_level } : {}),
      ...(row.portrait_url ? { portraitUrl: row.portrait_url } : {}),
    },
  }
}

export class SupabaseClassTopsRepository implements ClassTopsRepository {
  private readonly supabase: SupabaseClient

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase
  }

  async list(className: string): Promise<ClassTop[]> {
    const since = new Date(Date.now() - MAX_AGE_DAYS * 86_400_000).toISOString()
    const { data, error } = await this.supabase
      .from('class_tops')
      .select('id, region, server_id, aion_id, class_name, name, server_name, faction, level, item_level, combat_power, portrait_url, synced_at')
      .eq('class_name', className)
      .gte('synced_at', since)
      .order('item_level', { ascending: false, nullsFirst: false })
      .limit(200)
    if (error) throw error
    return (data as TopRow[]).map(rowToTop)
  }

  async builds(topIds: readonly number[]): Promise<Map<number, TopBuild>> {
    const { data, error } = await this.supabase.from('class_tops').select('id, build').in('id', [...topIds])
    if (error) throw error
    return new Map((data as Array<{ id: number; build: TopBuild }>).map((r) => [r.id, r.build]))
  }
}
