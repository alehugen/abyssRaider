import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import type { RaidLog } from '../../domain/RaidLog'
import RaidLogsDialog from './RaidLogsDialog.vue'

const URL_ = 'https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247'
const LOG: RaidLog = {
  id: 'l1',
  partyId: 'p1',
  partyName: 'PT',
  url: URL_,
  createdBy: 'leader',
  authorName: 'Lider',
  createdAt: '2026-12-19T01:00:00Z',
  bossName: null,
}

let wrapper: VueWrapper | null = null
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

async function open(me: string, logs: RaidLog[] = [LOG]) {
  const repo = {
    ...getContainer().raidLogRepository,
    listForParty: vi.fn(async () => logs),
    add: vi.fn(async () => 'l2'),
  }
  overrideContainer({ raidLogRepository: repo })
  useAuthStore().user = { id: me } as never
  wrapper = mount(RaidLogsDialog, {
    props: { partyId: 'p1', leaderId: 'leader', groups: [['c1']] },
    slots: { default: '<button id="open">Logs</button>' },
    attachTo: document.body,
  })
  await wrapper.get('#open').trigger('click')
  await flushPromises()
  return repo
}

const text = () => document.body.textContent ?? ''

describe('RaidLogsDialog', () => {
  it('líder cola o link, adiciona e a lista recarrega', async () => {
    const repo = await open('leader', [])
    expect(text()).toContain('cole aqui o link')
    const input = document.querySelector<HTMLInputElement>('#raid-log-url')!
    input.value = `  ${URL_} `
    input.dispatchEvent(new Event('input'))
    await flushPromises() // o Input avisa o v-model num watcher
    input.form!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(repo.add).toHaveBeenCalledWith('p1', URL_)
    expect(repo.listForParty).toHaveBeenCalledTimes(2)
    expect(text()).toContain('Log adicionado.')
    expect(input.value).toBe('')
  })

  it('link inválido avisa no campo', async () => {
    const repo = await open('leader', [])
    const input = document.querySelector<HTMLInputElement>('#raid-log-url')!
    input.value = 'questlog.gg/x'
    input.dispatchEvent(new Event('input'))
    await flushPromises() // o Input avisa o v-model num watcher
    input.form!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(repo.add).not.toHaveBeenCalled()
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('https://')
  })

  it('membro só vê a lista: sem campo, sem excluir, sem avisar', async () => {
    await open('member')
    expect(document.querySelector('#raid-log-url')).toBeNull()
    expect(text()).toContain('Log no questlog.gg')
    expect(text()).toContain('Ver no questlog.gg')
    expect(text()).not.toContain('Avisar no Discord')
    expect(document.querySelector('[aria-label="Excluir"]')).toBeNull()
  })

  it('líder vê excluir e avisar no Discord em cada log', async () => {
    await open('leader')
    expect(text()).toContain('Avisar no Discord')
    expect(document.querySelector('[aria-label="Excluir"]')).not.toBeNull()
  })
})
