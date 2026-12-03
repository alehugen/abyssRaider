import {
  getBoards,
  getBuild,
  getCharacter,
  getItem,
  isRegion,
  LANGS,
  type AionCharacter,
  type AionGear,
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

/** Leitura completa, ou erro: guardar uma build pela metade estragaria a estatística. */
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
    categories: {},
    sets: {},
  })
  const names = { pt: namesOf(pt), en: namesOf(en), es: namesOf(es) }
  const textsIn = (lang: Lang) => names[lang === 'pt-BR' ? 'pt' : lang]

  // Só as cartas têm textos próprios (tipo, conjunto): das outras peças basta um idioma.
  const equipment: StoredBuild['equipment'] = []
  const jobs = pt.equipment.flatMap((gear) => (isArcana(gear) ? LANGS : (['pt-BR'] as const)).map((lang) => ({ gear, lang })))
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const { gear, lang } = job
        const item = await getItem({ ...ref, itemId: gear.itemId, slot: gear.slot, enchantLevel: gear.enchantLevel, lang })
        if (isArcana(gear) && item) {
          const texts = textsIn(lang)
          texts.categories[gear.itemId] = item.category
          for (const s of item.skills) texts.skills[s.id] ??= s.name
          if (item.set) texts.sets[item.set.id] = { name: item.set.name, bonuses: item.set.bonuses }
        }
        if (lang !== 'pt-BR') continue
        const { name: _, ...piece } = gear
        equipment.push({
          ...piece,
          level: item?.level ?? null,
          skills: isArcana(gear) ? (item?.skills ?? []).map(({ id, icon, level }) => ({ id, icon, level })) : [],
          set: item?.set?.id ?? null,
        })
      }
    }),
  )

  const boards = await getBoards({ ...ref, boardIds: pt.daevanion.map((b) => b.id), lang: 'pt-BR' })
  return {
    character,
    names,
    build: {
      equipment: equipment.sort((a, b) => a.slot - b.slot),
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
