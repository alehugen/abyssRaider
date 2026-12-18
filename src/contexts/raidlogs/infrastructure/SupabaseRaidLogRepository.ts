import type { SupabaseClient } from '@supabase/supabase-js'
import { DomainError } from '@/shared/domain/DomainError'
import { rethrow } from '@/shared/infrastructure/supabase/rethrow'
import type { Boss, Difficulty, RaidLog, RaidLogDraft, RaidLogRepository } from '../domain/RaidLog'
import type { RaidReport, StoredReport } from '../domain/RaidReport'

const BUCKET = 'raid-logs'
/** O link do print vale 1 hora (a tela pede outro ao abrir de novo). */
const SIGNED_URL_SECONDS = 3600
const LIST_LIMIT = 500

interface Row {
  id: string
  party_id: string | null
  party_name: string
  boss_id: string
  difficulty: Difficulty
  fought_at: string
  duration_seconds: number | null
  url: string | null
  image_path: string | null
  note: string | null
  created_by: string
  report_id: string | null
  boss: { name: string; sort_order: number } | null
  author: { display_name: string } | null
  entries: Array<{
    character_id: string
    owner_id: string
    dps: number | null
    character: { name: string; class_name: string } | null
  }>
}

const COLUMNS = `id, party_id, party_name, boss_id, difficulty, fought_at, duration_seconds, url, image_path, note, created_by, report_id,
  boss:sanctuary_bosses(name, sort_order),
  author:profiles(display_name),
  entries:raid_log_entries(character_id, owner_id, dps, character:characters(name, class_name))`

export function toRaidLog(r: Row): RaidLog {
  return {
    id: r.id,
    partyId: r.party_id,
    partyName: r.party_name,
    bossId: r.boss_id,
    bossName: r.boss?.name ?? r.boss_id,
    bossOrder: r.boss?.sort_order ?? 0,
    difficulty: r.difficulty,
    foughtAt: r.fought_at,
    durationSeconds: r.duration_seconds,
    url: r.url,
    imagePath: r.image_path,
    note: r.note,
    createdBy: r.created_by,
    authorName: r.author?.display_name ?? '',
    entries: r.entries
      .map((e) => ({
        characterId: e.character_id,
        ownerId: e.owner_id,
        name: e.character?.name ?? '?',
        className: e.character?.class_name ?? '',
        dps: e.dps,
      }))
      // Maior DPS primeiro; sem DPS no fim, por nome.
      .sort((a, b) => (b.dps ?? -1) - (a.dps ?? -1) || a.name.localeCompare(b.name)),
    reportId: r.report_id,
  }
}

const EXTENSIONS: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }

export class SupabaseRaidLogRepository implements RaidLogRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async listBosses(sanctuaryId: string): Promise<Boss[]> {
    const { data, error } = await this.client
      .from('sanctuary_bosses')
      .select('id, sanctuary_id, name')
      .eq('sanctuary_id', sanctuaryId)
      .order('sort_order')
    if (error) rethrow(error)
    return (data ?? []).map((b) => ({ id: b.id, sanctuaryId: b.sanctuary_id, name: b.name }))
  }

  async listForParty(partyId: string): Promise<RaidLog[]> {
    const { data, error } = await this.client
      .from('raid_logs')
      .select(COLUMNS)
      .eq('party_id', partyId)
      .order('fought_at', { ascending: false })
      .limit(LIST_LIMIT)
    if (error) rethrow(error)
    return ((data ?? []) as unknown as Row[]).map(toRaidLog)
  }

  async listMine(ownerId: string): Promise<RaidLog[]> {
    // `mine` só filtra (inner join nas entradas da conta); `entries` traz todos os participantes.
    const { data, error } = await this.client
      .from('raid_logs')
      .select(`${COLUMNS}, mine:raid_log_entries!inner(owner_id)`)
      .eq('mine.owner_id', ownerId)
      .order('fought_at', { ascending: false })
      .limit(LIST_LIMIT)
    if (error) rethrow(error)
    return ((data ?? []) as unknown as Row[]).map(toRaidLog)
  }

  async save(partyId: string, d: RaidLogDraft, id?: string): Promise<string> {
    const { data, error } = await this.client.rpc('save_raid_log', {
      p_id: id ?? null,
      p_party_id: partyId,
      p_boss_id: d.bossId,
      p_difficulty: d.difficulty,
      p_fought_at: d.foughtAt,
      p_duration_seconds: d.durationSeconds,
      p_url: d.url,
      p_image_path: d.imagePath,
      p_note: d.note,
      p_entries: d.entries.map((e) => ({ character_id: e.characterId, dps: e.dps })),
    })
    if (error) rethrow(error)
    return data as string
  }

  async remove(log: RaidLog): Promise<void> {
    const { data, error } = await this.client.from('raid_logs').delete().eq('id', log.id).select('id')
    if (error) rethrow(error)
    // A RLS não dá erro: só não apaga.
    if (!data?.length) throw new DomainError('raidlogs.forbidden', 'Só quem enviou o log ou o líder pode excluir.')
    if (log.imagePath) await this.removeImage(log.imagePath).catch(() => {})
  }

  async uploadImage(partyId: string, image: Blob): Promise<string> {
    const path = `${partyId}/${crypto.randomUUID()}.${EXTENSIONS[image.type] ?? 'webp'}`
    const { error } = await this.client.storage.from(BUCKET).upload(path, image, { contentType: image.type, upsert: false })
    if (error) throw error
    return path
  }

  async removeImage(path: string): Promise<void> {
    const { error } = await this.client.storage.from(BUCKET).remove([path])
    if (error) throw error
  }

  async importReport(partyId: string, url: string, report: RaidReport): Promise<string> {
    const { data, error } = await this.client.rpc('import_raid_report', {
      p_party_id: partyId,
      p_url: url.trim(),
      p_report: report,
    })
    if (error) rethrow(error)
    return data as string
  }

  async getReport(id: string): Promise<StoredReport | null> {
    const { data, error } = await this.client
      .from('raid_reports')
      .select('id, party_id, party_name, url, created_by, data')
      .eq('id', id)
      .maybeSingle()
    if (error) rethrow(error)
    if (!data) return null
    return {
      id: data.id,
      partyId: data.party_id,
      partyName: data.party_name,
      url: data.url,
      createdBy: data.created_by,
      report: data.data as RaidReport,
    }
  }

  async removeReport(id: string): Promise<void> {
    const { data, error } = await this.client.from('raid_reports').delete().eq('id', id).select('id')
    if (error) rethrow(error)
    if (!data?.length) {
      throw new DomainError('raidlogs.forbidden', 'Só quem importou o relatório ou o líder pode excluir.')
    }
  }

  async imageUrl(path: string): Promise<string> {
    const { data, error } = await this.client.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
    if (error) throw error
    return data.signedUrl
  }
}
