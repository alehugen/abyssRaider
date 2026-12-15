import { HttpError } from './HttpError'

/**
 * GET em JSON nas nossas funções de /api. Erro com `{ error }` (mensagem da função) sobe
 * com ela; sem mensagem, com o texto `fallback(status)` de quem chamou.
 */
export async function getJson<T>(fetchFn: typeof fetch, url: string, fallback: (status: number) => string): Promise<T> {
  const res = await fetchFn(url, { headers: { accept: 'application/json' } })
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  if (!res.ok) throw new HttpError(body?.error ?? fallback(res.status), res.status)
  return body as T
}
