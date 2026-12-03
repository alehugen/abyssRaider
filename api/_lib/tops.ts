import {
  getBoards,
  getBuild,
  getCharacter,
  getItem,
  isRegion,
  type AionBuild,
  type AionCharacter,
  type AionGear,
  type AionItemDetail,
  type Region,
} from './aion.js'
import { isAuthorized } from './internal.js'

/**
 * Coleta dos tops de cada classe. O banco manda poucos personagens por vez (tops_tick);
 * aqui a build de cada um é lida do armory oficial e enxugada para o que a comparação usa.
 */

export interface TopRef {
  region: Region
  serverId: number
  id: string
}

/** O que fica guardado (class_tops.build). Espelho de TopBuild em src/contexts/character/domain/ClassTop.ts. */
export interface TopBuild {
  equipment: Array<AionGear & Pick<AionItemDetail, 'level' | 'category' | 'skills' | 'set'>>
  skills: Array<Pick<AionBuild['skills'][number], 'name' | 'icon' | 'level'>>
  /** Nós abertos de cada tabuleiro. */
  boards: Array<{ id: number; open: number[] }>
}

const MAX_BATCH = 3
const PARALLEL = 5

export function parseCollectRequest(body: unknown): TopRef[] | null {
  const list = (body as { characters?: unknown } | null)?.characters
  if (!Array.isArray(list) || !list.length || list.length > MAX_BATCH) return null
  const refs = list.map((c: Partial<TopRef> | null) =>
    isRegion(c?.region) && Number.isInteger(c.serverId) && typeof c.id === 'string' && c.id && c.id.length <= 128
      ? { region: c.region, serverId: c.serverId as number, id: c.id }
      : null,
  )
  return refs.every((r) => r !== null) ? refs : null
}

/** Build completa, ou erro: guardar uma build pela metade estragaria a estatística. */
export async function readTop(ref: TopRef): Promise<{ character: AionCharacter; build: TopBuild } | null> {
  const [character, build] = await Promise.all([getCharacter(ref), getBuild(ref)])
  if (!character || !build) return null

  const equipment: TopBuild['equipment'] = []
  const queue = [...build.equipment]
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let g = queue.shift(); g; g = queue.shift()) {
        const item = await getItem({ ...ref, itemId: g.itemId, slot: g.slot, enchantLevel: g.enchantLevel })
        equipment.push({
          ...g,
          level: item?.level ?? null,
          category: item?.category ?? '',
          skills: item?.skills ?? [],
          set: item?.set ?? null,
        })
      }
    }),
  )
  const boards = await getBoards({ ...ref, boardIds: build.daevanion.map((b) => b.id) })
  return {
    character,
    build: {
      equipment: equipment.sort((a, b) => a.slot - b.slot),
      skills: build.skills.map(({ name, icon, level }) => ({ name, icon, level })),
      boards: boards.map((b) => ({ id: b.id, open: b.nodes.filter((n) => n.open).map((n) => n.id) })),
    },
  }
}

export interface CollectDeps {
  secret: string | undefined
  read: typeof readTop
  save: (character: AionCharacter, build: TopBuild) => Promise<void>
}

/** POST /api/tops/collect (quem chama é o banco). Um que falha não impede os outros. */
export async function handleCollect(request: Request, deps: CollectDeps): Promise<Response> {
  if (!isAuthorized(request, deps.secret)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const refs = parseCollectRequest(await request.json().catch(() => null))
  if (!refs) return Response.json({ error: 'corpo inválido' }, { status: 400 })

  const result = { saved: 0, missing: 0, failed: 0 }
  for (const ref of refs) {
    try {
      const top = await deps.read(ref)
      if (!top) {
        result.missing++
        continue
      }
      await deps.save(top.character, top.build)
      result.saved++
    } catch (e) {
      console.error('[tops]', e)
      result.failed++
    }
  }
  return Response.json(result)
}
