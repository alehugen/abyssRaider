import { computed, ref, shallowRef, watch } from 'vue'
import { createLatest } from '@/shared/lib/latest'
import { getContainer } from '@/app/container'
import { currentLocale, t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { normalizeClassName, type Character } from '../../domain/Character'
import { pickCohort, TOP_RANK_SIZE, type Cohort, type Guide, type TopBuild } from '../../domain/ClassTop'
import { typicalBuild, withNames, type GuideBuild, type NamedBoard } from '../../domain/guideBuild'
import { loadBoards, loadBuild } from '../inspect/buildCache'
import { characterKey } from '../../domain/CharacterDirectory'

/**
 * Os tops da classe do personagem e a build a seguir: a mais comum entre todos (popular)
 * ou entre os 3 primeiros. `source` nulo = não usar os tops.
 */
export function useClassTops(source: () => Character | null | undefined, guide: () => Guide) {
  const all = shallowRef<Cohort | null>(null)
  const builds = shallowRef<ReadonlyMap<number, TopBuild>>(new Map())
  /** Tabuleiros inteiros (posição e efeito dos nós), lidos do primeiro colocado. */
  const boards = shallowRef<NamedBoard[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  const seq = createLatest()
  async function load() {
    const isLatest = seq.begin()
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
      if (!isLatest()) return
      if (!chosen) {
        error.value = t('character.strength.tops.few', { className })
        return
      }
      const [found, layout] = await Promise.all([
        repository.builds(chosen.tops.map((x) => x.topId)),
        // Sem eles, só não aparece o tabuleiro que o personagem ainda não liberou.
        loadLayout(chosen.tops[0]!.character).catch(() => []),
      ])
      if (!isLatest()) return
      builds.value = found
      boards.value = layout
      all.value = { ...chosen, tops: chosen.tops.filter((x) => found.has(x.topId)) }
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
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
  const build = computed<Omit<GuideBuild, 'name'> | null>(() => {
    const tops = cohort.value?.tops.map(({ topId, character }) => ({ character, build: builds.value.get(topId)! }))
    return tops?.length ? { ...typicalBuild(tops), boards: boards.value } : null
  })

  return { cohort, build, loading, error }
}

async function loadLayout(top: Character): Promise<NamedBoard[]> {
  const build = await loadBuild(top)
  return build ? withNames(await loadBoards(top, build.daevanion.map((b) => b.id)), build) : []
}
