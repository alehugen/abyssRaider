import { characterEndpoint, getCharacter } from '../_lib/aion.js'

/** GET /api/aion/character?region=eu&serverId=1313&id=<characterId>: nome, classe, CP e item level. */
export function GET(request: Request): Promise<Response> {
  return characterEndpoint(request, 600, async (ref) => {
    const character = await getCharacter(ref)
    return character && { character }
  })
}
