import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import type { PartyMember } from '@/contexts/party/domain/Party'
import PartySchedule from './PartySchedule.vue'

const member = (id: string) => ({ id, linked: { character: { name: id } } }) as unknown as PartyMember

it('recarrega a agenda quando os membros mudam ou a party é finalizada (o banco apagou raids e presenças)', async () => {
  setActivePinia(createPinia())
  const listForParty = vi.fn().mockResolvedValue([])
  overrideContainer({ raidEventRepository: { ...getContainer().raidEventRepository, listForParty } })
  const wrapper = mount(PartySchedule, {
    props: { partyId: 'p1', members: [member('a'), member('b')], isLeader: true, myMemberId: 'a' },
    global: { stubs: { RecurrenceDialog: true, ScheduleRaidDialog: true } },
  })
  await flushPromises()
  expect(listForParty).toHaveBeenCalledTimes(1)

  // Mesmos membros (a página recarregou a party): não consulta de novo.
  await wrapper.setProps({ members: [member('a'), member('b')] })
  await flushPromises()
  expect(listForParty).toHaveBeenCalledTimes(1)

  await wrapper.setProps({ members: [member('a')] }) // b saiu: as presenças dele foram apagadas
  await flushPromises()
  expect(listForParty).toHaveBeenCalledTimes(2)

  await wrapper.setProps({ isLeader: false }) // finalizada: raids futuras canceladas
  await flushPromises()
  expect(listForParty).toHaveBeenCalledTimes(3)
})
