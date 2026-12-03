import { characterEndpoint, getBuild } from '../_lib/aion.js'

/** GET /api/aion/build?region=eu&serverId=1313&id=<characterId>: equipamento, atributos e skills. */
export function GET(request: Request): Promise<Response> {
  return characterEndpoint(request, 300, async (ref) => {
    const build = await getBuild(ref)
    return build && { build }
  })
}
