import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ScrollX from './ScrollX.vue'

let resized: () => void
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(run: () => void) {
        resized = run
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

const sized = async (visible: number, total: number) => {
  const view = mount(ScrollX, { slots: { default: '<p>conteúdo</p>' }, attachTo: document.body })
  const box = view.get('.overflow-x-auto')
  Object.defineProperties(box.element, { clientWidth: { value: visible }, scrollWidth: { value: total } })
  await nextTick()
  resized()
  await nextTick()
  return { view, box }
}

it('mostra a barrinha só quando há o que rolar, e ela acompanha a rolagem', async () => {
  const { view, box } = await sized(300, 600)
  const thumb = () => view.get('[data-slot="scroll-indicator"] span').attributes('style')
  expect(thumb()).toContain('width: 50%')
  expect(thumb()).toContain('left: 0%')
  box.element.scrollLeft = 150
  await box.trigger('scroll')
  expect(thumb()).toContain('left: 25%')
})

it('cabe na tela: sem barrinha', async () => {
  const { view } = await sized(300, 300)
  expect(view.find('[data-slot="scroll-indicator"]').exists()).toBe(false)
})
