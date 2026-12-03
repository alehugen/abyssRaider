import type { SupabaseClient } from '@supabase/supabase-js'
import { currentLocale } from '@/shared/i18n'
import type { Faction, Region } from '../domain/Character'
import type { Gear, Skill } from '../domain/CharacterBuild'
import type { ClassTop, ClassTopsRepository, TopBuild } from '../domain/ClassTop'
import { skillLine, statLine } from '../domain/gearLines'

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
}

/** Espelho de StoredBuild e StoredNames em api/_lib/tops.ts (quem grava). */
export interface StoredBuild {
  equipment: Array<
    Omit<Gear, 'name'> & {
      level: number | null
      /** Ausente nas builds coletadas antes de 03/12. */
      lines?: Array<{ id: string; value: string }>
      skills: Array<{ id: number; icon: string | null; level: number }>
      set: string | null
    }
  >
  skills: Array<Omit<Skill, 'name'>>
  boards: Array<{ id: number; open: number[] }>
}
export interface StoredNames {
  items: Record<string, string>
  skills: Record<string, string>
  stats?: Record<string, string>
  categories: Record<string, string>
  sets: Record<string, { name: string; bonuses: Array<{ pieces: number; effects: string[] }> }>
}

/** Os textos do jogo entram pelo id. */
export function toTopBuild(build: StoredBuild, names: StoredNames): TopBuild {
  const skillName = (id: number) => names.skills[id] ?? String(id)
  return {
    equipment: build.equipment.map((g) => {
      const set = g.set ? names.sets[g.set] : undefined
      return {
        ...g,
        name: names.items[g.itemId] ?? '',
        category: names.categories[g.itemId] ?? '',
        lines: [
          ...(g.lines ?? []).map((l) => statLine(l.id, names.stats?.[l.id] ?? l.id, l.value)),
          ...g.skills.map((s) => skillLine({ ...s, name: skillName(s.id) })),
        ],
        set: set ? { ...set, equipped: 0 } : null,
      }
    }),
    skills: build.skills.map(({ id, ...s }) => ({ ...s, name: skillName(id) })),
    openNodes: build.boards.flatMap((b) => b.open),
  }
}

function rowToTop(row: TopRow): ClassTop {
  return {
    topId: row.id,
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
      .select('id, region, server_id, aion_id, class_name, name, server_name, faction, level, item_level, combat_power, portrait_url')
      .eq('class_name', className)
      .not('names', 'is', null)
      .gte('synced_at', since)
      .order('item_level', { ascending: false, nullsFirst: false })
      .limit(200)
    if (error) throw error
    return (data as TopRow[]).map(rowToTop)
  }

  async builds(topIds: readonly number[]): Promise<Map<number, TopBuild>> {
    // Só os nomes do idioma da tela: "pt", "en" ou "es".
    const { data, error } = await this.supabase
      .from('class_tops')
      .select(`id, build, names:names->${currentLocale().slice(0, 2)}`)
      .in('id', [...topIds])
    if (error) throw error
    const rows = data as unknown as Array<{ id: number; build: StoredBuild; names: StoredNames | null }>
    return new Map(rows.flatMap((r) => (r.names ? [[r.id, toTopBuild(r.build, r.names)]] : [])))
  }
}
