import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import EditRaidDialog from './EditRaidDialog.vue'

// 15/01/2030 22:00 em Brasília
const event = { id: 'e1', startsAt: new Date('2030-01-16T01:00:00Z'), note: 'levar poções' }

let wrapper: VueWrapper | null = null

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

async function openDialog() {
  wrapper = mount(EditRaidDialog, { props: { event }, attachTo: document.body })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  return wrapper
}

const when = () => document.querySelector<HTMLInputElement>('#edit-raid-when')!
const note = () => document.querySelector<HTMLInputElement>('#edit-raid-note')!
const submitButton = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')!

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

async function submit() {
  document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
}

const saved = () => wrapper!.emitted<[Date, string | null]>('save')?.[0]

describe('EditRaidDialog', () => {
  it('abre com o horário (Brasília) e o recado da raid', async () => {
    await openDialog()
    expect(when().value).toBe('2030-01-15T22:00')
    expect(note().value).toBe('levar poções')
  })

  it('sem mudança não salva', async () => {
    await openDialog()
    expect(submitButton().disabled).toBe(true)
  })

  it('salva o horário novo e o recado (vazio vira sem recado)', async () => {
    await openDialog()
    await type(when(), '2030-01-16T20:30')
    await type(note(), '  ')
    await submit()
    expect(saved()).toEqual([new Date('2030-01-16T23:30:00Z'), null])
  })

  it('não salva horário no passado', async () => {
    await openDialog()
    await type(when(), '2020-01-15T22:30')
    expect(submitButton().disabled).toBe(true)
    expect(document.body.textContent).toContain('Esse horário já passou.')
    await submit()
    expect(saved()).toBeUndefined()
  })
})
