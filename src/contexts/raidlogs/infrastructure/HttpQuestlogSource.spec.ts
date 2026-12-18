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
})
