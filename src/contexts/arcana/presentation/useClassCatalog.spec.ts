import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import type { ClassArcana } from '../domain/ArcanaCatalog'
import { useArcanaStore } from './useArcanaStore'
import { useClassCatalog } from './useClassCatalog'

const catalogOf = (tag: string) => ({ skills: [], slots: [], sets: new Map(), rules: { lines: 4, enchant: 5, maxLineLevel: 4 }, tag }) as unknown as ClassArcana

beforeEach(() => setActivePinia(createPinia()))

it('resposta antiga não sobrescreve a mais nova, mesmo sendo da mesma classe', async () => {
  const pending: Array<(c: ClassArcana) => void> = []
  vi.spyOn(useArcanaStore(), 'catalog').mockImplementation(() => new Promise((resolve) => pending.push(resolve)))
  const cls = ref('Cleric')
  const { catalog, loading } = useClassCatalog(cls)

  cls.value = 'Templar'
  await nextTick()
  cls.value = 'Cleric'
  await nextTick()
  expect(pending).toHaveLength(3)

  pending[2]!(catalogOf('novo'))
  await flushPromises()
  pending[0]!(catalogOf('velho'))
  await flushPromises()

  expect((catalog.value as unknown as { tag: string }).tag).toBe('novo')
  expect(loading.value).toBe(false)
})
