import { afterEach, describe, expect, it, vi } from 'vitest'
import { AION_POST_ROUTES } from './aionRoutes.js'

const LINK = 'https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247'
const post = (body: unknown) =>
  AION_POST_ROUTES.questlog(
    new Request('https://app/api/aion/questlog', { method: 'POST', body: JSON.stringify(body) }),
  )

describe('POST /api/aion/questlog', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lê o relatório colado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })))
    const raw = {
      id: '01a2865c-a86c-7aed-993a-f63f06fa9247',
      status: 'processed',
      fights: [{ id: 'f0', npc: 2301008, dungeon: 600082, startedAt: '2026-12-17T22:56:23Z', killed: true, players: [] }],
    }
    const res = await post({ url: LINK, data: JSON.stringify({ result: { data: raw } }) })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const { report } = (await res.json()) as { report: { fights: { boss: string }[] } }
    expect(report.fights[0].boss).toBe('Central Abyss Fusion Reactor')
  })

  it('link inválido ou sem dados: 400', async () => {
    expect((await post({ url: 'https://shugo.gg/x', data: '{}' })).status).toBe(400)
    expect((await post({ url: LINK, data: '  ' })).status).toBe(400)
    expect((await post(null)).status).toBe(400)
  })
})
