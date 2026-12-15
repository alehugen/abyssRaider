import { afterEach, expect, it } from 'vitest'
import { setLocale } from '@/shared/i18n'
import { formatTime } from './format'

afterEach(() => setLocale('pt-BR'))

it('hora sempre em 24h, em qualquer idioma (Brasília)', () => {
  const raid = new Date('2026-11-12T00:00:00Z') // 21:00 em Brasília
  expect(formatTime(raid)).toBe('21:00')
  setLocale('en')
  expect(formatTime(raid)).toBe('21:00')
})
