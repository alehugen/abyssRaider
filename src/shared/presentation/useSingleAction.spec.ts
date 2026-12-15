import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useSingleAction } from './useSingleAction'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

describe('useSingleAction', () => {
  it('uma ação por vez: a segunda é recusada enquanto a primeira roda; depois, "after"', async () => {
    const error = ref<string | null>('erro antigo')
    const after = vi.fn()
    const { busy, run } = useSingleAction<string>({ error, after, recover: vi.fn() })
    const slow = deferred()

    const first = run('salvar', () => slow.promise)
    expect(busy.value).toBe('salvar')
    expect(error.value).toBeNull()
    expect(await run('excluir', async () => {})).toBe(false)

    slow.resolve()
    expect(await first).toBe(true)
    expect(after).toHaveBeenCalledTimes(1)
    expect(busy.value).toBeNull()
  })

  it('falhou: recupera o estado real e só então mostra o erro (a recarga não apaga a mensagem)', async () => {
    const error = ref<string | null>(null)
    const recover = vi.fn(async () => {
      error.value = null // a recarga limpa o erro, como a de verdade faz
    })
    const { run } = useSingleAction<string>({ error, recover })
    expect(await run('x', async () => Promise.reject({ code: 'P0001', message: 'A party já está completa.' }))).toBe(false)
    expect(recover).toHaveBeenCalledTimes(1)
    expect(error.value).toBe('A party já está completa.')
  })

  it('"after" pode ser trocado numa ação (ex.: excluir não recarrega)', async () => {
    const after = vi.fn()
    const other = vi.fn()
    const { run } = useSingleAction<string>({ error: ref(null), after, recover: vi.fn() })
    await run('excluir', async () => {}, other)
    expect([after.mock.calls.length, other.mock.calls.length]).toEqual([0, 1])
  })
})
