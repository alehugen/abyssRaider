import { describe, expect, it } from 'vitest'
import { cardBudget, maxFromArcana, planArcana, type CardRules, type CardSlot } from './planArcana'

// Carta Única +5 do global: 4 linhas, soma 9, nenhuma linha passa de 4.
const UNIQUE5: CardRules = { lines: 4, enchant: 5, maxLineLevel: 4 }

const BOLT = 1
const SACRED = 2
const CHAIN = 3
const CONDEMN = 4
const EARTH = 5
const SCATTER = 6
const JUDGMENT = 7
const REGEN = 8

/** Parecido com o Cleric: Bolt cabe em três cartas, Sacred em duas. */
const SLOTS: CardSlot[] = [
  { slot: 'Arcana1', pool: [BOLT, SACRED, CHAIN, CONDEMN, EARTH] },
  { slot: 'Arcana2', pool: [BOLT, CHAIN, CONDEMN, EARTH] },
  { slot: 'Arcana3', pool: [SACRED, SCATTER, JUDGMENT, REGEN] },
  { slot: 'Arcana4', pool: [BOLT, SACRED, CHAIN, CONDEMN] },
  { slot: 'Arcana5', pool: [EARTH, REGEN, JUDGMENT, SCATTER] },
]

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function expectValidCards(plan: ReturnType<typeof planArcana>, slots: CardSlot[], rules: CardRules) {
  for (const [i, card] of plan.cards.entries()) {
    const slot = slots[i]!
    const lines = Math.min(rules.lines, slot.pool.length)
    expect(card.slot).toBe(slot.slot)
    expect(card.lines).toHaveLength(lines)
    expect(new Set(card.lines.map((l) => l.skillId)).size).toBe(lines)
    for (const l of card.lines) {
      expect(slot.pool).toContain(l.skillId)
      expect(l.level).toBeGreaterThanOrEqual(1)
      expect(l.level).toBeLessThanOrEqual(rules.maxLineLevel)
    }
    expect(sum(card.lines.map((l) => l.level))).toBe(Math.min(cardBudget(rules), lines * rules.maxLineLevel))
  }
}

describe('cardBudget', () => {
  it('soma uma linha nível 1 por linha e +1 por encantamento', () => {
    expect(cardBudget(UNIQUE5)).toBe(9)
    expect(cardBudget({ lines: 3, enchant: 2, maxLineLevel: 4 })).toBe(5)
  })
})

describe('maxFromArcana', () => {
  it('é o teto da linha vezes as cartas que podem trazer a skill', () => {
    expect(maxFromArcana(BOLT, SLOTS, UNIQUE5)).toBe(12)
    expect(maxFromArcana(SACRED, SLOTS, UNIQUE5)).toBe(12)
    expect(maxFromArcana(SCATTER, SLOTS, UNIQUE5)).toBe(8)
    expect(maxFromArcana(99, SLOTS, UNIQUE5)).toBe(0)
  })

  it('com pouco encantamento, a soma da carta limita a linha', () => {
    // 4 linhas e +1: soma 5, uma linha chega no máximo a 2.
    expect(maxFromArcana(SCATTER, SLOTS, { lines: 4, enchant: 1, maxLineLevel: 4 })).toBe(4)
  })
})

describe('planArcana', () => {
  it('sem metas, monta cartas válidas no padrão 4/3/1/1', () => {
    const plan = planArcana(SLOTS, UNIQUE5, new Map())
    expectValidCards(plan, SLOTS, UNIQUE5)
    expect(plan.cards[0]!.lines.map((l) => l.level)).toEqual([4, 3, 1, 1])
    expect(plan.missing.size).toBe(0)
  })

  it('espalha uma meta alta pelas cartas que podem trazer a skill', () => {
    const plan = planArcana(SLOTS, UNIQUE5, new Map([[BOLT, 12]]))
    expectValidCards(plan, SLOTS, UNIQUE5)
    expect(plan.levels.get(BOLT)).toBe(12)
    expect(plan.missing.size).toBe(0)
    for (const i of [0, 1, 3]) expect(plan.cards[i]!.lines).toContainEqual({ skillId: BOLT, level: 4 })
  })

  it('chega em duas metas que disputam as mesmas cartas (Bolt 12 e Sacred 10)', () => {
    const plan = planArcana(SLOTS, UNIQUE5, new Map([[BOLT, 12], [SACRED, 10]]))
    expectValidCards(plan, SLOTS, UNIQUE5)
    expect(plan.levels.get(BOLT)).toBe(12)
    expect(plan.levels.get(SACRED)).toBe(10)
    expect(plan.missing.size).toBe(0)
  })

  it('não passa da meta quando sobra ponto: a sobra vai para as outras linhas', () => {
    // Mais skills possíveis que linhas, como no jogo: a meta não precisa entrar como enchimento.
    const slots: CardSlot[] = [
      { slot: 'Arcana1', pool: [SCATTER, BOLT, SACRED, CHAIN, CONDEMN] },
      { slot: 'Arcana2', pool: [SCATTER, EARTH, JUDGMENT, REGEN, CHAIN] },
    ]
    const plan = planArcana(slots, UNIQUE5, new Map([[SCATTER, 2]]))
    expectValidCards(plan, slots, UNIQUE5)
    expect(plan.levels.get(SCATTER)).toBe(2)
  })

  it('só repete a skill da meta como enchimento quando a carta não tem outra opção', () => {
    // 4 linhas e 4 skills possíveis: a carta 2 traz Scatter de qualquer jeito.
    const plan = planArcana(SLOTS, UNIQUE5, new Map([[SCATTER, 2]]))
    expectValidCards(plan, SLOTS, UNIQUE5)
    expect(plan.cards[4]!.lines).toContainEqual({ skillId: SCATTER, level: 1 })
  })

  it('diz quanto falta quando a meta não cabe nas cartas', () => {
    const plan = planArcana(SLOTS, UNIQUE5, new Map([[SCATTER, 11]]))
    expectValidCards(plan, SLOTS, UNIQUE5)
    expect(plan.levels.get(SCATTER)).toBe(8)
    expect(plan.missing.get(SCATTER)).toBe(3)
  })

  it('ignora metas zeradas', () => {
    const plan = planArcana(SLOTS, UNIQUE5, new Map([[BOLT, 0]]))
    expect(plan.missing.size).toBe(0)
  })

  it('carta com menos skills possíveis que linhas usa só as que tem', () => {
    const slots: CardSlot[] = [{ slot: 'Arcana1', pool: [BOLT, SACRED] }]
    const plan = planArcana(slots, UNIQUE5, new Map([[BOLT, 4]]))
    expectValidCards(plan, slots, UNIQUE5)
    expect(plan.cards[0]!.lines).toEqual([
      { skillId: BOLT, level: 4 },
      { skillId: SACRED, level: 4 },
    ])
  })

  it('responde rápido mesmo com meta em todas as skills', () => {
    const all = new Map([BOLT, SACRED, CHAIN, CONDEMN, EARTH, SCATTER, JUDGMENT, REGEN].map((id) => [id, 12]))
    const started = performance.now()
    const plan = planArcana(SLOTS, UNIQUE5, all)
    expect(performance.now() - started).toBeLessThan(500)
    expectValidCards(plan, SLOTS, UNIQUE5)
    // 5 cartas de soma 9: no máximo 45 níveis no total.
    expect(sum([...plan.levels.values()])).toBe(45)
  })
})
