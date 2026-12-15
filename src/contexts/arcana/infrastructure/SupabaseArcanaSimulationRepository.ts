import type { SupabaseClient } from '@supabase/supabase-js'
import { DomainError } from '@/shared/domain/DomainError'
import type {
  ArcanaSimulation,
  ArcanaSimulationRepository,
  SimulationDraft,
  SimulationSetup,
} from '../domain/ArcanaSimulation'

interface Row {
  id: string
  name: string
  class_name: string
  setup: Partial<SimulationSetup> | null
  updated_at: string
}

const COLUMNS = 'id, name, class_name, setup, updated_at'

function toSimulation(r: Row): ArcanaSimulation {
  const s = r.setup ?? {}
  return {
    id: r.id,
    name: r.name,
    className: r.class_name,
    setup: {
      enchant: typeof s.enchant === 'number' ? s.enchant : 0,
      targets: Object.fromEntries(Object.entries(s.targets ?? {}).map(([id, level]) => [Number(id), Number(level)])),
      series: { ...(s.series ?? {}) },
    },
    updatedAt: r.updated_at,
  }
}

const toRow = (d: SimulationDraft) => ({ name: d.name, class_name: d.className, setup: d.setup })

function rethrow(error: { code?: string; message: string }): never {
  if (error.code === 'P0001') throw new DomainError('arcana.rule', error.message)
  throw error
}

export class SupabaseArcanaSimulationRepository implements ArcanaSimulationRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  /** O RLS já limita às da conta logada. */
  async list(): Promise<ArcanaSimulation[]> {
    const { data, error } = await this.client.from('arcana_simulations').select(COLUMNS).order('updated_at', { ascending: false })
    if (error) rethrow(error)
    return (data as Row[]).map(toSimulation)
  }

  async get(id: string): Promise<ArcanaSimulation | null> {
    const { data, error } = await this.client.from('arcana_simulations').select(COLUMNS).eq('id', id).maybeSingle()
    if (error) rethrow(error)
    return data ? toSimulation(data as Row) : null
  }

  async create(draft: SimulationDraft): Promise<ArcanaSimulation> {
    const { data, error } = await this.client.from('arcana_simulations').insert(toRow(draft)).select(COLUMNS).single()
    if (error) rethrow(error)
    return toSimulation(data as Row)
  }

  async update(id: string, draft: SimulationDraft): Promise<ArcanaSimulation> {
    const { data, error } = await this.client
      .from('arcana_simulations')
      .update(toRow(draft))
      .eq('id', id)
      .select(COLUMNS)
      .single()
    // Nenhuma linha: foi excluída (em outra aba) ou não é desta conta.
    if (error?.code === 'PGRST116') throw new DomainError('arcana.not_found', 'Esta simulação não existe mais. Use "Salvar como nova".')
    if (error) rethrow(error)
    return toSimulation(data as Row)
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.client.from('arcana_simulations').delete().eq('id', id)
    if (error) rethrow(error)
  }
}
