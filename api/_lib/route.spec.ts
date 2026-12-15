import { describe, expect, it, vi } from 'vitest'
import { routeBy } from './route.js'

const req = (path: string) => new Request(`https://app${path}`)

describe('routeBy', () => {
  it('a última parte do caminho escolhe a rota (uma função atende várias)', async () => {
    const search = vi.fn(async () => new Response('busca'))
    const servers = vi.fn(async () => new Response('servidores'))
    const handle = routeBy({ search, servers })

    expect(await (await handle(req('/api/aion/search?region=eu&name=Lele'))).text()).toBe('busca')
    expect(await (await handle(req('/api/aion/servers/'))).text()).toBe('servidores')
    expect(search).toHaveBeenCalledTimes(1)
  })

  it('rota que não existe dá 404 (inclusive nomes que todo objeto tem)', async () => {
    const handle = routeBy({ search: async () => new Response('busca') })
    for (const path of ['/api/aion/outra', '/api/aion/constructor', '/api/aion/__proto__', '/api/aion/toString', '/api/aion']) {
      const res = await handle(req(path))
      expect([path, res.status, res.headers.get('cache-control')]).toEqual([path, 404, 'no-store'])
    }
  })
})
