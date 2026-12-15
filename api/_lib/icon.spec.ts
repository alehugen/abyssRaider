import { describe, expect, it, vi } from 'vitest'
import { handleIcon, iconSource } from './icon.js'

const ICON = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/Icon_WP_ST_0067_T05.png'
const request = (src: string | null) => new Request(`https://app.test/api/aion/icon${src == null ? '' : `?src=${encodeURIComponent(src)}`}`)

describe('iconSource', () => {
  it('aceita só imagens do servidor de dados do jogo', () => {
    expect(iconSource(ICON)?.href).toBe(ICON)
    expect(iconSource(null)).toBeNull()
    expect(iconSource('http://assets.playnccdn.com/static-aion2-gamedata/resources/a.png')).toBeNull()
    expect(iconSource('https://evil.com/static-aion2-gamedata/a.png')).toBeNull()
    expect(iconSource('https://assets.playnccdn.com.evil.com/static-aion2-gamedata/a.png')).toBeNull()
    expect(iconSource('https://assets.playnccdn.com/outra-pasta/a.png')).toBeNull()
    expect(iconSource('https://user:pw@assets.playnccdn.com/static-aion2-gamedata/a.png')).toBeNull()
    expect(iconSource('não é url')).toBeNull()
  })
})

describe('handleIcon', () => {
  it('repassa a imagem do jogo, do mesmo endereço do app (o PDF consegue desenhar)', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('png', { headers: { 'content-type': 'image/png' } }))
    const res = await handleIcon(request(ICON), fetcher)
    expect(fetcher).toHaveBeenCalledWith(new URL(ICON), expect.anything())
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(res.headers.get('cache-control')).toContain('max-age')
    expect(await res.text()).toBe('png')
  })

  it('endereço fora do jogo: 400, sem buscar nada', async () => {
    const fetcher = vi.fn()
    expect((await handleIcon(request('https://evil.com/x.png'), fetcher)).status).toBe(400)
    expect((await handleIcon(request(null), fetcher)).status).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('resposta que não é imagem (ou erro do jogo) não é repassada', async () => {
    const html = vi.fn().mockResolvedValue(new Response('<html>', { headers: { 'content-type': 'text/html' } }))
    expect((await handleIcon(request(ICON), html)).status).toBe(502)
    const missing = vi.fn().mockResolvedValue(new Response('', { status: 404 }))
    expect((await handleIcon(request(ICON), missing)).status).toBe(502)
    const down = vi.fn().mockRejectedValue(new Error('offline'))
    expect((await handleIcon(request(ICON), down)).status).toBe(502)
  })
})
