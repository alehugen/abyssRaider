/** Chamadas aos sites da NCSOFT (armory, ranking, patch notes): mesmo user-agent e tempo limite. */
export const USER_AGENT = 'Mozilla/5.0 (compatible; AbyssRaider)'
const TIMEOUT_MS = 8000

/** Erro com mensagem para a tela (em português) e o status HTTP que a função devolve. */
export class AionApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** O que dizer em cada falha; demora e limite caem na geral quando quem chama não distingue. */
export interface FetchMessages {
  unreachable: string
  timeout?: string
  rateLimited?: string
  notFound: string
  failing: (status: number) => string
  unexpected: string
}

export async function getJson(url: string, m: FetchMessages): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    throw timeout && m.timeout ? new AionApiError(m.timeout, 504) : new AionApiError(m.unreachable, 502)
  }
  if (res.status === 429 && m.rateLimited) throw new AionApiError(m.rateLimited, 429)
  if (res.status === 404) throw new AionApiError(m.notFound, 404)
  if (!res.ok) throw new AionApiError(m.failing(res.status), 502)
  try {
    return await res.json()
  } catch {
    // Às vezes a NCSOFT devolve uma página HTML (manutenção) com status 200.
    throw new AionApiError(m.unexpected, 502)
  }
}
