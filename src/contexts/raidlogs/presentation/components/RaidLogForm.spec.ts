import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RaidLog } from '../../domain/RaidLog'
import RaidLogForm from './RaidLogForm.vue'

const bosses = [{ id: 'ludra-rahu', sanctuaryId: 'ludra', name: 'Isolation Specialist Rahu' }]
const members = [
  { characterId: 'c1', name: 'Ana', className: 'Cleric' },
  { characterId: 'c2', name: 'Bia', className: 'Sorcerer' },
]
const log: RaidLog = {
  id: 'l1',
  partyId: 'p1',
  partyName: 'PT',
  bossId: 'ludra-rahu',
  bossName: 'Isolation Specialist Rahu',
  bossOrder: 20,
  difficulty: 'hard',
  foughtAt: '2026-12-01T00:30:00Z',
  durationSeconds: 272,
  url: null,
  imagePath: 'p1/a.webp',
  note: null,
  createdBy: 'u1',
  authorName: 'Ana',
  entries: [
    { characterId: 'c1', ownerId: 'u1', name: 'Ana', className: 'Cleric', dps: 150000 },
    // Saiu da party depois da luta: continua no log.
    { characterId: 'c9', ownerId: 'u9', name: 'Caio', className: 'Ranger', dps: null },
  ],
}

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

const mountForm = (props: Partial<InstanceType<typeof RaidLogForm>['$props']> = {}) =>
  (wrapper = mount(RaidLogForm, {
    props: { bosses, members, sanctuaryName: 'Ludra', save: vi.fn(async () => {}), ...props },
    global: { stubs: { ClassIcon: true } },
  }))

const checkboxes = () => wrapper!.findAll<HTMLInputElement>('input[type="checkbox"]')
const submitButton = () => wrapper!.get<HTMLButtonElement>('button[type="submit"]')

describe('RaidLogForm', () => {
  it('log novo: os membros vêm marcados e falta chefe e anexo', () => {
    mountForm()
    expect(checkboxes().map((c) => c.element.checked)).toEqual([true, true])
    expect(submitButton().element.disabled).toBe(true)
  })

  it('editando: marca quem estava no log (inclusive quem saiu) e grava com o DPS digitado', async () => {
    const save = vi.fn(async () => {})
    mountForm({ log, save })

    expect(wrapper!.text()).toContain('Caio')
    expect(checkboxes().map((c) => c.element.checked)).toEqual([true, false, true])
    expect(wrapper!.get<HTMLInputElement>('#log-duration').element.value).toBe('4:32')

    await wrapper!.get('input[aria-label="DPS de Caio"]').setValue('98.500')
    await wrapper!.get('form').trigger('submit')
    await flushPromises()

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'l1',
        newImage: null,
        previousImagePath: 'p1/a.webp',
        draft: expect.objectContaining({
          bossId: 'ludra-rahu',
          difficulty: 'hard',
          durationSeconds: 272,
          imagePath: 'p1/a.webp',
          entries: [
            { characterId: 'c1', dps: 150000 },
            { characterId: 'c9', dps: 98500 },
          ],
        }),
      }),
    )
    expect(wrapper!.emitted('done')).toBeTruthy()
  })

  it('sem link e sem print não deixa salvar', async () => {
    mountForm({ log })
    expect(submitButton().element.disabled).toBe(false)
    await wrapper!.findAll('button').find((b) => b.text().includes('Tirar o print'))!.trigger('click')
    expect(submitButton().element.disabled).toBe(true)
    await wrapper!.get('#log-url').setValue('https://shugo.gg/log/1')
    expect(submitButton().element.disabled).toBe(false)
  })

  it('DPS ou tempo inválido bloqueia', async () => {
    mountForm({ log })
    await wrapper!.get('#log-duration').setValue('4:99')
    expect(submitButton().element.disabled).toBe(true)
    expect(wrapper!.text()).toContain('Use minutos:segundos')
  })

  it('erro ao salvar aparece no formulário', async () => {
    const save = vi.fn(async () => Promise.reject({ code: 'P0001', message: 'Limite de 40 logs por dia na party.' }))
    mountForm({ log, save })
    await wrapper!.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper!.get('[role="alert"]').text()).toBe('Limite de 40 logs por dia na party.')
    expect(wrapper!.emitted('done')).toBeFalsy()
  })
})
