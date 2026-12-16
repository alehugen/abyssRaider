import { expect, it } from 'vitest'
import { gradeClass } from './grade'

it('cada raridade do jogo tem a sua cor; uma desconhecida cai na comum', () => {
  expect(gradeClass('Unique')).toBe('grade-unique')
  // Temporada 2: equipamento Heroico (o nome que a API usa segue o inglês, como Legend e Unique).
  expect(gradeClass('Heroic')).toBe('grade-heroic')
  expect(gradeClass('Algo novo')).toBe('grade-common')
})
