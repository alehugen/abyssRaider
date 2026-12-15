import { prepareDraft, type ArcanaSimulation, type ArcanaSimulationRepository, type SimulationDraft } from '../domain/ArcanaSimulation'

/** Cria (sem id) ou atualiza uma simulação, sempre validada antes de ir ao banco. */
export async function saveSimulation(
  repository: ArcanaSimulationRepository,
  id: string | null,
  draft: SimulationDraft,
): Promise<ArcanaSimulation> {
  const clean = prepareDraft(draft)
  return id ? repository.update(id, clean) : repository.create(clean)
}
