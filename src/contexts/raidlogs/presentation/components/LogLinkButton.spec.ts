import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import LogLinkButton from './LogLinkButton.vue'

const QUESTLOG = 'https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247'

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

const mountButton = (url: string) => {
  wrapper = mount(LogLinkButton, { props: { url, caption: 'Eternal Ludra, ontem' }, attachTo: document.body })
  return wrapper
}

describe('LogLinkButton', () => {
  it('link do questlog abre o site dentro do app, com saída para nova aba', async () => {
    const w = mountButton(QUESTLOG)
    expect(w.find('a').exists()).toBe(false)
    expect(document.querySelector('iframe')).toBeNull()

    await w.get('button').trigger('click')
    await flushPromises()

    const frame = document.querySelector('iframe')!
    expect(frame.getAttribute('src')).toBe(QUESTLOG)
    expect(frame.getAttribute('title')).toContain('questlog.gg')
    const out = [...document.querySelectorAll('a')].find((a) => a.textContent?.includes('Abrir em nova aba'))!
    expect(out.getAttribute('href')).toBe(QUESTLOG)
    expect(out.getAttribute('target')).toBe('_blank')
  })

  it('mostra o carregando até o site responder', async () => {
    const w = mountButton(QUESTLOG)
    await w.get('button').trigger('click')
    await flushPromises()

    const loading = () => document.querySelector('[data-loading]')
    expect(loading()?.textContent).toContain('Carregando o questlog.gg')
    expect(document.querySelector('iframe')!.getAttribute('aria-busy')).toBe('true')

    document.querySelector('iframe')!.dispatchEvent(new Event('load'))
    await flushPromises()
    expect(loading()).toBeNull()
    expect(document.querySelector('iframe')!.getAttribute('aria-busy')).toBe('false')
  })

  it('site que não deixa abrir dentro (shugo) continua indo para outra aba', () => {
    const w = mountButton('https://shugo.gg/log/1')
    const link = w.get('a')
    expect(link.attributes('href')).toBe('https://shugo.gg/log/1')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.text()).toContain('Abrir no shugo.gg')
  })

  it('link de outro site abre em outra aba como "Abrir log"', () => {
    expect(mountButton('https://example.com/x').get('a').text()).toContain('Abrir log')
  })
})
