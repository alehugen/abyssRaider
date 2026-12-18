import { USER_AGENT } from './http.js'
import { searchCharacters, type Region } from './aion.js'
import { decodeEntities } from './patchNotes.js'

/**
 * Quem são os tops de uma classe numa região. Os nomes vêm do ranking público do
 * MetaBot.GG, cujos termos permitem o reuso com crédito e link (TopsCard.vue mostra);
 * o id de cada personagem vem da busca oficial.
 */

/** As classes do ranking do MetaBot.GG (o endereço usa o nome em minúsculas). */
const CLASSES = ['Gladiator', 'Templar', 'Assassin', 'Ranger', 'Sorcerer', 'Spiritmaster', 'Cleric', 'Chanter', 'Brawler']
/** Um pouco mais que o grupo usado na tela (10): alguns somem ou trocam de nome na semana. */
const PER_GROUP = 12

export interface RankedPlayer {
  serverId: number
  id: string
  name: string
}

export function isRankedClass(value: unknown): value is string {
  return typeof value === 'string' && CLASSES.includes(value)
}

/** "Lady Siel" -> "lady-siel": o mesmo formato do serverName da busca oficial em readRanking. */
const serverSlug = (name: string) => name.trim().toLowerCase().replaceAll(' ', '-')

/**
 * Cada linha traz os dados em data-k ([posição, nome, guilda, CP, variação, item level]) e o
 * servidor no subtítulo ("Zikel · Asmodian"). Ordena por item level: o CP do ranking tem
 * leituras erradas (482 mil com item level 1.146).
 */
export function parseRanking(html: string): Array<{ server: string; name: string }> {
  return (html.match(/<tr data-k=[\s\S]*?<\/tr>/g) ?? [])
    .flatMap((row) => {
      const data = /^<tr data-k="([^"]*)"/.exec(row)?.[1]
      const server = /class="[^"]*_sub">([^<]+)/.exec(row)?.[1]
      if (!data || !server) return []
      let k: unknown
      try {
        k = JSON.parse(decodeEntities(data))
      } catch {
        return []
      }
      const name = Array.isArray(k) ? k[1] : undefined
      const itemLevel = Array.isArray(k) ? k.at(-1) : undefined
      if (typeof name !== 'string' || !name || typeof itemLevel !== 'number') return []
      return [{ server: serverSlug(decodeEntities(server)), name, itemLevel }]
    })
    .sort((a, b) => b.itemLevel - a.itemLevel)
    .slice(0, PER_GROUP)
    .map(({ server, name }) => ({ server, name }))
}

export async function readRanking(region: Region, className: string): Promise<RankedPlayer[]> {
  const res = await fetch(`https://metabot.gg/en/aion-2/leaderboards/${region}/${className.toLowerCase()}`, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`MetaBot.GG respondeu ${res.status}`)

  const players: RankedPlayer[] = []
  for (const { server, name } of parseRanking(await res.text())) {
    const found = await searchCharacters({ region, name }).catch(() => [])
    const match = found.find((c) => c.name === name && serverSlug(c.serverName) === server)
    if (match) players.push({ serverId: match.serverId, id: match.id, name })
  }
  return players
}
