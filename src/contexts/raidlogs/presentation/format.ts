import { dateFormat } from '@/shared/i18n/format'
import { APP_TIME_ZONE } from '@/shared/lib/brasilia'
import { logTool, TOOL_NAMES } from '../domain/RaidLog'

/** "qui., 18 de dez., 21:30" no horário de Brasília, sempre 24h. */
export const formatLogDate = (iso: string) =>
  dateFormat({
    timeZone: APP_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))

/** Nome do site do log: o das ferramentas conhecidas ou o endereço ("logs.exemplo.com"). */
export function logSite(url: string): string {
  const tool = logTool(url)
  if (tool) return TOOL_NAMES[tool]
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
