import { DomainError } from '@/shared/domain/DomainError'

/**
 * Log de raid da party: o link de uma ferramenta de DPS (questlog.gg, notMeter, shugo.gg...),
 * que o líder cadastra. O app abre o site dentro de um modal e avisa no Discord.
 */
export interface RaidLog {
  id: string
  /** Null quando a party foi excluída. */
  partyId: string | null
  partyName: string
  url: string
  createdBy: string
  authorName: string
  createdAt: string
  /** Logs antigos (do formulário completo): o chefe da luta. */
  bossName: string | null
}

export interface RaidLogRepository {
  /** Os logs com link, do mais novo para o mais antigo. */
  listForParty(partyId: string): Promise<RaidLog[]>
  /** Só o líder. Devolve o id do log. */
  add(partyId: string, url: string): Promise<string>
  remove(log: RaidLog): Promise<void>
  /**
   * Posta o log no Discord da party (webhook dos avisos), marcando os membros aceitos.
   * `groups`: ids dos personagens por grupo (PT1, PT2...), como a formação está na tela.
   * Devolve quantas pessoas foram marcadas.
   */
  notifyDiscord(log: RaidLog, groups: string[][] | null): Promise<number>
}

/**
 * Ferramentas que o pessoal mais usa: o link aparece com o nome delas. `embed`: o site deixa
 * ser aberto dentro de outro (sem X-Frame-Options nem frame-ancestors); o shugo.gg proíbe.
 */
const TOOLS = [
  { id: 'shugo', host: 'shugo.gg', embed: false },
  { id: 'questlog', host: 'questlog.gg', embed: true },
  { id: 'notmeter', host: 'notmeter.com', embed: true },
] as const
export type LogTool = (typeof TOOLS)[number]['id']

export const TOOL_NAMES: Record<LogTool, string> = { shugo: 'shugo.gg', questlog: 'questlog.gg', notmeter: 'notMeter' }

export function logTool(url: string): LogTool | null {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
  return TOOLS.find((t) => host === t.host || host.endsWith(`.${t.host}`))?.id ?? null
}

/** O log abre dentro do app (iframe) em vez de numa aba nova. */
export function canEmbed(url: string): boolean {
  const tool = logTool(url)
  return url.startsWith('https://') && TOOLS.some((t) => t.id === tool && t.embed)
}

const URL_MAX = 500

/** Confere e limpa o link antes de salvar (o banco repete a regra). */
export function parseLogUrl(text: string): string {
  const url = text.trim()
  if (!/^https:\/\/[^\s/?#]+\.[^\s/?#]+([/?#]\S*)?$/.test(url) || url.length > URL_MAX) {
    throw new DomainError('raidlogs.url_invalid', 'O link precisa começar com https://.')
  }
  return url
}
