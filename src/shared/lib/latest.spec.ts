import { expect, it } from 'vitest'
import { createLatest } from './latest'

it('só a consulta mais recente vale; invalidate descarta as que estão em andamento', () => {
  const requests = createLatest()
  const first = requests.begin()
  expect(first()).toBe(true)
  const second = requests.begin()
  expect([first(), second()]).toEqual([false, true])
  requests.invalidate()
  expect(second()).toBe(false)
})
