import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { overrideContainer } from '@/app/container'
import { useCharactersStore } from '@/contexts/character/presentation/useCharactersStore'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import type { ObservedCard, ObservedSkill } from '../../domain/ArcanaCatalog'
import type { ArcanaSimulation, ArcanaSimulationRepository } from '../../domain/ArcanaSimulation'
import ArcanaPlannerView from './ArcanaPlannerView.vue'

vi.mock('@/shared/presentation/confirm/useConfirm', () => ({ confirm: vi.fn().mockResolvedValue(true) }))
const exportPdf = vi.hoisted(() => vi.fn())
vi.mock('../../infrastructure/exportPdf', async (original) => ({
  ...(await original<typeof import('../../infrastructure/exportPdf')>()),
  exportPdf,
}))

const skills: ObservedSkill[] = [
  { id: 1, name: 'Raio', icon: null, kind: 'active' },
  { id: 2, name: 'Aura Divina', icon: null, kind: 'active' },
  { id: 3, name: 'Condenação', icon: null, kind: 'active' },
  { id: 4, name: 'Bênção Calorosa', icon: null, kind: 'passive' },
  { id: 5, name: 'Bloqueio de Cura', icon: null, kind: 'passive' },
]
const set = { id: 'vigor', name: 'Vigor Primordial', bonuses: [{ pieces: 2, effects: ['+60 Ataque PvE'] }] }
const card = (slot: string, category: string, ids: number[]): ObservedCard => ({
  slot,
  itemId: 1,
  name: `${category} do Vigor`,
  category,
  icon: null,
  enchant: 5,
  set,
  skills: ids.map((id, i) => ({ id, level: [4, 3, 1, 1][i]! })),
})
// Cálice com ativa e passiva (aceita tudo); Pergaminho só ativas.
const cards = [card('Arcana1', 'Cálice', [1, 4, 3, 5]), card('Arcana2', 'Pergaminho', [1, 2, 3])]

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/arcanas', name: 'arcana', component: { template: '<div />' } },
    { path: '/arcanas/nova', name: 'arcana-new', component: ArcanaPlannerView },
    { path: '/arcanas/:id', name: 'arcana-simulation', component: ArcanaPlannerView, props: true },
  ],
})

function repo(over: Partial<ArcanaSimulationRepository> = {}): ArcanaSimulationRepository {
  return {
    list: vi.fn().mockResolvedValue([]),
    get: vi.fn().mockResolvedValue(null),
    create: vi.fn(async (d) => ({ ...d, id: 'novo', updatedAt: '2026-12-15T12:00:00Z' })),
    update: vi.fn(),
    remove: vi.fn(),
    ...over,
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  useAuthStore().user = { id: 'u1', discordId: null, displayName: 'Lyra', avatarUrl: null }
  const characters = useCharactersStore()
  characters.items = [{ linkId: 'l1', character: { className: 'Cleric' } }] as never
  characters.loaded = true
  overrideContainer({
    arcanaCatalogSource: { observe: vi.fn().mockResolvedValue({ cards, skills }) },
    arcanaSimulationRepository: repo(),
  })
})

async function mountAt(path: string) {
  await router.push(path)
  const wrapper = mount(ArcanaPlannerView, {
    props: router.currentRoute.value.params.id ? { id: String(router.currentRoute.value.params.id) } : {},
    global: { plugins: [router], stubs: { ClassIcon: true } },
  })
  await flushPromises()
  return wrapper
}

const raise = (wrapper: Awaited<ReturnType<typeof mountAt>>, skill: string) =>
  wrapper.get(`[aria-label="Aumentar ${skill}"]`).trigger('click')

