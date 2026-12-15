import { describe, expect, it, vi } from 'vitest'
import type { ArcanaSimulation, ArcanaSimulationRepository, SimulationDraft } from '../domain/ArcanaSimulation'
import { saveSimulation } from './saveSimulation'

const draft: SimulationDraft = { name: ' Meu PvE ', className: 'Cleric', setup: { enchant: 5, targets: { 1: 4, 2: 0 }, series: {} } }
const saved: ArcanaSimulation = { id: 's1', updatedAt: '2026-12-15T12:00:00Z', ...draft, name: 'Meu PvE' }

function repo(): ArcanaSimulationRepository {
  return {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn().mockResolvedValue(saved),
    update: vi.fn().mockResolvedValue(saved),
    remove: vi.fn(),
  }
}

describe('saveSimulation', () => {
  it('sem id cria uma simulação nova, já validada', async () => {
    const r = repo()
    await expect(saveSimulation(r, null, draft)).resolves.toBe(saved)
    expect(r.create).toHaveBeenCalledWith({ name: 'Meu PvE', className: 'Cleric', setup: { enchant: 5, targets: { 1: 4 }, series: {} } })
    expect(r.update).not.toHaveBeenCalled()
  })

  it('com id atualiza a existente', async () => {
    const r = repo()
    await saveSimulation(r, 's1', draft)
    expect(r.update).toHaveBeenCalledWith('s1', expect.objectContaining({ name: 'Meu PvE' }))
    expect(r.create).not.toHaveBeenCalled()
  })

  it('não chega no banco com nome vazio', async () => {
    const r = repo()
    await expect(saveSimulation(r, null, { ...draft, name: '' })).rejects.toThrow('Dê um nome à simulação.')
    expect(r.create).not.toHaveBeenCalled()
  })
})
