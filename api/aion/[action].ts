import { AION_ROUTES } from '../_lib/aionRoutes.js'
import { routeBy } from '../_lib/route.js'

/** /api/aion/{search,servers,character,build,item,boards,questlog}: uma função para todas (limite do plano Hobby). */
export const GET = routeBy(AION_ROUTES)
