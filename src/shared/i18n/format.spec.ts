import { expect, it } from 'vitest'
import { relativeAgo } from './format'

it('tempo relativo no passado, no idioma da tela; menos de um minuto é "agora" (null)', () => {
  const now = new Date('2026-11-10T20:00:00Z')
  expect(relativeAgo(new Date('2026-11-10T19:59:30Z'), now)).toBeNull()
  expect(relativeAgo(new Date('2026-11-10T19:55:00Z'), now)).toBe('há 5 minutos')
  expect(relativeAgo(new Date('2026-11-10T17:00:00Z'), now)).toBe('há 3 horas')
  expect(relativeAgo(new Date('2026-11-09T20:00:00Z'), now)).toBe('ontem')
})
