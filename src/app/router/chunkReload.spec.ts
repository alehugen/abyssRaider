import { describe, expect, it, vi } from 'vitest'
import { isChunkLoadError, reloadOnce } from './chunkReload'

function memory() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

describe('chunkReload', () => {
  it('reconhece falha ao carregar página de outro deploy', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/AgendaView-abc.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/x.css'))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
  })

  it('recarrega no destino uma vez e não entra em loop', () => {
    const storage = memory()
    const navigate = vi.fn()
    expect(reloadOnce('/agenda', { storage, now: 1_000_000, navigate })).toBe(true)
    expect(navigate).toHaveBeenCalledWith('/agenda')
    // falhou de novo logo depois: não recarrega
    expect(reloadOnce('/agenda', { storage, now: 1_005_000, navigate })).toBe(false)
    // bem depois (outro deploy): pode recarregar
    expect(reloadOnce('/agenda', { storage, now: 1_020_000, navigate })).toBe(true)
    expect(navigate).toHaveBeenCalledTimes(2)
  })
})

describe('reloadOnChunkError', () => {
  it('arquivo da página de outro deploy: recarrega no destino da navegação, não na página atual', async () => {
    const { createMemoryHistory, createRouter } = await import('vue-router')
    const { reloadOnChunkError } = await import('./chunkReload')
    const target = new EventTarget()
    const reload = vi.fn(() => true)
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        {
          path: '/agenda',
          // Como o Vite faz: o preload falha e avisa por vite:preloadError.
          component: async () => {
            target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
            return { template: '<div />' }
          },
        },
      ],
    })
    reloadOnChunkError(router, target, reload)
    await router.push('/')
    await router.push('/agenda')
    expect(reload).toHaveBeenCalledWith('/agenda')
  })
})
