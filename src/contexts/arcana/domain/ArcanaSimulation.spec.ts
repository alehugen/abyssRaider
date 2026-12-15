import { describe, expect, it } from 'vitest'
import { DomainError } from '@/shared/domain/DomainError'
import { copyName, prepareDraft, type SimulationDraft } from './ArcanaSimulation'

const draft = (over: Partial<SimulationDraft> = {}): SimulationDraft => ({
  name: 'PvE do Cleric',
  className: 'Cleric',
  setup: { enchant: 5, targets: { 101: 12, 102: 10 }, series: { Arcana1: 'Arcana_A_set_001' } },
  ...over,
})

describe('prepareDraft', () => {
  it('limpa o nome e mantém o resto', () => {
    expect(prepareDraft(draft({ name: '  PvE do Cleric  ' }))).toEqual(draft())
  })

  it('pede um nome', () => {
    expect(() => prepareDraft(draft({ name: '   ' }))).toThrow(DomainError)
    expect(() => prepareDraft(draft({ name: '   ' }))).toThrow('Dê um nome à simulação.')
  })

  it('recusa nome comprido demais', () => {
    expect(() => prepareDraft(draft({ name: 'x'.repeat(61) }))).toThrow('O nome da simulação pode ter até 60 caracteres.')
  })

  it('pede a classe', () => {
    expect(() => prepareDraft(draft({ className: '' }))).toThrow(DomainError)
  })

  it('tira metas zeradas ou inválidas', () => {
    const setup = { enchant: 5, targets: { 101: 12, 102: 0, 103: -1, 104: 2.5, 0: 3 }, series: {} }
    expect(prepareDraft(draft({ setup })).setup.targets).toEqual({ 101: 12 })
  })

  it('encantamento fora do intervalo vira 0', () => {
    expect(prepareDraft(draft({ setup: { enchant: -2, targets: {}, series: {} } })).setup.enchant).toBe(0)
    expect(prepareDraft(draft({ setup: { enchant: 1.5, targets: {}, series: {} } })).setup.enchant).toBe(0)
  })
})

describe('copyName', () => {
  it('marca a cópia sem passar do limite do nome', () => {
    expect(copyName('PvE')).toBe('PvE (cópia)')
    expect(copyName('x'.repeat(60))).toHaveLength(60)
  })
})
