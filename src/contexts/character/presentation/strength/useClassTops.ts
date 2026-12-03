import { computed, ref, shallowRef, watch } from 'vue'
import { getContainer } from '@/app/container'
import { currentLocale, t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { normalizeClassName, type Character } from '../../domain/Character'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import { pickCohort, TOP_RANK_SIZE, typicalBuild, type Cohort, type Guide, type TopBuild } from '../../domain/ClassTop'
import type { DaevanionBoard } from '../../domain/DaevanionBoard'
import { loadBoards, loadBuild } from '../inspect/buildCache'
import { characterKey } from '../useCharactersStore'

/**
 * Os tops da classe do personagem e a build a seguir: a mais comum entre todos (popular)
 * ou entre os 3 primeiros. `source` nulo = não usar os tops.
 */
export function useClassTops(source: () => Character | null | undefined, guide: () => Guide) {
  const all = shallowRef<Cohort | null>(null)
  const builds = shallowRef<ReadonlyMap<number, TopBuild>>(new Map())
  /** Tabuleiros inteiros (posição e efeito dos nós), lidos do primeiro colocado. */
  const boards = shallowRef<Array<DaevanionBoard & { name: string }>>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  let seq = 0
  async function load() {
    const current = ++seq
    const me = source()
    all.value = null
    builds.value = new Map()
    boards.value = []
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
      const [found, layout] = await Promise.all([
        repository.builds(chosen.tops.map((x) => x.topId)),
        // Sem eles, só não aparece o tabuleiro que o personagem ainda não liberou.
        loadLayout(chosen.tops[0]!.character).catch(() => []),
      ])
      if (current !== seq) return
      builds.value = found
      boards.value = layout
      all.value = { ...chosen, tops: chosen.tops.filter((x) => found.has(x.topId)) }
    } catch (e) {
      if (current === seq) error.value = errorMessage(e)
    } finally {
      if (current === seq) loading.value = false
    }
  }

  watch(
    () => {
      const me = source()
      return me ? `${currentLocale()}:${characterKey(me)}` : null
    },
    load,
    { immediate: true },
  )

  const cohort = computed<Cohort | null>(() => {
    if (!all.value) return null
    return guide() === 'top3' ? { ...all.value, tops: all.value.tops.slice(0, TOP_RANK_SIZE) } : all.value
  })
  const typical = computed(() =>
    cohort.value?.tops.length
      ? typicalBuild(cohort.value.tops.map(({ topId }) => ({ topId, build: builds.value.get(topId)! })))
      : null,
  )

  const people = computed(() => new Map(cohort.value?.tops.map((x) => [x.topId, x.character])))
  /** Um dos tops que usa a peça típica do espaço: os atributos mostrados são os dele. */
  function ownerOf(slotName: string): CharacterRef | undefined {
    return people.value.get(typical.value?.wearers.get(slotName)?.topId ?? -1)
  }

  return { cohort, typical, boards, loading, error, ownerOf }
}

async function loadLayout(top: Character): Promise<Array<DaevanionBoard & { name: string }>> {
  const build = await loadBuild(top)
  const names = new Map(build?.daevanion.map((b) => [b.id, b.name]))
  return (await loadBoards(top, [...names.keys()])).map((b) => ({ ...b, name: names.get(b.id) ?? '' }))
}
