/**
 * Intl no idioma atual. Os formatadores ficam em cache por idioma + opções; como
 * `intlLocale()` é reativo, quem chama dentro de template/computed atualiza ao
 * trocar o idioma.
 */
import { intlLocale } from './index'

const cache = new Map<string, unknown>()

function cached<T>(kind: string, options: object, make: (locale: string) => T): T {
  const locale = intlLocale()
  const key = `${kind}|${locale}|${JSON.stringify(options)}`
  let f = cache.get(key) as T | undefined
  if (!f) {
    f = make(locale)
    cache.set(key, f)
  }
  return f
}

export const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  cached('date', options, (l) => new Intl.DateTimeFormat(l, options))

export const numberFormat = (options: Intl.NumberFormatOptions = {}) =>
  cached('number', options, (l) => new Intl.NumberFormat(l, options))

export const relativeFormat = (options: Intl.RelativeTimeFormatOptions = { numeric: 'auto' }) =>
  cached('relative', options, (l) => new Intl.RelativeTimeFormat(l, options))

export const listFormat = (options: Intl.ListFormatOptions = { style: 'long', type: 'conjunction' }) =>
  cached('list', options, (l) => new Intl.ListFormat(l, options))

/** "há 5 minutos", "há 3 horas", "ontem", "há 4 dias"; null se foi há menos de um minuto ("agora" é de cada tela). */
export function relativeAgo(date: Date, now = new Date()): string | null {
  const relative = relativeFormat()
  const ms = now.getTime() - date.getTime()
  if (ms < 60_000) return null
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return relative.format(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours < 24) return relative.format(-hours, 'hour')
  return relative.format(-Math.round(hours / 24), 'day')
}
