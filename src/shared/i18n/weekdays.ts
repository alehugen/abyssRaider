import { t } from './index'

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

/** Nome curto do dia (0 = domingo) no idioma da tela: "qua", "Wed", "mié". */
export const weekdayShort = (weekday: number): string => t(`common.weekdays.short.${DAY_KEYS[weekday]}`)
/** Nome do dia (0 = domingo) no idioma da tela: "quarta", "Wednesday", "miércoles". */
export const weekdayLong = (weekday: number): string => t(`common.weekdays.long.${DAY_KEYS[weekday]}`)
