/**
 * Gera a migration com a lista de tops de cada classe e região:
 *   node scripts/tops-lista.mjs > supabase/migrations/AAAAMMDD000000_tops_lista.sql
 *
 * Nomes e servidores vêm do ranking público do MetaBot.GG, cujos termos permitem o
 * reuso com crédito e link (o app mostra o link na tela). O id de cada personagem
 * vem da busca oficial; a build é lida depois, pelo armory oficial.
 *
 * Ordena por item level: o CP do ranking tem leituras erradas (482 mil com item level 1.146).
 */
const REGIONS = ['la', 'nae', 'naw', 'eu', 'as']
const CLASSES = ['Gladiator', 'Templar', 'Assassin', 'Ranger', 'Sorcerer', 'Spiritmaster', 'Cleric', 'Chanter']
const PER_GROUP = 12

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const text = (html) => html.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&').trim()
const sql = (s) => `'${s.replaceAll("'", "''")}'`

/** `read` fica dentro da tentativa: o corpo também pode demorar demais. */
async function get(url, read, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; AbyssRaider)' }, signal: AbortSignal.timeout(30_000) })
      if (res.ok) return await read(res)
      throw new Error(`${res.status} em ${url}`)
    } catch (e) {
      if (i === tries) throw e
      await wait(5000 * i)
    }
  }
}

async function ranking(region, className) {
  const html = await get(`https://metabot.gg/en/aion-2/leaderboards/${region}/${className.toLowerCase()}`, (r) => r.text())
  return (html.match(/<tr data-k=[\s\S]*?<\/tr>/g) ?? [])
    .map((row) => {
      const href = /href="\/en\/aion-2\/profile\/[a-z]+\/([^/"]+)\/([^"]+)"/.exec(row)
      const cells = row.match(/<td[\s\S]*?<\/td>/g) ?? []
      return href && { server: href[1], name: decodeURIComponent(href[2]), itemLevel: Number(text(cells.at(-1)).replaceAll(',', '')) || 0 }
    })
    .filter(Boolean)
    .sort((a, b) => b.itemLevel - a.itemLevel)
    .slice(0, PER_GROUP)
}

async function resolve(region, { server, name }) {
  const query = new URLSearchParams({ keyword: name, page: '1', size: '30', localeInfo: 'en-US', region })
  const { list } = await get(`https://api-search.plaync.com/aion2global/search/v2/character?${query}`, (r) => r.json())
  return (list ?? []).find((c) => text(c.name) === name && c.serverName.toLowerCase().replaceAll(' ', '-') === server)
}

const rows = []
for (const region of REGIONS) {
  for (const className of CLASSES) {
    const top = await ranking(region, className)
    let found = 0
    for (const player of top) {
      const c = await resolve(region, player)
      if (c) {
        found++
        rows.push(`  (${sql(region)}, ${Number(c.serverId)}, ${sql(decodeURIComponent(c.characterId))}, ${sql(className)}, ${sql(player.name)})`)
      }
      await wait(250)
    }
    console.error(`${region} ${className}: ${found} de ${top.length}`)
    await wait(2000)
  }
}

console.log(`-- Tops de cada classe e região (gerado por scripts/tops-lista.mjs em ${new Date().toISOString().slice(0, 10)}).
-- Nomes: ranking público do MetaBot.GG (https://metabot.gg/en/aion-2/leaderboards); ids: busca oficial do jogo.
-- Pode rodar mais de uma vez; quem já está na lista continua com a build coletada.

insert into public.class_tops (region, server_id, aion_id, class_name, name) values
${rows.join(',\n')}
on conflict (region, server_id, aion_id) do nothing;`)
