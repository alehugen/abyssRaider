import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { TooltipProvider } from 'reka-ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getContainer, overrideContainer } from '@/app/container'
import type { Character } from '../../domain/Character'
import type { CharacterBuild, Gear, GearDetail } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { ClassTop, TopBuild } from '../../domain/ClassTop'
import type { DaevanionBoard } from '../../domain/DaevanionBoard'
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
  subStats: [],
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
  syncedAt: new Date(),
  character: { ...person(`t${i}`, `Top${i}`), itemLevel: 3700 - i },
}))
const topBuild = (i: number): TopBuild => ({
  equipment: [{ ...gear('MainHand', i === 1 ? 91 : 90), level: i === 1 ? 91 : 90, category: '', skills: [], set: null }],
  skills: [{ name: 'Emboscada', icon: null, level: 20 }],
  boards: [{ id: 41, open: [i === 1 ? 1 : 2] }],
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

describe('StrengthView', () => {
  it('sozinho: convida a comparar e não trata nó fechado como pendência', async () => {
    const { view, openTab } = await open()
    expect(view.find('[data-action="choose"]').exists()).toBe(true)
    expect(view.text()).not.toContain('Abrir nós do Daevanion')
    await openTab('Daevanion')
    expect(view.findAll('[data-node]').map((n) => n.attributes('data-status'))).toEqual(['open', 'open', 'closed'])
  })

  it('com ?vs= compara equipamento, arcanas, tabuleiro e skills', async () => {
    const { view, openTab } = await open({ vs: 'la:1401:top=' })
    expect(view.text()).toContain('Quanto você já igualou de Dreger')
    expect(view.text()).toContain('Arma principal de nível 86; Dreger usa Peça 90, nível 90.')
    expect(view.text()).toContain('Dreger abriu 1 nó que você ainda não tem.')

    await openTab('Equipamento')
    expect(view.text()).toContain('Nível 86 contra 90')
    await openTab('Arcanas')
    expect(view.text()).toContain('Emboscada: você nível 1, Dreger nível 4')
    await openTab('Skills')
    expect(view.text()).toContain('Emboscada: você nível 17, Dreger nível 21')

    await openTab('Daevanion')
    expect(view.findAll('[data-node]').map((n) => n.attributes('data-status'))).toEqual(['open', 'extra', 'missing'])
    // Escolher um efeito deixa só os nós dele acesos.
    await view.findAll('button').find((b) => b.text().startsWith('Emboscada'))!.trigger('click')
    expect(view.get('[data-node="1"]').classes()).toContain('opacity-25')
    expect(view.get('[data-node="2"]').classes()).not.toContain('opacity-25')
  })

  it('com os tops da classe: build típica, quantos usam e atalho para um deles', async () => {
    const { view, router, openTab } = await open()
    await view.get('[data-action="tops"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ vs: 'tops' })
    expect(view.text()).toContain('6 tops de Assassin, América Latina')
    expect(view.text()).toContain('Arma principal de nível 86; Top Assassin usa Peça 90, nível 90.')
    expect(view.get('a[href="https://metabot.gg/en/aion-2/leaderboards/la/assassin"]').attributes('rel')).toBe('noopener')

    await openTab('Equipamento')
    expect(view.text()).toContain('5 de 6 tops usam')
    await openTab('Daevanion')
    await view.get('[data-node="2"]').trigger('click')
    expect(view.text()).toContain('5 de 6 tops abriram')

    await view.findAll('[data-action="top"]')[0]!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ vs: 'la:1401:t0' })
  })

  it('poucos tops coletados: avisa e deixa comparar com um jogador', async () => {
    overrideContainer({ classTopsRepository: { list: async () => TOPS.slice(0, 3), builds: async () => new Map() } })
    const { view } = await open({ vs: 'tops' })
    expect(view.get('[role="alert"]').text()).toContain('Ainda não há tops suficientes de Assassin')
    expect(view.find('[data-action="choose"]').exists()).toBe(true)
  })

  it('outra classe: explica e deixa escolher de novo, sem comparar', async () => {
    const { view } = await open({ vs: 'la:1401:cura' })
    expect(view.get('[role="alert"]').text()).toContain('Maelis é Cleric')
    expect(view.find('[data-action="choose"]').exists()).toBe(true)
    expect(view.text()).not.toContain('Quanto você já igualou')
  })

  it('parar de comparar tira o jogador da URL', async () => {
    const { view, router } = await open({ vs: 'la:1401:top=' })
    await view.get('[aria-label="Parar de comparar"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
    expect(view.text()).not.toContain('Quanto você já igualou')
  })
})
