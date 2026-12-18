import { HttpError } from '@/shared/infrastructure/http/HttpError'
import { getJson } from '@/shared/infrastructure/http/getJson'
import type { QuestlogSource, RaidReport } from '../domain/RaidReport'

type Fetch = typeof fetch

/** Relatórios do questlog.gg pela nossa função /api/aion/questlog (o questlog não libera CORS). */
export class HttpQuestlogSource implements QuestlogSource {
  private readonly baseUrl: string
  private readonly fetchFn: Fetch

  constructor(baseUrl = '/api/aion', fetchFn: Fetch = (...args) => fetch(...args)) {
    this.baseUrl = baseUrl
    this.fetchFn = fetchFn
  }

  async fetchReport(url: string): Promise<RaidReport> {
    const { report } = await getJson<{ report: RaidReport }>(
      this.fetchFn,
      `${this.baseUrl}/questlog?url=${encodeURIComponent(url.trim())}`,
      (status) => `Não foi possível ler o relatório do questlog.gg (erro ${status}). Tente de novo.`,
    )
    return report
  }

  async readPasted(url: string, data: string): Promise<RaidReport> {
    const res = await this.fetchFn(`${this.baseUrl}/questlog`, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ url: url.trim(), data }),
    })
    const body = (await res.json().catch(() => null)) as { report?: RaidReport; error?: string } | null
    if (!res.ok || !body?.report) {
      throw new HttpError(body?.error ?? `Não foi possível ler os dados colados (erro ${res.status}). Tente de novo.`, res.status)
    }
    return body.report
  }
}
