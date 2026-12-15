/**
 * Uma função da Vercel para várias rotas: `api/aion/[action].ts` atende /api/aion/search,
 * /api/aion/build... O plano Hobby aceita até 12 funções por deploy, então cada grupo de
 * rotas é uma função só. A última parte do caminho escolhe o handler.
 */
export type Handler = (request: Request) => Promise<Response>

export function routeBy(routes: Readonly<Record<string, Handler>>): Handler {
  return async (request) => {
    const action = new URL(request.url).pathname.split('/').filter(Boolean).pop() ?? ''
    // Object.hasOwn: "constructor" ou "toString" não podem virar rota.
    const handler = Object.hasOwn(routes, action) ? routes[action] : undefined
    return handler ? handler(request) : new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } })
  }
}
