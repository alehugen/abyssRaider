import { describe, expect, it, vi } from 'vitest'
import { HttpQuestlogSource } from './HttpQuestlogSource'

const URL_ = 'https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247'

describe('HttpQuestlogSource', () => {
  it('pede o relatório à nossa função com o link', async () => {
    const fetchFn = vi.fn(async () => Response.json({ report: { id: 'r1', fights: [] } }))
    const report = await new HttpQuestlogSource('/api/aion', fetchFn as typeof fetch).fetchReport(` ${URL_} `)
    expect(report.id).toBe('r1')
    expect(fetchFn).toHaveBeenCalledWith(`/api/aion/questlog?url=${encodeURIComponent(URL_)}`, expect.anything())
  })

  it('erro da função sobe com a mensagem dela', async () => {
    const fetchFn = vi.fn(async () => Response.json({ error: 'Relatório não encontrado no questlog.gg.' }, { status: 404 }))
    await expect(new HttpQuestlogSource('/api/aion', fetchFn as typeof fetch).fetchReport(URL_)).rejects.toMatchObject({
      name: 'HttpError',
      message: 'Relatório não encontrado no questlog.gg.',
    })
  })

  it('manda os dados colados para a nossa função ler', async () => {
    const fetchFn = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ report: { id: 'r1', fights: [] } }))
    const report = await new HttpQuestlogSource('/api/aion', fetchFn as typeof fetch).readPasted(` ${URL_} `, '{"result":{}}')
    expect(report.id).toBe('r1')
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('/api/aion/questlog')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ url: URL_, data: '{"result":{}}' })
  })

  it('erro ao ler os dados colados sobe com a mensagem da função', async () => {
    const fetchFn = vi.fn(async () => Response.json({ error: 'Os dados colados são de outro relatório. Confira o link.' }, { status: 422 }))
    await expect(new HttpQuestlogSource('/api/aion', fetchFn as typeof fetch).readPasted(URL_, '{}')).rejects.toMatchObject({
      name: 'HttpError',
      status: 422,
      message: 'Os dados colados são de outro relatório. Confira o link.',
    })
  })
})
