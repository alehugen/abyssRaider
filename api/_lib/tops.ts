import {
  getBoards,
  getBuild,
  getCharacter,
  getItem,
  isRegion,
  type AionCharacter,
  type AionGear,
  type AionItemDetail,
  type AionSkill,
  type Lang,
  type Region,
} from './aion.js'
import { isAuthorized } from './internal.js'
import { isRankedClass, type RankedPlayer } from './topsRanking.js'

/**
 * Coleta dos tops de cada classe, pedida pelo banco (tops_tick) em duas partes:
 *   { ranking: { region, className } }  quem são os tops de um grupo (renova a lista)
 *   { characters: [...] }               a build de alguns deles, lida do armory oficial
 */

export interface TopRef {
  region: Region
  serverId: number
  id: string
}

/** class_tops.build: só ids e números. Lido em SupabaseClassTopsRepository (no front). */
export interface StoredBuild {
  equipment: Array<
    Omit<AionGear, 'name'> & {
      level: number | null
      /** Linhas de atributo da peça ("CombatSpeed", "13%"). */
      lines: Array<{ id: string; value: string }>
      /** Skills que a peça dá: nas cartas e nas linhas das outras peças. */
      skills: Array<{ id: number; icon: string | null; level: number }>
      /** Chave em StoredNames.sets. */
      set: string | null
    }
  >
  skills: Array<Omit<AionSkill, 'name'>>
  /** Nós abertos de cada tabuleiro. */
  boards: Array<{ id: number; open: number[] }>
}

/** class_tops.names[idioma]: os textos do jogo, pelo id. Chaves sem hífen: o front pede só uma ("names->pt"). */
export interface StoredNames {
  items: Record<string, string>
  skills: Record<string, string>
  /** Atributos das linhas ("CombatSpeed": "Velocidade de Combate"). */
  stats: Record<string, string>
  /** Tipo da carta ("Cálice") pelo id do item. */
  categories: Record<string, string>
  sets: Record<string, { name: string; bonuses: Array<{ pieces: number; effects: string[] }> }>
}

export interface TopReading {
  character: AionCharacter
  build: StoredBuild
  names: Record<'pt' | 'en' | 'es', StoredNames>
}

const MAX_BATCH = 3
const PARALLEL = 5
const isArcana = (g: AionGear) => g.slotName.startsWith('Arcana')

/**
 * Nomes dos atributos em inglês e espanhol, guardados enquanto a função está quente: são
 * poucos e iguais para todos, e cada um que falta custa consultas a mais.
 */
const knownStats: Record<'en' | 'es', Map<string, string>> = { en: new Map(), es: new Map() }

async function eachParallel<T>(items: readonly T[], run: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items]
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await run(item)
    }),
  )
}

/**
 * Personagem e build inteiros, ou erro: guardar uma build pela metade estragaria a estatística.
 * Uma peça que o jogo responde vazia (sem erro) fica sem detalhe: é permanente, e descartar o
 * top inteiro por ela perderia mais do que ganha.
 */
