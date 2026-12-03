import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { TooltipProvider } from 'reka-ui'
import { setLocale } from '@/shared/i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getContainer, overrideContainer } from '@/app/container'
import type { Character } from '../../domain/Character'
import type { CharacterBuild, Gear, GearDetail } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { ClassTop, TopBuild } from '../../domain/ClassTop'
import type { DaevanionBoard } from '../../domain/DaevanionBoard'
import { skillLine, statLine } from '../../domain/gearLines'
import { useCharactersStore } from '../useCharactersStore'
import StrengthView from './StrengthView.vue'

const person = (id: string, name: string, className = 'Assassin'): Character => ({
  id,
  name,
  className,
  faction: 'elyos',
  level: 45,
  region: 'la',
  serverId: 1401,
  serverName: 'Siel',
})
const PEOPLE = [person('eu', 'Lyra'), person('top=', 'Dreger'), person('cura', 'Maelis', 'Cleric')]

const gear = (slotName: string, itemId: number): Gear => ({
  slot: itemId,
  slotName,
  itemId,
  name: `Peça ${itemId}`,
  grade: 'Unique',
  icon: null,
  enchantLevel: 15,
  exceedLevel: 0,
})
const build = (top: boolean): CharacterBuild => ({
  itemLevel: 3000,
  stats: [],
  titles: [],
  pet: null,
  wing: null,
  daevanion: [{ id: 41, name: 'Nezekan', icon: null, openNodes: 1, totalNodes: 2 }],
  equipment: [gear('MainHand', top ? 90 : 86), gear('Arcana1', top ? 8 : 7)],
  skills: [{ id: 1, name: 'Emboscada', icon: null, category: 'active', level: top ? 21 : 17, equipped: true }],
})
const detail = (itemId: number): GearDetail => ({
  name: '',
  grade: 'Unique',
  gradeName: '',
  icon: null,
  category: 'Cálice',
  level: itemId > 80 ? itemId : 80,
  enchantLevel: 15,
  maxEnchantLevel: 15,
  maxExceedLevel: 5,
  enchantable: true,
  surpassable: false,
  stoneSlots: 0,
  mainStats: [],
  subStats: itemId === 86 ? [{ id: 'CombatSpeed', name: 'Velocidade de Combate', value: '9%' }, { id: 'Block', name: 'Bloqueio', value: '20' }] : [],
  skills: itemId < 80 ? [{ name: 'Emboscada', icon: null, level: itemId === 8 ? 4 : 1 }] : [],
  manastones: [],
  set: null,
})
const board = (open: number): DaevanionBoard => ({
  id: 41,
  nodes: [
    { id: 0, row: 2, col: 2, kind: 'start', effects: [], open: false },
    { id: 1, row: 2, col: 3, kind: 'stat', effects: ['PV +100'], open: open === 1 },
    { id: 2, row: 2, col: 1, kind: 'skill', effects: ['Emboscada +1'], open: open === 2 },
  ],
})
const isTop = (ref: CharacterRef) => ref.id === 'top='

/** 6 tops: 5 usam a peça 90 e abrem o nó 2; 1 usa a peça 91 e abre o nó 1. */
const TOPS: ClassTop[] = Array.from({ length: 6 }, (_, i) => ({
  topId: i + 1,
  character: { ...person(`t${i}`, `Top${i}`), itemLevel: 3700 - i },
}))
const topBuild = (i: number): TopBuild => ({
  equipment: [{ ...gear('MainHand', i === 1 ? 91 : 90), level: i === 1 ? 91 : 90, category: '', set: null, lines: [statLine('CombatSpeed', 'Velocidade de Combate', '13%'), skillLine({ name: 'Emboscada', icon: null, level: 1 })] }],
  skills: [{ name: 'Emboscada', icon: null, level: 20, category: 'active', equipped: i !== 1 }],
  openNodes: [i === 1 ? 1 : 2],
})

async function open(query: Record<string, string> = {}) {
  const page = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/me', name: 'me', component: page },
      { path: '/me/:linkId/fortalecimento', name: 'strength', component: page },
    ],
  })
  await router.push({ name: 'strength', params: { linkId: 'l1' }, query })
  const view = mount(() => h(TooltipProvider, () => h(StrengthView, { linkId: 'l1' })), { global: { plugins: [router] } })
  await flushPromises()
  const openTab = async (name: string) => {
    await view.findAll('[role="tab"]').find((b) => b.text() === name)!.trigger('mousedown', { button: 0 })
    await flushPromises()
  }
  return { view, router, openTab }
}

beforeEach(() => {
  setActivePinia(createPinia())
  const directory = getContainer().characterDirectory
  overrideContainer({
    characterDirectory: Object.assign(Object.create(directory), {
      get: vi.fn(async (ref: CharacterRef) => PEOPLE.find((p) => p.id === ref.id) ?? null),
      build: vi.fn(async (ref: CharacterRef) => build(isTop(ref))),
      gear: vi.fn(async (_: CharacterRef, g: Gear) => detail(g.itemId)),
      boards: vi.fn(async (ref: CharacterRef) => [board(isTop(ref) ? 2 : 1)]),
    }),
    classTopsRepository: {
      list: async () => TOPS,
      builds: async (ids) => new Map(ids.map((id) => [id, topBuild(id)])),
    },
    sanctuaryCatalog: { listActive: async () => [] },
  })
  const characters = useCharactersStore()
  characters.items = [{ linkId: 'l1', ownerId: 'u', syncedAt: new Date(), character: PEOPLE[0]! }]
  characters.loaded = true
})

enableAutoUnmount(afterEach)

