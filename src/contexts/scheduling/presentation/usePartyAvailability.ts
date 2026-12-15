import { computed, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { createLatest } from '@/shared/lib/latest'
import { getContainer } from '@/app/container'
import type { PartyMember } from '@/contexts/party/domain/Party'
import { errorMessage } from '@/shared/lib/errorMessage'
import { bestSlots, type Slot, type TimeWindow } from '../domain/Availability'

/** Sugestão de horário não exige duração mínima: quem decide é o líder, vendo a duração. */
const ANY_LENGTH = 1

export interface MemberSlot extends Slot {
  /** Membros (com disponibilidade) que estão fora dessa faixa. */
  out: PartyMember[]
}

/**
 * Disponibilidade dos membros de uma party, carregada uma vez e usada pelo
 * "melhor horário" e pelas sugestões do agendamento.
 */
export function usePartyAvailability(
  members: MaybeRefOrGetter<readonly PartyMember[]>,
  /** Só consulta quando vai aparecer (líder ou membro de party ativa). */
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const byOwner = shallowRef<Map<string, TimeWindow[]>>(new Map())
  const loaded = shallowRef(false)
  const error = shallowRef<string | null>(null)

  const list = computed(() => toValue(members))
  const ownerIds = computed(() => [...new Set(list.value.map((m) => m.linked.ownerId))].sort())
  /** Só a consulta mais recente vale (aceitar/remover membro em sequência). */
  const seq = createLatest()

  watch(
    () => (toValue(enabled) ? ownerIds.value.join(',') : null),
    async (key) => {
      const isLatest = seq.begin()
      error.value = null
      if (key === null) return
      try {
        const result = await getContainer().availabilityRepository.listByOwners(ownerIds.value)
        if (!isLatest()) return
        byOwner.value = result
        loaded.value = true
      } catch (e) {
        if (isLatest()) error.value = errorMessage(e)
      }
    },
    { immediate: true },
  )

  const windowsOf = (m: PartyMember) => byOwner.value.get(m.linked.ownerId) ?? []
  const withData = computed(() => list.value.filter((m) => windowsOf(m).length))
  const missing = computed(() => list.value.filter((m) => !windowsOf(m).length))

  const allWindows = computed(() => withData.value.map(windowsOf))

  /** Todos os horários em que todos (que informaram) podem, sem duração mínima; os mais longos primeiro. */
  const common = computed(() =>
    allWindows.value.length
      ? bestSlots(allWindows.value, { minMinutes: ANY_LENGTH, minPeople: allWindows.value.length, limit: Infinity })
      : [],
  )
  const everyoneFits = computed(() => common.value.length > 0)

  /** Os horários em comum; se não houver nenhum, os 3 que juntam mais gente. */
  const slots = computed<MemberSlot[]>(() =>
    (everyoneFits.value ? common.value : bestSlots(allWindows.value, { minMinutes: ANY_LENGTH, limit: 3 })).map((s) => {
      const free = new Set(s.people)
      return { ...s, out: withData.value.filter((_, i) => !free.has(i)) }
    }),
  )

  /** Melhor faixa de cada dia da semana (para agendar vários dias), as mais cheias primeiro. */
  const bestPerDay = computed<Slot[]>(() => {
    const all = bestSlots(allWindows.value, { minMinutes: ANY_LENGTH, limit: 200 })
    const seen = new Set<number>()
    return all.filter((s) => !seen.has(s.weekday) && seen.add(s.weekday)).slice(0, 5)
  })

  return { byOwner, loaded, error, withData, missing, everyoneFits, slots, bestPerDay, windowsOf }
}

export type PartyAvailability = ReturnType<typeof usePartyAvailability>
