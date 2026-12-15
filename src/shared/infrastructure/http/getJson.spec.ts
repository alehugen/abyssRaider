import { describe, expect, it } from 'vitest'
import { getJson } from './getJson'
import { HttpError } from './HttpError'

const respond = (body: unknown, status = 200) => async () =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

describe('getJson', () => {
  it('devolve o corpo da resposta', async () => {
    expect(await getJson(respond({ ok: 1 }), '/api/x', () => 'falhou')).toEqual({ ok: 1 })
  })

  it('erro da nossa API sobe com a mensagem dela; sem mensagem, o texto do contexto', async () => {
    await expect(getJson(respond({ error: 'Região inválida' }, 400), '/api/x', () => 'falhou')).rejects.toMatchObject({
      message: 'Região inválida',
      status: 400,
    })
    const e = (await getJson(respond('<html>', 502), '/api/x', (s) => `erro ${s}`).catch((x: unknown) => x)) as HttpError
    expect(e).toBeInstanceOf(HttpError)
    expect(e.message).toBe('erro 502')
  })
})
