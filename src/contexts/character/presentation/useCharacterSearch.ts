import { t } from '@/shared/i18n'
import { createLatest } from '@/shared/lib/latest'
import { errorMessage } from '@/shared/lib/errorMessage'
import { readStored, writeStored } from '@/shared/lib/storage'
import { ref, shallowRef, watch } from 'vue'
import { getContainer } from '@/app/container'
import { REGIONS, type CharacterSummary, type Region, type Server } from '../domain/Character'
import { characterKey } from '../domain/CharacterDirectory'

const REGION_KEY = 'abyss-raider:region'

function savedRegion(): Region {
  const value = readStored(REGION_KEY)
  return value && (REGIONS as readonly string[]).includes(value) ? (value as Region) : 'eu'
}

/** Estado da busca de personagens: região (lembrada), servidores, termo e resultados. */
export function useCharacterSearch() {
  const { characterDirectory: directory, characterRepository: repository } = getContainer()

  const region = ref<Region>(savedRegion())
  const serverId = ref<number | null>(null)
  const name = ref('')

  const servers = shallowRef<Server[]>([])
  const results = shallowRef<CharacterSummary[]>([])
  const searching = ref(false)
  const searched = ref(false)
  const error = ref<string | null>(null)
  /** Dono (id da conta) de cada resultado que já está vinculado, por chave região:servidor:id. */
  const owners = shallowRef(new Map<string, string>())

  async function loadServers(r: Region) {
    try {
      const list = await directory.servers(r)
      if (region.value === r) servers.value = list
    } catch {
      servers.value = [] // a busca funciona sem a lista; é só um filtro opcional
    }
  }

  watch(
    region,
    (r) => {
      writeStored(REGION_KEY, r)
      serverId.value = null
      servers.value = []
      void loadServers(r)
    },
    { immediate: true },
  )

  const seq = createLatest()
  async function search() {
    const term = name.value.trim()
    if (term.length < 2) {
      error.value = t('character.search.minLength')
      return
    }
    const current = seq.begin()
    searching.value = true
    error.value = null
    try {
      const found = await directory.search({
        region: region.value,
        name: term,
        ...(serverId.value ? { serverId: serverId.value } : {}),
      })
      if (!current()) return
      // A busca é aproximada: nomes exatos primeiro, depois maior nível.
      const exact = term.toLowerCase()
      results.value = [...found].sort(
        (a, b) =>
          Number(b.name.toLowerCase() === exact) - Number(a.name.toLowerCase() === exact) || b.level - a.level,
      )
      searched.value = true
      await loadOwners(current)
    } catch (e) {
      if (!current()) return
      error.value = errorMessage(e)
      results.value = []
    } finally {
      if (current()) searching.value = false
    }
  }

  async function loadOwners(current: () => boolean) {
    try {
      const found = await repository.findOwners(
        results.value.map((r) => ({ region: r.region, serverId: r.serverId, id: r.id })),
      )
      if (!current()) return
      owners.value = new Map(found.map((o) => [characterKey(o), o.ownerId]))
    } catch {
      if (!current()) return // falha de uma busca antiga não apaga os donos da atual
      owners.value = new Map() // sem a informação, o banco ainda bloqueia o vínculo duplicado
    }
  }

  /** Conta dona do personagem, ou null se ninguém vinculou. */
  function ownerOf(c: CharacterSummary): string | null {
    return owners.value.get(characterKey(c)) ?? null
  }

  return { region, serverId, name, servers, results, searching, searched, error, search, ownerOf }
}
