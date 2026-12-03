import { describe, expect, it } from 'vitest'
import { compareLines, idealLines, linesOf, lineTotals, statLine } from './gearLines'

const speed = (v: string) => statLine('CombatSpeed', 'Velocidade de Combate', v)
const attack = (v: string) => statLine('Attack', 'Ataque', v)
const block = (v: string) => statLine('Block', 'Bloqueio', v)

describe('gearLines', () => {
  it('lê atributos (com % ou não) e skills da peça', () => {
    const lines = linesOf({
      subStats: [
        { id: 'CombatSpeed', name: 'Velocidade de Combate', value: '13%' },
        { id: 'STR', name: 'Poder', value: '32' },
      ],
      skills: [{ name: 'Emboscada', icon: 'i', level: 1 }],
    })
    expect(lines.map((l) => [l.key, l.value, l.unit])).toEqual([
      ['CombatSpeed', 13, '%'],
      ['STR', 32, ''],
      ['skill:Emboscada', 1, ''],
    ])
  })

  it('ideais: as mais usadas, com valor mediano, tantas quantas a peça costuma ter', () => {
    const ideal = idealLines([
      [speed('13%'), attack('51')],
      [speed('12%'), attack('43')],
      [speed('10.1%'), block('20')],
    ])
    expect(ideal.map((l) => [l.name, l.value, l.count])).toEqual([
      ['Velocidade de Combate', 12, 3],
      ['Ataque', 51, 2],
    ])
  })

  it('o empate não depende do idioma', () => {
    const names = (pt: boolean) =>
      idealLines([[statLine('Attack', pt ? 'Ataque' : 'Zeta', '1')], [statLine('Block', pt ? 'Bloqueio' : 'Alfa', '1')]]).map((l) => l.key)
    expect(names(true)).toEqual(names(false))
  })

  it('compara: o que tem, o que falta e o que sobra', () => {
    const { rows, extra } = compareLines([speed('9%'), block('20')], idealLines([[speed('13%'), attack('51')]]))
    expect(rows.map((r) => [r.ideal.name, r.mine])).toEqual([
      ['Ataque', null],
      ['Velocidade de Combate', 9],
    ])
    expect(extra.map((l) => l.name)).toEqual(['Bloqueio'])
  })

  it('soma cada atributo em todas as peças, sem erro de ponto flutuante', () => {
    const ideal = idealLines([[speed('10.1%')]])
    const totals = lineTotals([
      { mineLines: [speed('0.1%')], theirs: { lines: ideal } },
      { mineLines: [speed('0.2%'), block('5')], theirs: { lines: ideal } },
      { mineLines: [speed('99%')], theirs: null }, // sem peça a seguir, não entra
    ])
    expect(totals).toEqual([{ key: 'CombatSpeed', name: 'Velocidade de Combate', unit: '%', mine: 0.3, ideal: 20.2, pieces: 2 }])
  })
})
