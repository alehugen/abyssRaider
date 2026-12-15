import { afterEach, expect, it } from 'vitest'
import { setLocale } from './index'
import { weekdayLong, weekdayShort } from './weekdays'

afterEach(() => setLocale('pt-BR'))

it('nome do dia (0 = domingo) no idioma da tela', () => {
  expect([weekdayShort(3), weekdayLong(3)]).toEqual(['qua', 'quarta'])
  setLocale('en')
  expect([weekdayShort(0), weekdayLong(6)]).toEqual(['Sun', 'Saturday'])
  setLocale('es')
  expect([weekdayShort(3), weekdayLong(3)]).toEqual(['mié', 'miércoles'])
})
