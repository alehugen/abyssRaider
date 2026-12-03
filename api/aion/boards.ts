import { AionApiError, characterEndpoint, getBoards, isPositiveInt } from '../_lib/aion.js'

/** O jogo tem 6 tabuleiros por classe; a folga evita virar uma rajada na API da NCSOFT. */
const MAX_BOARDS = 8

/** GET /api/aion/boards?region=la&serverId=1401&id=<characterId>&boards=41,42: tabuleiros de Daevanion nó a nó. */
export function GET(request: Request): Promise<Response> {
  return characterEndpoint(request, 300, async (ref, params) => {
    const boardIds = [...new Set((params.get('boards') ?? '').split(',').map(Number))]
    if (boardIds.length > MAX_BOARDS || !boardIds.every(isPositiveInt)) throw new AionApiError('Tabuleiro inválido', 400)
    return { boards: await getBoards({ ...ref, boardIds }) }
  })
}
