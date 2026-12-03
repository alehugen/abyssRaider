import { timingSafeEqual } from 'node:crypto'

/**
 * Conversa entre o banco e a Vercel: o banco chama as funções com um segredo
 * (PUSH_SECRET = push_config.secret) e elas devolvem por RPCs que exigem o mesmo
 * segredo. Assim nada precisa da service_role.
 */

const RPC_TIMEOUT_MS = 10_000

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function isAuthorized(request: Request, secret: string | undefined): boolean {
  const given = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
  return !!secret && !!given && safeEqual(given, secret)
}

/** Chama uma função do banco com a chave pública. */
export async function callRpc(name: string, args: Record<string, unknown>): Promise<void> {
  const env = process.env
  const url = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error(`${name}: Supabase não configurado`)
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`${name} falhou: ${res.status} ${await res.text().catch(() => '')}`)
}
