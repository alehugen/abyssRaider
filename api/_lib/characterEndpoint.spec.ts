import { afterEach, expect, it, vi } from 'vitest'
import { GET as getBoards } from '../aion/boards.js'
import { GET as getBuild } from '../aion/build.js'
import { GET as getCharacter } from '../aion/character.js'
import { GET as getItem } from '../aion/item.js'

const call = (fn: (r: Request) => Promise<Response>, query: string) => fn(new Request(`https://app/api/aion/x?${query}`))
const WHO = 'region=la&serverId=1401&id=abc%3D'
afterEach(() => vi.unstubAllGlobals())

it('recusa personagem, peça e tabuleiro inválidos sem consultar o jogo', async () => {
  const fetchFn = vi.fn()
  vi.stubGlobal('fetch', fetchFn)
  const cases: Array<[typeof getBuild, string]> = [
    [getBuild, 'region=kr&serverId=1&id=a'],
    [getBuild, 'region=la&serverId=0&id=a'],
    [getCharacter, 'region=la&serverId=1.5&id=a'],
    [getCharacter, 'region=la&serverId=1&id='],
    [getCharacter, `region=la&serverId=1&id=${'a'.repeat(129)}`],
    [getItem, `${WHO}&slot=1`],
    [getItem, `${WHO}&itemId=1&slot=100`],
    [getItem, `${WHO}&itemId=1&slot=1&enchant=31`],
    [getBoards, WHO],
    [getBoards, `${WHO}&boards=41,x`],
    [getBoards, `${WHO}&boards=1,2,3,4,5,6,7,8,9`],
  ]
  for (const [fn, query] of cases) {
    const res = await call(fn, query)
    expect([query, res.status, res.headers.get('cache-control')]).toEqual([query, 400, 'no-store'])
  }
  expect(fetchFn).not.toHaveBeenCalled()
})

it('responde com cache na CDN; personagem que não existe vira 404 e falha do jogo, o erro dela', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ nodeList: [] }))
  const ok = await call(getBoards, `${WHO}&boards=41&lang=en`)
  expect(await ok.json()).toEqual({ boards: [{ id: 41, nodes: [] }] })
  expect(ok.headers.get('cache-control')).toContain('s-maxage=300')

  vi.stubGlobal('fetch', async () => Response.json({}))
  expect((await call(getBuild, WHO)).status).toBe(404)

  vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
  expect((await call(getCharacter, WHO)).status).toBe(429)
})
