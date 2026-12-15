import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import DiscordLoginButton from '@/contexts/identity/presentation/components/DiscordLoginButton.vue'
import HomeView from './HomeView.vue'

const page = { template: '<div />' }
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/parties/buscar', name: 'find-parties', component: page },
    { path: '/parties/:id', name: 'party', component: page },
    { path: '/:p(.*)*', component: page },
  ],
})
const mountHome = () => mount(() => h(TooltipProvider, () => h(HomeView)), { global: { plugins: [router] } })

beforeEach(() => {
  setActivePinia(createPinia())
  // O jsdom não tem matchMedia nem toca vídeo: "reduzir movimento" ligado.
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
})
afterEach(() => vi.unstubAllGlobals())

describe('HomeView', () => {
  it('visitante: login no topo e no fim, com a explicação no meio', () => {
    useAuthStore().status = 'anonymous'
    const home = mountHome()
    expect(home.findAllComponents(DiscordLoginButton)).toHaveLength(2)
    expect(home.findAll('#como-funciona > div > ol > li')).toHaveLength(5)
    expect(home.text()).toContain('21:00')
  })

  it('depois dos passos da raid, mostra o Caminho de Fortalecimento e o Simulador de arcanas', () => {
    const home = mountHome()
    const tools = home.get('#ferramentas')
    expect(tools.text()).toContain('Deixe o personagem pronto')
    expect(tools.text()).toContain('Saiba o que melhorar primeiro')
    expect(tools.text()).toContain('Planeje suas arcanas')
    expect(tools.findAll('a').map((a) => a.attributes('href'))).toEqual(['/me', '/arcanas'])
    // Os cinco passos continuam cinco.
    expect(home.findAll('#como-funciona > div > ol > li')).toHaveLength(5)
  })

  it('logado: atalhos em vez do login', () => {
    useAuthStore().status = 'authenticated'
    const home = mountHome()
    expect(home.findAllComponents(DiscordLoginButton)).toHaveLength(0)
    expect(home.text()).toContain('Buscar parties')
  })

  it('responder presença no exemplo muda a contagem', async () => {
    const home = mountHome()
    expect(home.get('[aria-live]').text()).toContain('3 vou')
    await home.get('[role="radio"]').trigger('click')
    expect(home.get('[aria-live]').text()).toContain('4 vou')
    expect(home.get('[aria-live]').text()).toContain('1 sem resposta')
  })
})
