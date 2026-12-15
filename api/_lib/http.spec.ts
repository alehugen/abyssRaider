import { afterEach, describe, expect, it, vi } from 'vitest'
import { getJson, type FetchMessages } from './http.js'

const messages: FetchMessages = {
  unreachable: 'fora do ar',
  timeout: 'demorou',
  rateLimited: 'limitando',
  notFound: 'não achei',
  failing: (status) => `erro ${status}`,
  unexpected: 'resposta estranha',
}

afterEach(() => vi.unstubAllGlobals())

const fails = async (fetchFn: () => Promise<Response>, m = messages) => {
  vi.stubGlobal('fetch', vi.fn(fetchFn))
  return getJson('https://jogo/x', m).catch((e: { message: string; status: number }) => [e.message, e.status])
}

describe('getJson', () => {
  it('devolve o JSON, com o user-agent do app', async () => {
    const fetchFn = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ ok: 1 }))
    vi.stubGlobal('fetch', fetchFn)
    expect(await getJson('https://jogo/x', messages)).toEqual({ ok: 1 })
    expect(fetchFn.mock.calls[0]![1]).toMatchObject({ headers: { 'user-agent': expect.stringContaining('AbyssRaider') } })
  })

  it('cada falha vira a mensagem de quem chamou, com o status certo', async () => {
    expect(await fails(async () => Promise.reject(new TypeError('network')))).toEqual(['fora do ar', 502])
    expect(await fails(async () => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' })))).toEqual(['demorou', 504])
    expect(await fails(async () => new Response('', { status: 429 }))).toEqual(['limitando', 429])
    expect(await fails(async () => new Response('', { status: 404 }))).toEqual(['não achei', 404])
    expect(await fails(async () => new Response('', { status: 500 }))).toEqual(['erro 500', 502])
    expect(await fails(async () => new Response('<html>manutenção'))).toEqual(['resposta estranha', 502])
  })

  it('sem mensagem própria para demora e limite, vale a geral', async () => {
    const plain = { ...messages, timeout: undefined, rateLimited: undefined }
    expect(await fails(async () => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' })), plain)).toEqual(['fora do ar', 502])
    expect(await fails(async () => new Response('', { status: 429 }), plain)).toEqual(['erro 429', 502])
  })
})
