import { callRpc } from '../_lib/internal.js'
import { handleCollect, readTop } from '../_lib/tops.js'
import { readRanking } from '../_lib/topsRanking.js'

/** Cada personagem são ~50 consultas ao armory (~15 s): o limite de tempo está em vercel.json. */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.PUSH_SECRET
  return handleCollect(request, {
    secret,
    readTop,
    readRanking,
    saveTop: ({ character, build, names }) =>
      callRpc('tops_save', { p_secret: secret, p_character: character, p_build: build, p_names: names }),
    saveRanking: (region, className, players) =>
      callRpc('tops_list', { p_secret: secret, p_region: region, p_class: className, p_players: players }),
  })
}
