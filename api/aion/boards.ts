import { badRequest, errorResponse, getBoards, isRegion, json, parseLang } from '../_lib/aion.js'

/** O jogo tem 6 tabuleiros por classe; a folga evita virar uma rajada na API da NCSOFT. */
const MAX_BOARDS = 8

/** GET /api/aion/boards?region=la&serverId=1401&id=<characterId>&boards=41,42: tabuleiros de Daevanion nó a nó. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const region = params.get('region')
  const serverId = Number(params.get('serverId'))
  const id = params.get('id') ?? ''
  const boardIds = [...new Set((params.get('boards') ?? '').split(',').map(Number))]

  if (!isRegion(region)) return badRequest('Região inválida')
  if (!Number.isInteger(serverId) || serverId <= 0) return badRequest('Servidor inválido')
  if (!id || id.length > 128) return badRequest('Personagem inválido')
  if (boardIds.length > MAX_BOARDS || boardIds.some((b) => !Number.isInteger(b) || b <= 0)) {
    return badRequest('Tabuleiro inválido')
  }

  try {
    return json({ boards: await getBoards({ region, serverId, id, boardIds, lang: parseLang(params.get('lang')) }) }, 300)
  } catch (error) {
    return errorResponse(error)
  }
}
