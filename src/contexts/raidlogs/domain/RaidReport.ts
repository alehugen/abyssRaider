import type { Difficulty } from './RaidLog'

/**
 * Relatório de uma raid importado do questlog.gg: todas as tentativas (kills e wipes) de cada
 * chefe, com o DPS de cada jogador. Mesmo formato que /api/aion/questlog devolve.
 */
export interface ReportPlayer {
  name: string
  server: number
  /** characterId do jogo (o `id` dos personagens vinculados no app). */
  aionId: string
  className: string
  dps: number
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

export interface RaidReport {
  id: string
  title: string
  region: string
  startedAt: string
  endedAt: string
  clearMs: number | null
  fights: ReportFight[]
}

/** Relatório guardado numa party. */
export interface StoredReport {
  id: string
  partyId: string | null
  partyName: string
  url: string
  createdBy: string
  report: RaidReport
}

export interface QuestlogSource {
  /** Busca e resume o relatório de um link do questlog.gg. */
  fetchReport(url: string): Promise<RaidReport>
  /** Lê os dados do relatório que a pessoa copiou de questlogDataUrl (quando o questlog barra a busca). */
  readPasted(url: string, data: string): Promise<RaidReport>
}

/**
 * Endereço da API do questlog com os dados do relatório do link. O questlog barra o nosso
 * servidor, mas abre no navegador de quem joga: a pessoa abre, copia e cola no app.
 */
export function questlogDataUrl(url: string): string | null {
  const id = /^https:\/\/(?:www\.)?questlog\.gg\/.*\/combat-logs\/reports\/([0-9a-f-]{36})(?:[/?#]|$)/i.exec(url.trim())?.[1]
  if (!id) return null
  const input = encodeURIComponent(JSON.stringify({ id: id.toLowerCase() }))
  return `https://questlog.gg/aion-2/api/trpc/combatLog.reports.report?input=${input}`
}

/** Um chefe do relatório com as tentativas dele, na ordem em que foram feitas. */
export interface BossTab {
  boss: string
  pulls: ReportFight[]
  /** O kill (o último, se houver mais de um); sem kill, a última tentativa. */
  main: ReportFight
  killed: boolean
}

/** Abas por chefe, na ordem em que a party enfrentou cada um. */
export function bossTabs(report: RaidReport): BossTab[] {
  const byBoss = new Map<string, ReportFight[]>()
  const ordered = [...report.fights].sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const f of ordered) byBoss.set(f.boss, [...(byBoss.get(f.boss) ?? []), f])
  return [...byBoss].map(([boss, pulls]) => {
    const main = [...pulls].reverse().find((f) => f.killed) ?? pulls[pulls.length - 1]
    return { boss, pulls, main, killed: main.killed }
  })
}

export function reportTotals(report: RaidReport) {
  const kills = report.fights.filter((f) => f.killed).length
  return {
    kills,
    wipes: report.fights.length - kills,
    difficulty: report.fights.find((f) => f.difficulty)?.difficulty ?? null,
  }
}
