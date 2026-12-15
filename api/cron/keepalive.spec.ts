import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GET } from './keepalive.js'

const call = (auth?: string) => GET(new Request('https://app/api/cron/keepalive', { headers: auth ? { authorization: auth } : {} }))

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 'segredo')
  vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'pub')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('sem o segredo do cron: 401, sem tocar no banco', async () => {
  const fetchFn = vi.fn()
  vi.stubGlobal('fetch', fetchFn)
  expect((await call()).status).toBe(401)
  expect((await call('Bearer outro')).status).toBe(401)
  expect(fetchFn).not.toHaveBeenCalled()
})

it('lê uma tabela que a chave pública pode ler (santuários): dia normal responde 200', async () => {
  const fetchFn = vi.fn().mockResolvedValue(Response.json([{ id: 'ludra' }]))
  vi.stubGlobal('fetch', fetchFn)
  const res = await call('Bearer segredo')
  expect(res.status).toBe(200)
  expect(String(fetchFn.mock.calls[0]![0])).toBe('https://db.test/rest/v1/sanctuaries?select=id&limit=1')
})
