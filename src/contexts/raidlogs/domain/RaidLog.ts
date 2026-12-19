import { DomainError } from '@/shared/domain/DomainError'

/**
 * Log de uma luta da party contra um chefe: link de uma ferramenta de DPS e/ou print, com quem
 * participou e o DPS de cada um (digitados; o app não lê o conteúdo do link nem da imagem).
 */
export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export interface Boss {
  id: string
  sanctuaryId: string
  name: string
}

export interface RaidLogEntry {
  characterId: string
  ownerId: string
  name: string
  className: string
  dps: number | null
}

export interface RaidLog {
  id: string
  /** Null quando a party foi excluída (o log continua no histórico de quem participou). */
  partyId: string | null
  partyName: string
  bossId: string
  bossName: string
  /** Ordem do chefe na raid, para listar na ordem do jogo. */
  bossOrder: number
  difficulty: Difficulty
  foughtAt: string
  durationSeconds: number | null
  url: string | null
  /** Caminho do print no Storage; o link para abrir vem de RaidLogRepository.imageUrl. */
  imagePath: string | null
  note: string | null
  createdBy: string
  authorName: string
  entries: RaidLogEntry[]
}

export interface RaidLogDraft {
  bossId: string
  difficulty: Difficulty
  foughtAt: string
  durationSeconds: number | null
  url: string | null
  imagePath: string | null
  note: string | null
  entries: Array<{ characterId: string; dps: number | null }>
}

export interface RaidLogRepository {
  listBosses(sanctuaryId: string): Promise<Boss[]>
  /** Da luta mais recente para a mais antiga. */
  listForParty(partyId: string): Promise<RaidLog[]>
  /** As lutas de que algum personagem da conta participou, da mais recente para a mais antiga. */
  listMine(ownerId: string): Promise<RaidLog[]>
  /** Cria (sem `id`) ou edita. Devolve o id do log. */
  save(partyId: string, draft: RaidLogDraft, id?: string): Promise<string>
  remove(log: RaidLog): Promise<void>
  /** Sobe o print na pasta da party e devolve o caminho. */
  uploadImage(partyId: string, image: Blob): Promise<string>
  removeImage(path: string): Promise<void>
  /** Link temporário para abrir o print. */
  imageUrl(path: string): Promise<string>
  /**
   * Posta o log no Discord da party (webhook dos avisos), marcando quem participou.
   * `groups`: ids dos personagens por grupo (PT1, PT2...), como a formação está na tela.
   * Devolve quantas pessoas foram marcadas.
   */
  notifyDiscord(log: RaidLog, groups: string[][] | null): Promise<number>
}

/**
 * Ferramentas que o pessoal mais usa: o link aparece com o nome delas. `embed`: o site deixa
 * ser aberto dentro de outro (sem X-Frame-Options nem frame-ancestors); o shugo.gg proíbe.
 */
const TOOLS = [
  { id: 'shugo', host: 'shugo.gg', embed: false },
  { id: 'questlog', host: 'questlog.gg', embed: true },
  { id: 'notmeter', host: 'notmeter.com', embed: true },
] as const
export type LogTool = (typeof TOOLS)[number]['id']

export const TOOL_NAMES: Record<LogTool, string> = { shugo: 'shugo.gg', questlog: 'questlog.gg', notmeter: 'notMeter' }

export function logTool(url: string): LogTool | null {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
  return TOOLS.find((t) => host === t.host || host.endsWith(`.${t.host}`))?.id ?? null
}

/** O log abre dentro do app (iframe) em vez de numa aba nova. */
export function canEmbed(url: string): boolean {
  const tool = logTool(url)
  return url.startsWith('https://') && TOOLS.some((t) => t.id === tool && t.embed)
}

export const NOTE_MAX = 200
const URL_MAX = 500
const DPS_MAX = 100_000_000
const DURATION_MAX = 7200

/** "4:32", "1:02:03" ou "95" (segundos). Vazio = null; formato inválido = NaN. */
export function parseDuration(text: string): number | null {
  const s = text.trim()
  if (!s) return null
  if (!/^\d+(:\d{1,2}){0,2}$/.test(s)) return Number.NaN
  const parts = s.split(':').map(Number)
  if (parts.slice(1).some((n) => n > 59)) return Number.NaN
  return parts.reduce((total, n) => total * 60 + n, 0)
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Aceita separador de milhar ("1.234.567"). Vazio = null; outro texto = NaN. */
export function parseDps(text: string): number | null {
  const s = text.trim().replace(/[\s.,]/g, '')
  if (!s) return null
  return /^\d+$/.test(s) ? Number(s) : Number.NaN
}

const isWhole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
const clean = (s: string | null) => s?.trim() || null

/** Confere e limpa antes de salvar (o banco repete as regras). */
export function prepareLogDraft(draft: RaidLogDraft, now = new Date()): RaidLogDraft {
  const url = clean(draft.url)
  const note = clean(draft.note)
  const imagePath = clean(draft.imagePath)

  if (!url && !imagePath) throw new DomainError('raidlogs.attachment_required', 'Mande o link ou o print do log.')
  if (url && (!/^https:\/\/\S+$/.test(url) || url.length > URL_MAX)) {
    throw new DomainError('raidlogs.url_invalid', 'O link do log precisa começar com https://.')
  }
  if (note && note.length > NOTE_MAX) {
    throw new DomainError('raidlogs.note_too_long', `O recado pode ter até ${NOTE_MAX} caracteres.`)
  }
  const fought = new Date(draft.foughtAt).getTime()
  if (Number.isNaN(fought) || fought > now.getTime() + 5 * 60_000) {
    throw new DomainError('raidlogs.date_invalid', 'A data da luta precisa ser no último ano, até agora.')
  }
  if (draft.durationSeconds !== null && !isWhole(draft.durationSeconds, 1, DURATION_MAX)) {
    throw new DomainError('raidlogs.duration_invalid', 'Tempo de luta inválido. Use minutos:segundos, até 2 horas.')
  }

  const seen = new Set<string>()
  const entries = draft.entries.filter((e) => !seen.has(e.characterId) && seen.add(e.characterId))
  if (!entries.length) throw new DomainError('raidlogs.entries_required', 'Marque quem participou da luta.')
  if (entries.some((e) => e.dps !== null && !isWhole(e.dps, 0, DPS_MAX))) {
    throw new DomainError('raidlogs.dps_invalid', 'DPS inválido. Use só números.')
  }

  return { ...draft, url, note, imagePath, entries }
}
