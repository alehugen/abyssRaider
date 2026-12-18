import { dateFormat, numberFormat } from '@/shared/i18n/format'
import { APP_TIME_ZONE } from '@/shared/lib/brasilia'
import type { Difficulty } from '../domain/RaidLog'

/** "qui., 18 de dez., 21:30" no horário de Brasília, sempre 24h. */
export const formatFoughtAt = (iso: string) =>
  dateFormat({
    timeZone: APP_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))

export const formatDps = (n: number) => numberFormat().format(n)

/** "364,8 mil" / "364.8K": números grandes do relatório. */
export const formatCompact = (n: number) => numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(n)

/** Cor da dificuldade (tokens do tema). */
export const DIFFICULTY_CLASS: Record<Difficulty, string> = {
  easy: 'bg-success/15 text-success-ink',
  normal: 'bg-primary/15 text-primary-ink',
  hard: 'bg-destructive/15 text-destructive-ink',
}
