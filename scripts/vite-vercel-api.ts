import { existsSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Arquivo da função de uma rota, como a Vercel resolve: api/<rota>.ts ou, sem ele, o
 * segmento dinâmico da pasta (api/aion/[action].ts atende /api/aion/search).
 */
function apiFile(apiDir: string, route: string): string | null {
  const exact = resolve(apiDir, `${route}.ts`)
  if (existsSync(exact)) return exact
  const dir = dirname(exact)
  if (!existsSync(dir)) return null
  const dynamic = readdirSync(dir).find((name) => /^\[[^\]]+\]\.ts$/.test(name))
  return dynamic ? resolve(dir, dynamic) : null
}

/**
 * Em `npm run dev`, executa as funções de /api (formato Web Request/Response da
 * Vercel) dentro do próprio Vite — sem precisar do `vercel dev`.
 * Ex.: GET /api/aion/search?... → api/aion/[action].ts → export GET(request).
 */
export function vercelApiDev(): Plugin {
  return {
    name: 'abyss-raider:vercel-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const route = url.pathname.replace(/^\/+|\/+$/g, '')
        if (!route || route.split('/').some((part) => part.startsWith('_') || part === '..')) return next()

        const file = apiFile(resolve(server.config.root, 'api'), route)
        if (!file) return next()

        try {
          const mod = (await server.ssrLoadModule(file)) as Record<string, unknown>
          const handler = mod[req.method ?? 'GET']
          if (typeof handler !== 'function') {
            res.statusCode = 405
            return res.end('Method Not Allowed')
          }
          const headers = new Headers()
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value)
            else if (Array.isArray(value)) for (const v of value) headers.append(key, v)
          }
          // POST/PUT (ex.: /api/push/send): repassa o corpo, como a Vercel.
          const method = req.method ?? 'GET'
          let body: Uint8Array<ArrayBuffer> | undefined
          if (method !== 'GET' && method !== 'HEAD') {
            const chunks: Buffer[] = []
            for await (const chunk of req) chunks.push(chunk as Buffer)
            body = new Uint8Array(Buffer.concat(chunks))
          }
          const request = new Request(new URL(`/api${req.url}`, `http://${req.headers.host}`), {
            method,
            headers,
            body,
          })
          const response = (await handler(request)) as Response
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          server.config.logger.error(`[api] ${route}: ${String(error)}`)
          res.statusCode = 500
          res.end('Internal Server Error')
        }
      })
    },
  }
}
