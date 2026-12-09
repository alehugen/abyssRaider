import { describe, expect, it } from 'vitest'
import { itemLevelWarning, type Sanctuary } from './Sanctuary'

const ludra: Sanctuary = { id: 'ludra', name: 'Ludra', minItemLevel: 2800, groupSize: 10 }

describe('itemLevelWarning', () => {
  it('avisa quanto falta para o item level do santuário, sem bloquear', () => {
    expect(itemLevelWarning({ itemLevel: 2750 }, ludra)).toBe('Requer item level 2800. Faltam 50.')
    expect(itemLevelWarning({}, ludra)).toBe('Atualize o personagem para conferir o item level.')
  })

  it('nada a dizer quando já alcança ou o santuário não pede item level', () => {
    expect(itemLevelWarning({ itemLevel: 2800 }, ludra)).toBeNull()
    expect(itemLevelWarning({ itemLevel: 100 }, { ...ludra, minItemLevel: null })).toBeNull()
  })
})