describe('StrengthView', () => {
  it('abre já com a build popular da classe: o que seguir em cada aba e quantos usam', async () => {
    const { view, openTab } = await open()
    expect(view.get('[data-guide="popular"]').attributes('aria-pressed')).toBe('true')
    expect(view.text()).toContain('6 tops de Assassin, América Latina')
    expect(view.text()).toContain('Quanto você já tem: Build popular')
    expect(view.text()).toContain('Arma principal de nível 86. Build popular: Peça 90, nível 90.')
    // Os termos do MetaBot.GG pedem link comum, sem nofollow.
    expect(view.get('a[href="https://metabot.gg/en/aion-2/leaderboards/la/assassin"]').attributes('rel')).toBe('noopener')

    await openTab('Equipamento')
    expect(view.text()).toContain('5 de 6 usam')
    expect(view.text()).toContain('Você tem 9%; o ideal é 13%')
    expect(view.text()).toContain('Você não tem; o ideal é 1') // a linha de skill
    expect(view.text()).toContain('Fora da build: Bloqueio 20')
    expect(view.get('#totals-title').element.closest('section')!.textContent).toMatch(/Velocidade de Combate\s*1 peça\s*9% \/ 13%/)
    await openTab('Skills')
    expect(view.text()).toContain('5 de 6 usam na barra')
    expect(view.text()).toContain('Emboscada: você nível 17, Build popular nível 20')

    await openTab('Daevanion')
    expect(view.findAll('[data-node]').map((n) => n.attributes('data-status'))).toEqual(['open', 'extra', 'missing'])
    await view.get('[data-node="2"]').trigger('click')
    expect(view.text()).toContain('5 de 6 abriram')
    // Escolher um efeito deixa só os nós dele acesos.
    await view.findAll('button').find((b) => b.text().startsWith('Emboscada'))!.trigger('click')
    expect(view.get('[data-node="1"]').classes()).toContain('opacity-25')
    expect(view.get('[data-node="2"]').classes()).not.toContain('opacity-25')
  })

  it('top 3: a build dos 3 primeiros, e atalho para comparar com um deles', async () => {
    const { view, router, openTab } = await open()
    await view.get('[data-guide="top3"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ vs: 'top3' })
    expect(view.findAll('[data-action="top"]')).toHaveLength(3)
    await openTab('Equipamento')
    expect(view.text()).toContain('2 de 3 usam')

    await view.findAll('[data-action="top"]')[0]!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ vs: 'la:1401:t0' })
  })

  it('um jogador: compara peça, carta, nó e skill; voltar para a popular limpa a URL', async () => {
    const { view, router, openTab } = await open({ vs: 'la:1401:top=' })
    expect(view.get('[data-guide="player"]').attributes('aria-pressed')).toBe('true')
    expect(view.text()).toContain('Quanto você já tem: Dreger')
    expect(view.text()).toContain('Dreger: 1 nó que você ainda não abriu.')
    await openTab('Equipamento')
    expect(view.text()).toContain('Nível 86 contra 90')
    await openTab('Arcanas')
    expect(view.text()).toContain('Emboscada: você nível 1, Dreger nível 4')
    await openTab('Skills')
    expect(view.text()).toContain('Emboscada: você nível 17, Dreger nível 21')

    await view.get('[data-guide="popular"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
  })

  it('jogador de outra classe: explica e mantém a build popular', async () => {
    const { view } = await open({ vs: 'la:1401:cura' })
    expect(view.get('[role="alert"]').text()).toContain('Maelis é Cleric')
    expect(view.text()).toContain('Quanto você já tem: Build popular')
  })

  it('poucos tops coletados: avisa, e a página continua só com o personagem', async () => {
    overrideContainer({ classTopsRepository: { list: async () => TOPS.slice(0, 3), builds: async () => new Map() } })
    const { view, openTab } = await open()
    expect(view.text()).toContain('Ainda não há tops suficientes de Assassin')
    expect(view.text()).not.toContain('Abrir nós do Daevanion')
    await openTab('Daevanion')
    expect(view.findAll('[data-node]').map((n) => n.attributes('data-status'))).toEqual(['open', 'open', 'closed'])
  })

  it('rolou além das abas: elas viram ícones na lateral, e trocar de aba começa do topo', async () => {
    let seen: (entries: Array<{ isIntersecting: boolean }>) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof seen) {
          seen = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    const { view, openTab } = await open()
    const list = () => view.get('[role="tablist"]')
    await openTab('Skills')
    expect(list().attributes('data-floating')).toBeUndefined()
    expect(scrollBy).not.toHaveBeenCalled()

    seen([{ isIntersecting: false }])
    await flushPromises()
    expect(list().attributes('data-floating')).toBe('true')
    expect(list().findAll('svg')).toHaveLength(5)
    await openTab('Arcanas') // o nome continua lá para leitores de tela
    expect(view.text()).toContain('Suas arcanas')
    await vi.waitFor(() => expect(scrollBy).toHaveBeenCalledOnce())

    seen([{ isIntersecting: true }])
    await flushPromises()
    expect(list().find('svg').exists()).toBe(false)
    scrollBy.mockRestore()
    vi.unstubAllGlobals()
  })

  it('trocar o idioma busca de novo os textos do jogo, inclusive os dos tops', async () => {
    const { characterDirectory, classTopsRepository } = getContainer()
    const builds = vi.spyOn(classTopsRepository, 'builds')
    await open()
    const before = vi.mocked(characterDirectory.build).mock.calls.length
    expect(builds).toHaveBeenCalledTimes(1)
    setLocale('en')
    await flushPromises()
    expect(vi.mocked(characterDirectory.build).mock.calls.length).toBeGreaterThan(before)
    expect(builds).toHaveBeenCalledTimes(2)
    setLocale('pt-BR')
  })
})
