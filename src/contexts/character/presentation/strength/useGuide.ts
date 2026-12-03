import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getContainer } from '@/app/container'
import { currentLocale, t } from '@/shared/i18n'
import { errorMessage } from '@/shared/lib/errorMessage'
import { normalizeClassName, REGIONS, type Character, type Region } from '../../domain/Character'
import type { CharacterRef } from '../../domain/CharacterDirectory'
import type { Guide } from '../../domain/ClassTop'
import { playerBuild, type GuideBuild } from '../../domain/guideBuild'
import { characterKey } from '../useCharactersStore'
import { useAnalysis } from './useAnalysis'
import { useClassTops } from './useClassTops'

export type GuideMode = Guide | 'player'

/** Inverso de characterKey: "região:servidor:id". */
function parseKey(value: unknown): CharacterRef | null {
  const [region, serverId, ...id] = typeof value === 'string' ? value.split(':') : []
  if (!(REGIONS as readonly string[]).includes(region ?? '') || !Number(serverId) || !id.length) return null
  return { region: region as Region, serverId: Number(serverId), id: id.join(':') }
}

/**
 * Qual build o personagem está seguindo, pela URL: sem `?vs=`, a popular da classe; `top3`;
 * ou a chave de um jogador. Jogador que não serve (outra classe, sumiu) volta para a popular.
 */
export function useGuide(me: () => Character | undefined) {
  const route = useRoute()
  const mode = computed<GuideMode>(() => (parseKey(route.query.vs) ? 'player' : route.query.vs === 'top3' ? 'top3' : 'popular'))

  const player = shallowRef<Character | null>(null)
  const playerLoading = ref(false)
  const playerError = ref<string | null>(null)
  let seq = 0
  async function loadPlayer() {
    const current = ++seq
    const mine = me()
    const target = mine ? parseKey(route.query.vs) : null
    player.value = null
    playerError.value = null
    playerLoading.value = !!target
    if (!mine || !target) return
    try {
      const found = await getContainer().characterDirectory.get(target)
      if (current !== seq) return
      const [theirs, ours] = [normalizeClassName(found?.className ?? ''), normalizeClassName(mine.className)]
      if (!found) playerError.value = t('character.strength.compare.notFound')
      else if (theirs !== ours) {
        playerError.value = t('character.strength.compare.wrongClass', { name: found.name, theirs, mine: ours })
      } else player.value = found
    } catch (e) {
      if (current === seq) playerError.value = errorMessage(e)
    } finally {
      if (current === seq) playerLoading.value = false
    }
  }
  watch(
    () => {
      const mine = me()
      return [route.query.vs, mine && characterKey(mine), currentLocale()].join()
    },
    loadPlayer,
    { immediate: true },
  )

  const playerAnalysis = useAnalysis(() => player.value)
  /** Guia de tops em uso; null = seguindo um jogador. */
  const guide = computed<Guide | null>(() => (mode.value !== 'player' ? mode.value : playerError.value ? 'popular' : null))
  const tops = useClassTops(
    () => (guide.value ? me() : null),
    () => guide.value ?? 'popular',
  )

  /** Só existe quando chegou inteira; até lá a página mostra apenas o personagem. */
  const build = computed<GuideBuild | null>(() => {
    if (guide.value) return tops.build.value && { name: t(`character.strength.guide.${guide.value}`), ...tops.build.value }
    const { build: theirs, details, boards } = playerAnalysis
    return player.value && theirs.value ? playerBuild(player.value, theirs.value, details.value, boards.value) : null
  })

  return { mode, guide, build, tops, player, playerLoading, playerError, playerAnalysis }
}
