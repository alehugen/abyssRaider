import { ref, shallowRef, watch } from 'vue'
import { createLatest } from '@/shared/lib/latest'
import { currentLocale } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import type { CharacterBuild, GearDetail } from '../../domain/CharacterBuild'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { DaevanionBoard } from '../../domain/DaevanionBoard'
import { characterKey } from '../../domain/CharacterDirectory'
import { loadBoards, loadBuild, loadGear } from '../inspect/buildCache'

/** Build completa de um personagem: equipamento, detalhe de cada peça e tabuleiros. */
export function useAnalysis(source: () => CharacterRef | null | undefined) {
  const build = shallowRef<CharacterBuild | null>(null)
  const details = shallowRef<ReadonlyMap<string, GearDetail>>(new Map())
  const boards = shallowRef<DaevanionBoard[]>([])
  const loading = ref(false)
  /** Peças já analisadas / total (o detalhe de cada peça é uma consulta). */
  const progress = ref({ done: 0, total: 0 })
  const failedGear = ref(0)
  const boardsFailed = ref(false)
  const error = ref<string | null>(null)
  const missing = ref(false)

  const seq = createLatest()
  async function load() {
    const isLatest = seq.begin()
    const target = source()
    build.value = null
    details.value = new Map()
    boards.value = []
    progress.value = { done: 0, total: 0 }
    failedGear.value = 0
    boardsFailed.value = false
    error.value = null
    missing.value = false
    loading.value = !!target
    if (!target) return
    try {
      const found = await loadBuild(target)
      if (!isLatest()) return
      missing.value = !found
      if (!found) return

      const map = new Map<string, GearDetail>()
      const queue = [...found.equipment]
      let failed = 0
      progress.value = { done: 0, total: queue.length }
      const [loadedBoards] = await Promise.all([
        loadBoards(target, found.daevanion.map((b) => b.id)).catch(() => null),
        // Poucas consultas por vez: a API do jogo não gosta de rajadas.
        ...Array.from({ length: 5 }, async () => {
          for (let g = queue.shift(); g && isLatest(); g = queue.shift()) {
            try {
              map.set(g.slotName, await loadGear(target, g))
            } catch {
              failed++
            }
            if (isLatest()) progress.value = { ...progress.value, done: progress.value.done + 1 }
          }
        }),
      ])
      if (!isLatest()) return
      build.value = found
      details.value = map
      failedGear.value = failed
      boards.value = loadedBoards ?? []
      boardsFailed.value = !loadedBoards
    } catch (e) {
      if (isLatest()) error.value = errorMessage(e)
    } finally {
      if (isLatest()) loading.value = false
    }
  }

  watch(
    () => {
      const target = source()
      return target ? `${currentLocale()}:${characterKey(target)}` : null
    },
    load,
    { immediate: true },
  )

  return { build, details, boards, loading, progress, failedGear, boardsFailed, error, missing, load }
}
