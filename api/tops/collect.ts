import { callRpc } from '../_lib/internal.js'
import { handleCollect, readTop } from '../_lib/tops.js'

/** Cada personagem são ~35 consultas ao armory (~12 s): o limite de tempo está em vercel.json. */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.PUSH_SECRET
  return handleCollect(request, {
    secret,
    read: readTop,
    save: (character, build) => callRpc('tops_save', { p_secret: secret, p_character: character, p_build: build }),
  })
}
