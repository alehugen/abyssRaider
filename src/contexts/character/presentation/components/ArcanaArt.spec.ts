import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import ArcanaArt from './ArcanaArt.vue'

const ART = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/Icon_Arcana_Card_Mirror_u_PvpSet1.png'

/** jsdom não carrega imagem: simula o tamanho que o navegador leria. */
async function load(wrapper: ReturnType<typeof mount>, width: number) {
  const img = wrapper.get('img')
  Object.defineProperty(img.element, 'naturalWidth', { value: width, configurable: true })
  await img.trigger('load')
}

const mountArt = (art = ART) =>
  mount(ArcanaArt, {
    props: { art, glow: true },
    slots: { default: (p: { framed: boolean }) => h('span', { class: 'slot' }, p.framed ? 'carta' : 'arte') },
  })

describe('ArcanaArt', () => {
  it('arte quadrada (512 px) fica na nossa moldura, com o degradê para o texto', async () => {
    const wrapper = mountArt()
    await load(wrapper, 512)
    expect(wrapper.classes()).toContain('border-(--grade)')
    expect(wrapper.find('[data-shade]').exists()).toBe(true)
    expect(wrapper.get('.slot').text()).toBe('arte')
  })

  it('carta pronta do jogo (256 px, fundo transparente) aparece sozinha, sem a nossa moldura', async () => {
    const wrapper = mountArt()
    await load(wrapper, 256)
    expect(wrapper.classes()).not.toContain('border-(--grade)')
    expect(wrapper.classes()).toContain('glare-card-bare')
    expect(wrapper.find('[data-shade]').exists()).toBe(false)
    expect(wrapper.get('.slot').text()).toBe('carta')
  })

  it('trocar a arte volta a esperar a imagem nova', async () => {
    const wrapper = mountArt()
    await load(wrapper, 256)
    await wrapper.setProps({ art: ART.replace('PvpSet1', 'PveSet2') })
    expect(wrapper.get('.slot').text()).toBe('arte')
  })
})