export async function readTop(ref: TopRef): Promise<TopReading | null> {
  const [character, pt, en, es] = await Promise.all([
    getCharacter(ref),
    getBuild({ ...ref, lang: 'pt-BR' }),
    getBuild({ ...ref, lang: 'en' }),
    getBuild({ ...ref, lang: 'es' }),
  ])
  if (!character || !pt || !en || !es) return null

  const namesOf = (build: typeof pt): StoredNames => ({
    items: Object.fromEntries(build.equipment.map((g) => [g.itemId, g.name])),
    skills: Object.fromEntries(build.skills.map((s) => [s.id, s.name])),
    stats: {},
    categories: {},
    sets: {},
  })
  const names = { pt: namesOf(pt), en: namesOf(en), es: namesOf(es) }
  const read = (gear: AionGear, lang: Lang) =>
    getItem({ ...ref, itemId: gear.itemId, slot: gear.slot, enchantLevel: gear.enchantLevel, lang })
  const learn = (texts: StoredNames, gear: AionGear, item: AionItemDetail) => {
    for (const s of item.subStats) texts.stats[s.id] = s.name
    for (const s of item.skills) texts.skills[s.id] ??= s.name
    if (!isArcana(gear)) return
    texts.categories[gear.itemId] = item.category
    if (item.set) texts.sets[item.set.id] = { name: item.set.name, bonuses: item.set.bonuses }
  }

  // 1. Todas as peças, em português.
  const items = new Map<AionGear, AionItemDetail>()
  await eachParallel(pt.equipment, async (gear) => {
    const item = await read(gear, 'pt-BR')
    if (!item) return
    items.set(gear, item)
    learn(names.pt, gear, item)
  })

  // 2. Nos outros idiomas, só as cartas e as peças com algum nome que ainda falta.
  for (const lang of ['en', 'es'] as const) {
    const texts = names[lang]
    const learned = new Set([...knownStats[lang].keys(), ...Object.keys(texts.skills)])
    const needed = [...items].filter(([gear, item]) => {
      const ids = [...item.subStats, ...item.skills].map((x) => String(x.id))
      const brings = ids.some((id) => !learned.has(id))
      for (const id of ids) learned.add(id)
      return brings || isArcana(gear)
    })
    await eachParallel(needed, async ([gear]) => {
      const item = await read(gear, lang)
      if (item) learn(texts, gear, item)
    })
    for (const [id, name] of Object.entries(texts.stats)) knownStats[lang].set(id, name)
    for (const id of Object.keys(names.pt.stats)) texts.stats[id] ??= knownStats[lang].get(id) ?? names.pt.stats[id]!
  }

  const equipment: StoredBuild['equipment'] = pt.equipment.map((gear) => {
    const { name: _, ...piece } = gear
    const item = items.get(gear)
    return {
      ...piece,
      level: item?.level ?? null,
      lines: (item?.subStats ?? []).map(({ id, value }) => ({ id, value })),
      skills: (item?.skills ?? []).map(({ id, icon, level }) => ({ id, icon, level })),
      set: item?.set?.id ?? null,
    }
  })

  const boards = await getBoards({ ...ref, boardIds: pt.daevanion.map((b) => b.id), lang: 'pt-BR' })
  return {
    character,
    names,
    build: {
      equipment,
      skills: pt.skills.map(({ name: _, ...skill }) => skill),
      boards: boards.map((b) => ({ id: b.id, open: b.nodes.filter((n) => n.open).map((n) => n.id) })),
    },
  }
}

export type CollectRequest = { characters: TopRef[] } | { ranking: { region: Region; className: string } }

export function parseCollectRequest(body: unknown): CollectRequest | null {
  const { characters, ranking } = (body ?? {}) as {
    characters?: unknown
    ranking?: { region?: unknown; className?: unknown }
  }
  if (ranking) {
    const { region, className } = ranking
    return isRegion(region) && isRankedClass(className) ? { ranking: { region, className } } : null
  }
  if (!Array.isArray(characters) || !characters.length || characters.length > MAX_BATCH) return null
  const refs = characters.map((c: Partial<TopRef> | null) =>
    isRegion(c?.region) && Number.isInteger(c.serverId) && typeof c.id === 'string' && c.id && c.id.length <= 128
      ? { region: c.region, serverId: c.serverId as number, id: c.id }
      : null,
  )
  return refs.every((r) => r !== null) ? { characters: refs } : null
}

export interface CollectDeps {
  secret: string | undefined
  readTop: typeof readTop
  readRanking: (region: Region, className: string) => Promise<RankedPlayer[]>
  saveTop: (top: TopReading) => Promise<void>
  saveRanking: (region: Region, className: string, players: RankedPlayer[]) => Promise<void>
}

/** POST /api/tops/collect (quem chama é o banco). Um que falha não impede os outros. */
export async function handleCollect(request: Request, deps: CollectDeps): Promise<Response> {
  if (!isAuthorized(request, deps.secret)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const job = parseCollectRequest(await request.json().catch(() => null))
  if (!job) return Response.json({ error: 'corpo inválido' }, { status: 400 })

  if ('ranking' in job) {
    const { region, className } = job.ranking
    try {
      const players = await deps.readRanking(region, className)
      // A página mudou de formato ou veio vazia: a lista atual continua valendo.
      if (!players.length) throw new Error(`ranking vazio: ${region} ${className}`)
      await deps.saveRanking(region, className, players)
      return Response.json({ listed: players.length })
    } catch (e) {
      console.error('[tops]', e)
      return Response.json({ error: 'ranking indisponível' }, { status: 502 })
    }
  }

  const result = { saved: 0, missing: 0, failed: 0 }
  for (const ref of job.characters) {
    try {
      const top = await deps.readTop(ref)
      if (!top) {
        result.missing++
        continue
      }
      await deps.saveTop(top)
      result.saved++
    } catch (e) {
      console.error('[tops]', e)
      result.failed++
    }
  }
  return Response.json(result)
}
