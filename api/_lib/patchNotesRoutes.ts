import { badRequest, errorResponse, json } from './aion.js'
import { discordEmbed, getPatchNote, listPatchNotes, parsePatchLang } from './patchNotes.js'
import type { Handler } from './route.js'

/** Rotas de /api/patch-notes/*, servidas por uma função só (api/patch-notes/[action].ts). */
export const PATCH_NOTES_ROUTES: Record<string, Handler> = {
  /** GET /api/patch-notes/list?limit=10&lang=pt-BR|en|es: últimos patch notes (sem o conteúdo). */
  async list(request) {
    const params = new URL(request.url).searchParams
    const limit = Number(params.get('limit') ?? 10) || 10
    try {
      return json({ notes: await listPatchNotes(limit, parsePatchLang(params.get('lang'))) }, 300)
    } catch (error) {
      return errorResponse(error)
    }
  },

  /** GET /api/patch-notes/article?id=...&lang=pt-BR|en|es: patch note completo, em seções e tópicos. */
  async article(request) {
    const params = new URL(request.url).searchParams
    const id = params.get('id')
    if (!id) return badRequest('Informe o patch note.')
    try {
      return json({ note: await getPatchNote(id, parsePatchLang(params.get('lang'))) }, 3600)
    } catch (error) {
      return errorResponse(error)
    }
  },

  /**
   * GET /api/patch-notes/discord: os 3 patch notes mais recentes já no formato de
   * embed do Discord. Quem chama é o cron do banco (patch_notes_tick), que guarda
   * o que já foi postado e manda só os novos para o webhook do canal.
   */
  async discord(request) {
    // Banner do próprio app (public/), no lugar da imagem "Anúncios" do site.
    const banner = new URL('/patch-notes-banner.jpg', request.url).href
    try {
      const latest = await listPatchNotes(3)
      // Um patch que falha (502 do site, HTML estranho) não derruba os outros: o banco posta o que veio.
      const settled = await Promise.allSettled(latest.map((s) => getPatchNote(s.id)))
      const notes = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
      for (const r of settled) if (r.status === 'rejected') console.error('[patch-notes/discord]', r.reason)
      return json(
        { posts: notes.map((n) => ({ id: n.id, postedAt: n.postedAt, title: n.title, embed: discordEmbed(n, banner) })) },
        300,
      )
    } catch (error) {
      return errorResponse(error)
    }
  },
}
