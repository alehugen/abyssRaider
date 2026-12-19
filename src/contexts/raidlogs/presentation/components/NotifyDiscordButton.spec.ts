import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import type { RaidLog } from '../../domain/RaidLog'
import NotifyDiscordButton from './NotifyDiscordButton.vue'

vi.mock('@/shared/presentation/confirm/useConfirm', () => ({ confirm: vi.fn(async () => true) }))

const LOG = { id: 'l1', entries: [{}, {}, {}] } as unknown as RaidLog

function setup(notifyDiscord: (log: RaidLog, groups: string[][] | null) => Promise<number>) {
  overrideContainer({ raidLogRepository: { ...getContainer().raidLogRepository, notifyDiscord: vi.fn(notifyDiscord) } })
  return mount(NotifyDiscordButton, { props: { log: LOG, groups: [['c1'], ['c2']] } })
}

describe('NotifyDiscordButton', () => {
  it('avisa com a formação e diz quantos foram marcados', async () => {
    const wrapper = setup(async () => 3)
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(getContainer().raidLogRepository.notifyDiscord).toHaveBeenCalledWith(LOG, [['c1'], ['c2']])
    expect(wrapper.get('[role="status"]').text()).toBe('Avisado no Discord, 3 marcados.')
  })

  it('erro do banco aparece', async () => {
    const wrapper = setup(async () => Promise.reject({ code: 'P0001', message: 'O líder ainda não configurou os avisos no Discord desta party.' }))
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('não configurou')
  })
})
