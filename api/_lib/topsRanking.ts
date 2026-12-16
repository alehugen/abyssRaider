import { USER_AGENT } from './http.js'
import { searchCharacters, stripTags, type Region } from './aion.js'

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

/** Ordena por item level: o CP do ranking tem leituras erradas (482 mil com item level 1.146). */
export function parseRanking(html: string): Array<{ server: string; name: string }> {
  return (html.match(/<tr data-k=[\s\S]*?<\/tr>/g) ?? [])
    .flatMap((row) => {
      const href = /href="\/en\/aion-2\/profile\/[a-z]+\/([^/"]+)\/([^"]+)"/.exec(row)
      const lastCell = row.match(/<td[\s\S]*?<\/td>/g)?.at(-1)
      if (!href || !lastCell) return []
      const itemLevel = Number(stripTags(lastCell).replace(/\D/g, ''))
      return [{ server: href[1]!, name: decodeURIComponent(href[2]!), itemLevel }]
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
    const match = found.find((c) => c.name === name && c.serverName.toLowerCase().replaceAll(' ', '-') === server)
    if (match) players.push({ serverId: match.serverId, id: match.id, name })
  }
  return players
}
