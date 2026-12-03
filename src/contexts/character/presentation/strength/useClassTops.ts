import { computed, ref, shallowRef, watch } from 'vue'
import { getContainer } from '@/app/container'
import { t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { normalizeClassName, type Character } from '../../domain/Character'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import { pickCohort, typicalBuild, type Cohort, type TypicalBuild } from '../../domain/ClassTop'
import { characterKey } from '../useCharactersStore'

/** Os tops da classe do personagem e a build típica deles. `source` nulo = não comparar com tops. */
export function useClassTops(source: () => Character | null | undefined) {
  const cohort = shallowRef<Cohort | null>(null)
  const typical = shallowRef<TypicalBuild | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let seq = 0
  async function load() {
    const current = ++seq
    const me = source()
    cohort.value = null
    typical.value = null
    error.value = null
    loading.value = !!me
    if (!me) return
    const className = normalizeClassName(me.className)
    try {
      const repository = getContainer().classTopsRepository
      const chosen = pickCohort(await repository.list(className), me.region, me.id)
      if (current !== seq) return
      if (!chosen) {
        error.value = t('character.strength.tops.few', { className })
        return
      }
      const builds = await repository.builds(chosen.tops.map((x) => x.topId))
      if (current !== seq) return
      cohort.value = chosen
      typical.value = typicalBuild(
        chosen.tops.flatMap(({ topId }) => {
          const build = builds.get(topId)
          return build ? [{ topId, build }] : []
        }),
      )
    } catch (e) {
      if (current === seq) error.value = errorMessage(e)
    } finally {
      if (current === seq) loading.value = false
    }
  }

  watch(
    () => {
      const me = source()
      return me ? characterKey(me) : null
    },
    load,
    { immediate: true },
  )

  const people = computed(() => new Map(cohort.value?.tops.map((x) => [x.topId, x.character])))
  /** Um dos tops que usa a peça típica do espaço: os atributos mostrados são os dele. */
  function ownerOf(slotName: string): CharacterRef | undefined {
    return people.value.get(typical.value?.wearers.get(slotName)?.topId ?? -1)
  }

  return { cohort, typical, loading, error, ownerOf }
}
