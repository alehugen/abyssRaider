import { getContainer } from '@/app/container'
import { currentLocale } from '@/shared/i18n'
import type { CharacterBuild, Gear, GearDetail } from '../../domain/CharacterBuild'
import type { DaevanionBoard } from '../../domain/DaevanionBoard'
import type { CharacterRef } from '../../domain/CharacterDirectory'

/**
 * Cache em memória das consultas de build: abrir o mesmo personagem duas vezes
 * (ou o mesmo item) não bate de novo na API. Vale o mesmo tempo da CDN da Vercel
 * (5 min): depois disso, "Atualizar" e "tentar de novo" trazem o que mudou no jogo.
 * Erros não ficam no cache, para o "tentar de novo" funcionar.
 */
const TTL_MS = 5 * 60_000

type Entry<T> = { promise: Promise<T>; at: number }
const builds = new Map<string, Entry<CharacterBuild | null>>()
const gears = new Map<string, Entry<GearDetail>>()
const boards = new Map<string, Entry<DaevanionBoard[]>>()

/** Com o idioma: os textos do jogo mudam com ele. */
const refKey = (ref: CharacterRef) => `${currentLocale()}:${ref.region}:${ref.serverId}:${ref.id}`

function cached<T>(map: Map<string, Entry<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now()
  const hit = map.get(key)
  if (hit && now - hit.at < TTL_MS) return hit.promise
  const promise = load()
  const entry = { promise, at: now }
  map.set(key, entry)
  promise.catch(() => {
    if (map.get(key) === entry) map.delete(key)
  })
  return promise
}

export function loadBuild(ref: CharacterRef): Promise<CharacterBuild | null> {
  return cached(builds, refKey(ref), () => getContainer().characterDirectory.build(ref))
}

export function loadGear(ref: CharacterRef, gear: Gear): Promise<GearDetail> {
  const key = `${refKey(ref)}:${gear.slot}:${gear.itemId}:${gear.enchantLevel}`
  return cached(gears, key, () => getContainer().characterDirectory.gear(ref, gear))
}

export function loadBoards(ref: CharacterRef, boardIds: readonly number[]): Promise<DaevanionBoard[]> {
  if (!boardIds.length) return Promise.resolve([])
  // Com os tabuleiros pedidos: um recém-liberado é outra consulta.
  return cached(boards, `${refKey(ref)}:${boardIds.join(',')}`, () => getContainer().characterDirectory.boards(ref, boardIds))
}

const GRADE_CLASS: Record<string, string> = {
  Common: 'grade-common',
  Rare: 'grade-rare',
  Legend: 'grade-legend',
  Unique: 'grade-unique',
  Epic: 'grade-epic',
  Special: 'grade-special',
  Mythic: 'grade-mythic',
}

/** Classe CSS da raridade (define --grade e --grade-ink). */
export function gradeClass(grade: string): string {
  return GRADE_CLASS[grade] ?? 'grade-common'
}
