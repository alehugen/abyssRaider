import type { SupabaseClient } from '@supabase/supabase-js'
import { currentLocale } from '@/shared/i18n'
import type { StoredBuild, StoredNames } from '@/contexts/character/infrastructure/SupabaseClassTopsRepository'
import type { ArcanaCatalogSource, ObservedCard, ObservedSkill } from '../domain/ArcanaCatalog'

/** Igual à tela dos tops: quem não foi coletado nesse prazo saiu do armory. */
const MAX_AGE_DAYS = 21

interface Row {
  equipment: StoredBuild['equipment'] | null
  skills: StoredBuild['skills'] | null
  names: StoredNames | null
}

/** As cartas e as skills da classe que aparecem nas builds dos tops. */
export function toObservations(rows: readonly Row[]): { cards: ObservedCard[]; skills: ObservedSkill[] } {
  const cards: ObservedCard[] = []
  const skills = new Map<number, ObservedSkill>()
  const cardIcons = new Map<number, string>()

  for (const { equipment, skills: classSkills, names } of rows) {
    if (!names) continue
    for (const g of equipment ?? []) {
      if (!g.slotName.startsWith('Arcana')) continue
      const set = g.set ? names.sets[g.set] : undefined
      for (const s of g.skills) if (s.icon) cardIcons.set(s.id, s.icon)
      cards.push({
        slot: g.slotName,
        itemId: g.itemId,
        name: names.items[g.itemId] ?? '',
        category: names.categories[g.itemId] ?? '',
        icon: g.icon,
        enchant: g.enchantLevel,
        set: set ? { id: g.set!, ...set } : null,
        skills: g.skills.map(({ id, level }) => ({ id, level })),
      })
    }
    for (const s of classSkills ?? []) {
      if (skills.has(s.id) || !names.skills[s.id]) continue
      skills.set(s.id, { id: s.id, name: names.skills[s.id]!, icon: s.icon, kind: s.category === 'passive' ? 'passive' : 'active' })
    }
  }
  for (const s of skills.values()) s.icon ??= cardIcons.get(s.id) ?? null
  return { cards, skills: [...skills.values()] }
}

export class SupabaseArcanaCatalogSource implements ArcanaCatalogSource {
  private readonly supabase: SupabaseClient

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase
  }

  async observe(className: string): Promise<{ cards: ObservedCard[]; skills: ObservedSkill[] }> {
    const since = new Date(Date.now() - MAX_AGE_DAYS * 86_400_000).toISOString()
    const { data, error } = await this.supabase
      .from('class_tops')
      .select(`equipment:build->equipment, skills:build->skills, names:names->${currentLocale().slice(0, 2)}`)
      .eq('class_name', className)
      .not('build', 'is', null)
      .gte('synced_at', since)
      // Os de maior item level (índice class_tops_class_idx): a mesma amostra a cada carregamento.
      .order('item_level', { ascending: false, nullsFirst: false })
      .limit(200)
    if (error) throw error
    return toObservations(data as unknown as Row[])
  }
}