describe('ArcanaPlannerView', () => {
  it('simulação nova já abre com a classe do personagem e as skills das cartas', async () => {
    const wrapper = await mountAt('/arcanas/nova')
    expect((wrapper.get('#arcana-name').element as HTMLInputElement).value).toBe('Cleric')
    expect(wrapper.text()).toContain('Ativas')
    expect(wrapper.text()).toContain('Bênção Calorosa')
    expect(wrapper.text()).toContain('Marque pelo menos uma skill')
  })

  it('marcar uma meta monta as cartas com a skill em destaque', async () => {
    const wrapper = await mountAt('/arcanas/nova')
    for (let i = 0; i < 6; i++) await raise(wrapper, 'Raio')
    expect(wrapper.text()).toContain('Todas as metas cabem nas cartas.')
    // O Pergaminho (específico) leva o 4; o Cálice, que aceita qualquer skill, fica com o resto.
    const lines = wrapper.findAll('article li').filter((li) => li.text().includes('Raio'))
    expect(lines.map((li) => li.text())).toEqual(['RaioNv. 2', 'RaioNv. 4'])
  })

  it('o máximo da skill vem das cartas que podem trazê-la', async () => {
    const wrapper = await mountAt('/arcanas/nova')
    const goal = wrapper.findAll('[role="group"]').find((g) => g.attributes('aria-label') === 'Bênção Calorosa')!
    // Só o Cálice traz passiva: 4.
    expect(goal.text()).toContain('máx. 4')
  })

  it('avisa quanto falta quando a meta salva não cabe mais nas cartas', async () => {
    const saved: ArcanaSimulation = {
      id: 's1',
      name: 'Raio no talo',
      className: 'Cleric',
      updatedAt: '2026-12-15T12:00:00Z',
      setup: { enchant: 5, targets: { 1: 12 }, series: {} },
    }
    overrideContainer({ arcanaSimulationRepository: repo({ get: vi.fn().mockResolvedValue(saved) }) })
    const wrapper = await mountAt('/arcanas/s1')
    expect(wrapper.text()).toContain('Faltam 4 níveis em Raio')
  })

  it('classe sem tops coletados explica de onde vêm os dados', async () => {
    overrideContainer({ arcanaCatalogSource: { observe: vi.fn().mockResolvedValue({ cards: [], skills: [] }) } })
    const wrapper = await mountAt('/arcanas/nova')
    expect(wrapper.text()).toContain('Ainda não há cartas coletadas de Cleric')
  })

  it('salvar cria a simulação com as metas e passa para o endereço dela', async () => {
    const simulations = repo()
    overrideContainer({ arcanaSimulationRepository: simulations })
    const wrapper = await mountAt('/arcanas/nova')
    await raise(wrapper, 'Aura Divina')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(simulations.create).toHaveBeenCalledWith({
      name: 'Cleric',
      className: 'Cleric',
      setup: { enchant: 5, targets: { 2: 1 }, series: {} },
    })
    expect(router.currentRoute.value.fullPath).toBe('/arcanas/novo')
    expect(wrapper.text()).toContain('Simulação salva.')
  })

  it('exportar PDF monta a folha com as metas e as cartas e baixa com o nome da simulação', async () => {
    let sheetText = ''
    exportPdf.mockReset().mockImplementation(async (sheet: HTMLElement) => {
      sheetText = sheet.textContent ?? ''
      expect(sheet.querySelectorAll('[data-pdf-block]').length).toBeGreaterThan(2)
    })
    const wrapper = await mountAt('/arcanas/nova')
    await raise(wrapper, 'Aura Divina')
    await wrapper.get('button[data-action="export-pdf"]').trigger('click')
    await flushPromises()

    expect(exportPdf).toHaveBeenCalledWith(expect.any(HTMLElement), 'Cleric.pdf')
    expect(sheetText).toContain('Aura Divina')
    expect(sheetText).toContain('Pergaminho')
    // A folha só existe enquanto exporta.
    expect(document.querySelector('[data-pdf-sheet]')).toBeNull()
  })

  it('falha ao gerar o PDF aparece perto do botão', async () => {
    exportPdf.mockReset().mockRejectedValue(new Error('canvas'))
    const wrapper = await mountAt('/arcanas/nova')
    await wrapper.get('button[data-action="export-pdf"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Não foi possível gerar o PDF.')
  })

  it('classe do personagem com o nome interno da API vira o nome dos tops (Elementalist é Spiritmaster)', async () => {
    useCharactersStore().items = [{ linkId: 'l1', character: { className: 'Elementalist' } }] as never
    const observe = vi.fn().mockResolvedValue({ cards, skills })
    overrideContainer({ arcanaCatalogSource: { observe } })
    await mountAt('/arcanas/nova')
    expect(observe).toHaveBeenCalledWith('Spiritmaster')
  })

  it('erro ao salvar aparece perto do botão', async () => {
    overrideContainer({
      arcanaSimulationRepository: repo({ create: vi.fn().mockRejectedValue({ code: 'P0001', message: 'Limite de 50 simulações por conta. Exclua alguma para salvar outra.' }) }),
    })
    const wrapper = await mountAt('/arcanas/nova')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Limite de 50 simulações por conta.')
  })
})
