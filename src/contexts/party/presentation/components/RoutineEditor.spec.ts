import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { WEEKDAYS, type RoutineSlot } from '../../domain/RaidRoutine'
import RoutineEditor from './RoutineEditor.vue'

it('marcar outro dia com um horário apagado não some com o dia (e o novo ganha um horário válido)', async () => {
  const wrapper = mount(RoutineEditor, { props: { modelValue: [{ day: 1, time: '' }] as RoutineSlot[] } })
  await wrapper.get(`[aria-label="${WEEKDAYS[3]!.long}"]`).trigger('click')
  const emitted = wrapper.emitted<[RoutineSlot[]]>('update:modelValue')!.at(-1)![0]
  expect(emitted).toEqual([
    { day: 1, time: '' },
    { day: 3, time: '21:00' },
  ])
})
