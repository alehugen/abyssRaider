/**
 * Relatórios de combate do questlog.gg (Aion 2). O site lê os dados de uma API tRPC pública
 * (sem login, sem CORS): aqui ela é consultada pelo servidor e o relatório volta enxuto, só com
 * o que o app mostra e guarda. Não é uma API documentada: se o formato mudar, a importação
 * falha com mensagem e o resto do app segue igual.
 */
import { AionApiError, getJson, type FetchMessages } from './http.js'

const TRPC = 'https://questlog.gg/aion-2/api/trpc'
const REPORT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface ReportPlayer {
  name: string
  server: number
  /** characterId do jogo: o mesmo `aion_id` dos personagens vinculados no app. */
  aionId: string
  className: string
  dps: number
  /** Percentil do questlog entre lutas iguais; null quando não ranqueada. */
  percentile: number | null
}

export interface ReportFight {
  id: string
  boss: string
  dungeon: string
  difficulty: Difficulty | null
  startedAt: string
  durationMs: number
  killed: boolean
  damage: number
  dps: number
  players: ReportPlayer[]
}

export interface QuestlogReport {
  id: string
  title: string
  region: string
  startedAt: string
  endedAt: string
  /** Tempo da entrada até o último chefe, quando a raid foi concluída. */
  clearMs: number | null
  fights: ReportFight[]
}

const messages = (what: string): FetchMessages => ({
  unreachable: 'Não foi possível falar com o questlog.gg. Tente de novo.',
  timeout: 'O questlog.gg demorou para responder. Tente de novo.',
  rateLimited: 'O questlog.gg pediu para esperar um pouco. Tente de novo em instantes.',
  notFound: `${what} não encontrado no questlog.gg (pode ser privado ou ter sido apagado).`,
  failing: (status) => `O questlog.gg está com problema (erro ${status}). Tente mais tarde.`,
  unexpected: 'O questlog.gg respondeu algo inesperado. Tente mais tarde.',
})

/** Id do relatório num link do questlog (aceita /en/, ?run= e o id da luta no fim). */
export function questlogReportId(url: string): string | null {
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    return null
  }
  if (u.hostname !== 'questlog.gg' && u.hostname !== 'www.questlog.gg') return null
  const id = /\/combat-logs\/reports\/([^/?#]+)/.exec(u.pathname)?.[1]?.toLowerCase() ?? ''
  return REPORT_ID.test(id) ? id : null
}

/** Classes do questlog em minúsculas e com nomes internos (como no CDN da NCSOFT). */
const CLASS_NAMES: Record<string, string> = { elementalist: 'Spiritmaster', fighter: 'Brawler' }
const className = (raw: string) => CLASS_NAMES[raw] ?? raw.charAt(0).toUpperCase() + raw.slice(1)

const DIFFICULTIES: Record<string, Difficulty> = { easy: 'easy', normal: 'normal', advanced: 'hard', hard: 'hard' }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Relatório do questlog + catálogo de dungeons -> formato do app. */
export function normalizeReport(raw: unknown, catalog: unknown): QuestlogReport {
  const r = obj(raw)
  const dungeons = new Map<number, Obj>(arr(catalog).map((d) => [num(obj(d).id), obj(d)]))
  const bossName = (dungeon: Obj, npc: number) =>
    str(obj(arr(dungeon.bosses).find((b) => num(obj(b).npc) === npc)).name)

  const fights = arr(r.fights).map((f): ReportFight => {
    const fight = obj(f)
    const dungeon = dungeons.get(num(fight.dungeon)) ?? {}
    return {
      id: str(fight.id),
      boss: bossName(dungeon, num(fight.npc)) || `#${num(fight.npc)}`,
      dungeon: str(dungeon.name),
      difficulty: DIFFICULTIES[str(dungeon.difficulty)] ?? null,
      startedAt: str(fight.startedAt),
      durationMs: num(fight.durationMs),
      killed: fight.killed === true,
      damage: Math.round(num(fight.damage)),
      dps: Math.round(num(fight.dps)),
      players: arr(fight.players)
        .map((p): ReportPlayer => {
          const player = obj(p)
          return {
            name: str(player.name),
            server: num(player.server),
            aionId: str(player.characterId),
            className: className(str(player.class)),
            dps: Math.round(num(player.dps)),
            percentile: typeof player.percentile === 'number' ? player.percentile : null,
          }
        })
        .sort((a, b) => b.dps - a.dps),
    }
  })

  const run = obj(arr(r.runs)[0])
  return {
    id: str(r.id),
    title: str(r.title).replace(/\s*@.*$/, ''),
    region: str(r.region),
    startedAt: str(r.startedAt),
    endedAt: str(r.endedAt),
    clearMs: typeof run.clearMs === 'number' ? run.clearMs : null,
    fights: fights.sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
  }
}

const trpc = (procedure: string, input: unknown) =>
  `${TRPC}/${procedure}?input=${encodeURIComponent(JSON.stringify(input))}`
const resultOf = (body: unknown) => obj(obj(body).result).data

/** O catálogo (nomes de chefes e dificuldades) muda pouco: fica na memória da função por 1 dia. */
let catalogCache: { at: number; data: unknown } | null = null
const CATALOG_TTL_MS = 24 * 3600_000

async function getCatalog(): Promise<unknown> {
  if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) return catalogCache.data
  const data = resultOf(await getJson(trpc('combatLog.catalog.dungeons', { language: 'en' }), messages('Catálogo')))
  catalogCache = { at: Date.now(), data }
  return data
}

export async function getQuestlogReport(id: string): Promise<QuestlogReport> {
  const [raw, catalog] = await Promise.all([
    getJson(trpc('combatLog.reports.report', { id }), messages('Relatório')).then(resultOf),
    getCatalog(),
  ])
  const status = str(obj(raw).status)
  if (status && status !== 'processed') {
    throw new AionApiError('O questlog.gg ainda está processando esse relatório. Tente de novo em alguns minutos.', 409)
  }
  const report = normalizeReport(raw, catalog)
  if (!report.id || !report.fights.length) {
    throw new AionApiError('Esse relatório do questlog.gg não tem lutas.', 422)
  }
  return report
}

/** Só para os testes: o cache vive entre chamadas da mesma função. */
export function resetQuestlogCache(): void {
  catalogCache = null
}
