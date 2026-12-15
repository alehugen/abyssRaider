import { PATCH_NOTES_ROUTES } from '../_lib/patchNotesRoutes.js'
import { routeBy } from '../_lib/route.js'

/** /api/patch-notes/{list,article,discord}: uma função para todas (limite do plano Hobby). */
export const GET = routeBy(PATCH_NOTES_ROUTES)
