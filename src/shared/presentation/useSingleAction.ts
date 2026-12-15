import { ref, type Ref } from 'vue'
import { errorMessage } from '@/shared/lib/errorMessage'

/**
 * Uma ação por vez numa tela (aceitar, cancelar raid, responder presença...), com a tela sempre
 * no estado real: deu certo, roda `after` (ex.: recarregar); falhou, roda `recover` (recarrega o
 * que pode ter mudado, ex.: você saiu da party) e só então mostra o erro em `error`.
 * `busy` diz qual ação está rodando, para o spinner no botão certo.
 */
export function useSingleAction<K extends string>(options: {
  error: Ref<string | null>
  after?: () => unknown
  recover: () => unknown
}) {
  const busy = ref<K | null>(null) as Ref<K | null>

  async function run(key: K, action: () => Promise<unknown>, after = options.after): Promise<boolean> {
    if (busy.value) return false
    busy.value = key
    options.error.value = null
    try {
      await action()
      await after?.()
      return true
    } catch (e) {
      const message = errorMessage(e)
      await options.recover()
      options.error.value = message
      return false
    } finally {
      busy.value = null
    }
  }

  return { busy, run }
}
