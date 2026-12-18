import { DIFFICULTIES, type Difficulty, type RaidLog } from './RaidLog'

/** Desempenho de um personagem num chefe e dificuldade, somando todas as lutas registradas. */
export interface BossSummary {
  characterId: string
  characterName: string
  className: string
  bossId: string
  bossName: string
  bossOrder: number
  difficulty: Difficulty
  fights: number
  /** Maior DPS; null se nenhuma luta tem DPS. */
  best: number | null
  average: number | null
  /** Luta mais rápida, em segundos. */
  fastest: number | null
  /** DPS das lutas mais recentes, da mais antiga para a mais nova. */
  trend: number[]
}

const TREND_SIZE = 10

/** Resumo dos personagens de `ownerId`, por personagem e pela ordem dos chefes na raid. */
export function summarize(logs: RaidLog[], ownerId: string): BossSummary[] {
  const groups = new Map<string, { summary: BossSummary; dps: Array<{ at: number; dps: number }> }>()
  for (const log of logs) {
    for (const e of log.entries) {
      if (e.ownerId !== ownerId) continue
      const key = `${e.characterId}|${log.bossId}|${log.difficulty}`
      let g = groups.get(key)
      if (!g) {
        g = {
          summary: {
            characterId: e.characterId,
            characterName: e.name,
            className: e.className,
            bossId: log.bossId,
            bossName: log.bossName,
            bossOrder: log.bossOrder,
            difficulty: log.difficulty,
            fights: 0,
            best: null,
            average: null,
            fastest: null,
            trend: [],
          },
          dps: [],
        }
        groups.set(key, g)
      }
      g.summary.fights++
      if (log.durationSeconds !== null) {
        g.summary.fastest = Math.min(g.summary.fastest ?? Infinity, log.durationSeconds)
      }
      if (e.dps !== null) g.dps.push({ at: new Date(log.foughtAt).getTime(), dps: e.dps })
    }
  }

  const out = [...groups.values()].map(({ summary, dps }) => {
    if (!dps.length) return summary
    const values = dps.map((d) => d.dps)
    return {
      ...summary,
      best: Math.max(...values),
      average: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
      trend: dps
        .sort((a, b) => a.at - b.at)
        .slice(-TREND_SIZE)
        .map((d) => d.dps),
    }
  })

  return out.sort(
    (a, b) =>
      a.characterName.localeCompare(b.characterName) ||
      a.characterId.localeCompare(b.characterId) ||
      a.bossOrder - b.bossOrder ||
      DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty),
  )
}

/** DPS somado da party na luta; null se ninguém informou. */
export function partyDps(log: RaidLog): number | null {
  const values = log.entries.flatMap((e) => (e.dps === null ? [] : [e.dps]))
  return values.length ? values.reduce((a, b) => a + b, 0) : null
}

/** Chave do filtro de party: a party excluída fica pelo nome. */
export const partyKey = (log: RaidLog): string => log.partyId ?? `name:${log.partyName}`

export interface LogFilter {
  characterId?: string
  bossId?: string
  party?: string
}

export function filterLogs(logs: RaidLog[], f: LogFilter): RaidLog[] {
  return logs.filter(
    (l) =>
      (!f.characterId || l.entries.some((e) => e.characterId === f.characterId)) &&
      (!f.bossId || l.bossId === f.bossId) &&
      (!f.party || partyKey(l) === f.party),
  )
}
