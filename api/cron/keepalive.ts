import { isAuthorized, supabaseEnv } from '../_lib/internal.js'

/**
 * Cron diário (vercel.json) que faz uma requisição ao Supabase para o projeto
 * free não ser pausado por inatividade. A Vercel envia `Authorization: Bearer $CRON_SECRET`.
 * Lê `sanctuaries`, que a chave pública pode ler: 502 aqui é o banco fora do ar.
 */
export async function GET(request: Request): Promise<Response> {
  if (!isAuthorized(request, process.env.CRON_SECRET)) return new Response('Unauthorized', { status: 401 })

  const env = supabaseEnv()
  if (!env) return Response.json({ ok: false, error: 'Supabase não configurado' }, { status: 500 })

  const res = await fetch(`${env.url}/rest/v1/sanctuaries?select=id&limit=1`, { headers: { apikey: env.key } })
  return Response.json({ ok: res.ok, status: res.status }, { status: res.ok ? 200 : 502 })
}
