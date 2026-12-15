import { DomainError } from '@/shared/domain/DomainError'

/**
 * Simulação salva: a classe, a carta que se quer montar e o nível pedido em cada skill.
 * O plano das cartas não fica guardado; ele é recalculado com os dados do momento.
 */
export interface SimulationSetup {
  /** Encantamento da carta que se quer montar (o máximo depende da raridade). */
  enchant: number
  /** Nível pedido por skill, pelo id da skill no jogo. */
  targets: Record<number, number>
  /** Conjunto escolhido em cada espaço ("Arcana1" -> id do conjunto). */
  series: Record<string, string>
}

export interface SimulationDraft {
  name: string
  className: string
  setup: SimulationSetup
}

export interface ArcanaSimulation extends SimulationDraft {
  id: string
  updatedAt: string
}

export interface ArcanaSimulationRepository {
  /** As da conta logada, da editada por último para a mais antiga. */
  list(): Promise<ArcanaSimulation[]>
  get(id: string): Promise<ArcanaSimulation | null>
  create(draft: SimulationDraft): Promise<ArcanaSimulation>
  update(id: string, draft: SimulationDraft): Promise<ArcanaSimulation>
  remove(id: string): Promise<void>
}

export const NAME_MAX = 60
/** Folga para metas e encantamento: o jogo define os limites reais, aqui só barra lixo. */
const LEVEL_MAX = 99
const ENCHANT_MAX = 20

const isCount = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max

/** Confere e limpa antes de salvar. */
export function prepareDraft(draft: SimulationDraft): SimulationDraft {
  const name = draft.name.trim()
  if (!name) throw new DomainError('arcana.name_required', 'Dê um nome à simulação.')
  if (name.length > NAME_MAX) throw new DomainError('arcana.name_too_long', `O nome da simulação pode ter até ${NAME_MAX} caracteres.`)
  if (!draft.className.trim()) throw new DomainError('arcana.class_required', 'Escolha a classe da simulação.')

  const targets = Object.fromEntries(
    Object.entries(draft.setup.targets).filter(([id, level]) => Number(id) > 0 && Number.isInteger(Number(id)) && isCount(level, LEVEL_MAX) && level > 0),
  )
  const series = Object.fromEntries(Object.entries(draft.setup.series).filter(([, id]) => typeof id === 'string' && id))
  const enchant = isCount(draft.setup.enchant, ENCHANT_MAX) ? draft.setup.enchant : 0
  return { name, className: draft.className, setup: { enchant, targets, series } }
}

const COPY_SUFFIX = ' (cópia)'

export function copyName(name: string): string {
  return name.slice(0, NAME_MAX - COPY_SUFFIX.length) + COPY_SUFFIX
}
