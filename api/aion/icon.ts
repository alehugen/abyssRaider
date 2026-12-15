import { handleIcon } from '../_lib/icon.js'

/** GET /api/aion/icon?src=<imagem do jogo> */
export function GET(request: Request): Promise<Response> {
  return handleIcon(request)
}
