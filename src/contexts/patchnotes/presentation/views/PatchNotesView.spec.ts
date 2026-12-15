import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getContainer, overrideContainer } from '@/app/container'
import { setLocale } from '@/shared/i18n'
import type { PatchNoteSummary } from '../../domain/PatchNote'
import PatchNotesView from './PatchNotesView.vue'

const summary = (id: string, title: string, postedAt: string) => ({ id, title, postedAt: new Date(postedAt) }) as PatchNoteSummary

afterEach(() => setLocale('pt-BR'))

it('trocar de idioma com a lista ainda carregando: a lista do idioma anterior não volta', async () => {
  const pending: Array<(l: PatchNoteSummary[]) => void> = []
  const list = vi.fn(() => new Promise<PatchNoteSummary[]>((resolve) => pending.push(resolve)))
  overrideContainer({ patchNotesRepository: { ...getContainer().patchNotesRepository, list, get: vi.fn(async () => null) } })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/patch-notes', name: 'patch-notes', component: PatchNotesView },
      { path: '/patch-notes/:id', name: 'patch-note', component: PatchNotesView },
    ],
  })
  await router.push('/patch-notes')
  const wrapper = mount(PatchNotesView, { global: { plugins: [router] } })

  setLocale('en')
  await flushPromises()
  expect(pending).toHaveLength(2)
  pending[1]!([summary('en-1', 'Update Notes', '2026-12-09T05:00:00Z')])
  await flushPromises()
  pending[0]!([summary('pt-1', 'Notas da Atualização', '2026-11-04T05:00:00Z')])
  await flushPromises()

  expect(wrapper.text()).toContain('Dec 9')
  expect(wrapper.text()).not.toContain('Nov 4')
})
