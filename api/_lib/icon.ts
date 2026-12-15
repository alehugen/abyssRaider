/**
 * Imagens do jogo (ícones de skill e de carta) servidas pelo endereço do próprio app.
 * O servidor do jogo não manda CORS, e sem isso o navegador não deixa desenhar a imagem
 * num PDF. Só repassa imagens da pasta de dados do jogo: não é um proxy aberto.
 */
const HOST = 'assets.playnccdn.com'
const FOLDER = '/static-aion2-gamedata/'
const WEEK = 7 * 86_400

export function iconSource(src: string | null): URL | null {
  if (!src) return null
  let url: URL
  try {
    url = new URL(src)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.host !== HOST || url.username || url.password || !url.pathname.startsWith(FOLDER)) return null
  return url
}

const failed = () => new Response(null, { status: 502, headers: { 'cache-control': 'no-store' } })

export async function handleIcon(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  const source = iconSource(new URL(request.url).searchParams.get('src'))
  if (!source) return new Response(null, { status: 400, headers: { 'cache-control': 'no-store' } })
  try {
    const upstream = await fetcher(source, { signal: AbortSignal.timeout(10_000) })
    const type = upstream.headers.get('content-type') ?? ''
    if (!upstream.ok || !type.startsWith('image/')) return failed()
    return new Response(upstream.body, {
      headers: { 'content-type': type, 'cache-control': `public, max-age=${WEEK}, s-maxage=${WEEK}, immutable` },
    })
  } catch {
    return failed()
  }
}
