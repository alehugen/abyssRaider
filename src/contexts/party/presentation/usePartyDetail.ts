import { errorMessage } from '@/shared/lib/errorMessage'
import { createLatest } from '@/shared/lib/latest'
import { computed, ref, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import { getContainer } from '@/app/container'
import { useAuthStore } from '@/contexts/identity/presentation/useAuthStore'
import { acceptedMembers, invitedMembers, pendingMembers, type PartyDetails } from '../domain/Party'
import { useRefreshOnResume } from '@/shared/presentation/useRefreshOnResume'
import { usePartiesStore } from './usePartiesStore'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Estado e ações da página de uma party. Cada ação recarrega a party inteira (simples e consistente). */
export function usePartyDetail(partyId: MaybeRefOrGetter<string>) {
  const repo = getContainer().partyRepository
  const auth = useAuthStore()
  const parties = usePartiesStore()

  const details = shallowRef<PartyDetails | null>(null)
  const loading = ref(true)
  const notFound = ref(false)
  const error = ref<string | null>(null)
  /** Id do item com ação em andamento (membro, aplicação ou 'join'/'party'). */
  const busy = ref<string | null>(null)

  const userId = computed(() => auth.user?.id ?? null)
  const isLeader = computed(() => details.value?.party.leaderId === userId.value)
  /** Finalizada: só histórico (nada de pedidos, convites, formação ou agenda). */
  const finished = computed(() => !!details.value?.party.finishedAt)
  /** Líder de uma party ainda ativa: pode gerenciar. */
  const canManage = computed(() => isLeader.value && !finished.value)
  const members = computed(() => details.value?.members ?? [])
  const accepted = computed(() => acceptedMembers(members.value))
  const pending = computed(() => pendingMembers(members.value))
  const invited = computed(() => invitedMembers(members.value))
  /**
   * Participação do usuário logado. A conta tem uma ativa por party, mas pode ter personagens
   * recusados antes: a ativa vale; sem ela, a recusada (para pedir de novo).
   */
  const myMembership = computed(() => {
    const mine = members.value.filter((m) => m.linked.ownerId === userId.value)
    return mine.find((m) => m.status !== 'declined') ?? mine[0] ?? null
  })

  /** Party exibida; trocou (ex.: veio de uma notificação) = começa do zero. */
  let shownId: string | null = null
  /** Só a resposta mais recente vale (uma lenta de outra party não sobrescreve). */
  const seq = createLatest()

  async function load() {
    const id = toValue(partyId)
    const mine = seq.begin()
    if (id !== shownId) {
      shownId = id
      details.value = null
      notFound.value = false
      loading.value = true
    }
    error.value = null
    try {
      const found = UUID.test(id) ? await repo.get(id) : null
      if (!mine()) return
      details.value = found
      notFound.value = !found
    } catch (e) {
      if (mine()) error.value = errorMessage(e)
    } finally {
      if (mine()) loading.value = false
    }
  }

  /**
   * Uma ação por vez na página (os botões ficam desativados enquanto `busy`). Depois da
   * ação, certa ou errada, recarrega: um erro costuma significar que a party mudou (você
   * foi removido, ela foi finalizada) e a tela precisa mostrar o estado real.
   */
  async function run(key: string, action: () => Promise<void>, reload = true): Promise<boolean> {
    if (busy.value) return false
    busy.value = key
    error.value = null
    try {
      await action()
      parties.invalidate()
      if (reload) await load()
      return true
    } catch (e) {
      const message = errorMessage(e)
      await load()
      error.value = message
      return false
    } finally {
      busy.value = null
    }
  }

  // Voltou para o app (ou a rede voltou): pedidos, convites e saídas de outras pessoas aparecem.
  useRefreshOnResume(() => {
    if (!busy.value && details.value) void load()
  })

  const id = () => toValue(partyId)

  return {
    details,
    loading,
    notFound,
    error,
    busy,
    isLeader,
    finished,
    canManage,
    accepted,
    pending,
    invited,
    myMembership,
    load,
    requestJoin: (characterLinkId: string) =>
      run('join', () => repo.requestJoin(id(), characterLinkId)),
    accept: (memberId: string) => run(memberId, () => repo.decide(memberId, 'accepted')),
    decline: (memberId: string) => run(memberId, () => repo.decide(memberId, 'declined')),
    removeMember: (memberId: string) => run(memberId, () => repo.removeMember(memberId)),
    acceptInvite: (memberId: string) => run(memberId, () => repo.acceptInvite(memberId)),
    rename: (name: string) => run('rename', () => repo.rename(id(), name)),
    // Sem recarregar: a página sai logo depois (recarregar piscava "party não encontrada").
    removeParty: () => run('party', () => repo.remove(id()), false),
    finishParty: () => run('party', () => repo.finish(id())),
    setLayout: (layout: ReadonlyArray<{ memberId: string; slot: number }>) =>
      run('layout', () => repo.setLayout(id(), layout)),
  }
}
