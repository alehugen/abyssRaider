import {
  AionApiError,
  badRequest,
  characterEndpoint,
  errorResponse,
  getBoards,
  getBuild,
  getCharacter,
  getItem,
  isPositiveInt,
  isRegion,
  json,
  listServers,
  searchCharacters,
} from './aion.js'
import { getQuestlogReport, questlogReportId, readPastedReport } from './questlog.js'
import type { Handler } from './route.js'

/** O jogo tem 6 tabuleiros por classe; a folga evita virar uma rajada na API da NCSOFT. */
const MAX_BOARDS = 8

/** Rotas de /api/aion/*, servidas por uma função só (api/aion/[action].ts). */
export const AION_ROUTES: Record<string, Handler> = {
  /** GET /api/aion/questlog?url=<link do relatório>: lutas e DPS de um relatório público do questlog.gg. */
  async questlog(request) {
    const id = questlogReportId(new URL(request.url).searchParams.get('url') ?? '')
    if (!id) return badRequest('Link do questlog.gg inválido. Use o link do relatório (…/combat-logs/reports/…).')
    try {
      // Relatório processado não muda: a CDN guarda por 1 hora.
      return json({ report: await getQuestlogReport(id) }, 3600)
    } catch (error) {
      return errorResponse(error)
    }
  },

  /** GET /api/aion/search?region=eu&name=Lele[&serverId=1313] */
  async search(request) {
    const params = new URL(request.url).searchParams
    const region = params.get('region')
    const name = params.get('name')?.trim() ?? ''
    const serverId = Number(params.get('serverId')) || undefined

    if (!isRegion(region)) return badRequest('Região inválida')
    if (name.length < 2 || name.length > 32) return badRequest('Informe um nome entre 2 e 32 caracteres')

    try {
      return json({ results: await searchCharacters({ region, name, serverId }) }, 300)
    } catch (error) {
      return errorResponse(error)
    }
  },

  /** GET /api/aion/servers?region=eu */
  async servers(request) {
    const region = new URL(request.url).searchParams.get('region')
    if (!isRegion(region)) return badRequest('Região inválida')

    try {
      return json({ servers: await listServers(region) }, 86400)
    } catch (error) {
      return errorResponse(error)
    }
  },

  /** GET /api/aion/character?region=eu&serverId=1313&id=<characterId>: nome, classe, CP e item level. */
  character(request) {
    return characterEndpoint(request, 600, async (ref) => {
      const character = await getCharacter(ref)
      return character && { character }
    })
  },

  /** GET /api/aion/build?region=eu&serverId=1313&id=<characterId>: equipamento, atributos e skills. */
  build(request) {
    return characterEndpoint(request, 300, async (ref) => {
      const build = await getBuild(ref)
      return build && { build }
    })
  },

  /** GET /api/aion/item?region=eu&serverId=1313&id=<characterId>&itemId=1&slot=1&enchant=15: uma peça equipada. */
  item(request) {
    return characterEndpoint(request, 300, async (ref, params) => {
      const itemId = Number(params.get('itemId'))
      const slot = Number(params.get('slot'))
      const enchantLevel = Number(params.get('enchant') ?? 0)
      if (!isPositiveInt(itemId)) throw new AionApiError('Item inválido', 400)
      if (!isPositiveInt(slot) || slot > 99) throw new AionApiError('Slot inválido', 400)
      if (!Number.isInteger(enchantLevel) || enchantLevel < 0 || enchantLevel > 30) throw new AionApiError('Encantamento inválido', 400)
      const item = await getItem({ ...ref, itemId, slot, enchantLevel })
      return item && { item }
    })
  },

  /** GET /api/aion/boards?region=la&serverId=1401&id=<characterId>&boards=41,42: tabuleiros de Daevanion nó a nó. */
  boards(request) {
    return characterEndpoint(request, 300, async (ref, params) => {
      const boardIds = [...new Set((params.get('boards') ?? '').split(',').map(Number))]
      if (boardIds.length > MAX_BOARDS || !boardIds.every(isPositiveInt)) throw new AionApiError('Tabuleiro inválido', 400)
      return { boards: await getBoards({ ...ref, boardIds }) }
    })
  },
}

/** Dados colados passam de 16 KB num relatório de raid; a folga cobre logs longos. */
const MAX_PASTE = 512 * 1024

/** Rotas POST de /api/aion/* (mesma função). */
export const AION_POST_ROUTES: Record<string, Handler> = {
  /**
   * POST /api/aion/questlog { url, data }: o relatório que a pessoa copiou da API do questlog no
   * navegador, quando o questlog barra o nosso servidor. Lido e resumido como na busca.
   */
  async questlog(request) {
    const body = (await request.json().catch(() => null)) as { url?: unknown; data?: unknown } | null
    const id = typeof body?.url === 'string' ? questlogReportId(body.url) : null
    if (!id) return badRequest('Link do questlog.gg inválido. Use o link do relatório (…/combat-logs/reports/…).')
    if (typeof body?.data !== 'string' || !body.data.trim() || body.data.length > MAX_PASTE) {
      return badRequest('Isso não parece os dados do relatório. Copie a página inteira que abriu e cole aqui.')
    }
    try {
      return Response.json({ report: await readPastedReport(body.data, id) }, { headers: { 'cache-control': 'no-store' } })
    } catch (error) {
      return errorResponse(error)
    }
  },
}
