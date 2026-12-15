import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { overrideContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { confirm } from '@/shared/presentation/confirm/useConfirm'
import type { ArcanaSimulation, ArcanaSimulationRepository } from '../../domain/ArcanaSimulation'
import ArcanaSimulationsView from './ArcanaSimulationsView.vue'

vi.mock('@/shared/presentation/confirm/useConfirm', () => ({ confirm: vi.fn() }))

const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', name: 'arcana-new', component: { template: '<div />' } }, { path: '/arcanas/:id', name: 'arcana-simulation', component: { template: '<div />' } }] })

const sim: ArcanaSimulation = {
  id: 's1',
  name: 'PvE do Cleric',
  className: 'Cleric',
  updatedAt: '2026-12-15T12:00:00Z',
  setup: { enchant: 5, targets: { 1: 12, 2: 10 }, series: {} },
}

function repo(): ArcanaSimulationRepository {
  return {
    list: vi.fn().mockResolvedValue([sim]),
    get: vi.fn(),
    create: vi.fn(async (d) => ({ ...d, id: 's2', updatedAt: '2026-12-15T13:00:00Z' })),
    update: vi.fn(),
    remove: vi.fn().mockResolvedValue(undefined),
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = { id: 'u1', discordId: null, displayName: 'Lyra', avatarUrl: null }
})

const mountView = async () => {
  const wrapper = mount(ArcanaSimulationsView, { global: { plugins: [router], stubs: { ClassIcon: true } } })
  await flushPromises()
  return wrapper
}

describe('ArcanaSimulationsView', () => {
  it('lista as simulações salvas com quantas metas cada uma tem', async () => {
    overrideContainer({ arcanaSimulationRepository: repo() })
    const wrapper = await mountView()
    expect(wrapper.text()).toContain('PvE do Cleric')
    expect(wrapper.text()).toContain('2 metas')
  })

  it('sem simulações, convida a começar uma', async () => {
    overrideContainer({ arcanaSimulationRepository: { ...repo(), list: vi.fn().mockResolvedValue([]) } })
    const wrapper = await mountView()
    expect(wrapper.text()).toContain('Nenhuma simulação salva ainda')
  })

  it('duplicar cria uma cópia no topo da lista', async () => {
    const simulations = repo()
    overrideContainer({ arcanaSimulationRepository: simulations })
    const wrapper = await mountView()
    await wrapper.get('[aria-label="Duplicar: PvE do Cleric"]').trigger('click')
    await flushPromises()
    expect(simulations.create).toHaveBeenCalledWith({ name: 'PvE do Cleric (cópia)', className: 'Cleric', setup: sim.setup })
    expect(wrapper.findAll('li')[0]!.text()).toContain('PvE do Cleric (cópia)')
  })

  it('só exclui depois de confirmar', async () => {
    const simulations = repo()
    overrideContainer({ arcanaSimulationRepository: simulations })
    const wrapper = await mountView()

    vi.mocked(confirm).mockResolvedValueOnce(false)
    await wrapper.get('[aria-label="Excluir: PvE do Cleric"]').trigger('click')
    await flushPromises()
    expect(simulations.remove).not.toHaveBeenCalled()

    vi.mocked(confirm).mockResolvedValueOnce(true)
    await wrapper.get('[aria-label="Excluir: PvE do Cleric"]').trigger('click')
    await flushPromises()
    expect(simulations.remove).toHaveBeenCalledWith('s1')
    expect(wrapper.text()).not.toContain('PvE do Cleric')
  })
})
