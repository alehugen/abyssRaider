import { describe, expect, it } from 'vitest'
import type { RaidLog, RaidLogEntry } from './RaidLog'
import { filterLogs, partyDps, partyKey, summarize } from './logStats'

const entry = (characterId: string, ownerId: string, dps: number | null): RaidLogEntry => ({
  characterId,
  ownerId,
  name: characterId.toUpperCase(),
  className: 'Cleric',
  dps,
})

let seq = 0
const log = (over: Partial<RaidLog>): RaidLog => ({
  id: `l${++seq}`,
  partyId: 'p1',
  partyName: 'PT',
  bossId: 'ludra-rahu',
  bossName: 'Rahu',
  bossOrder: 20,
  difficulty: 'normal',
  foughtAt: '2026-12-10T21:00:00Z',
  durationSeconds: 300,
  url: 'https://shugo.gg/x',
  imagePath: null,
  note: null,
  createdBy: 'u1',
  authorName: 'Ana',
  entries: [],
  reportId: null,
  ...over,
})

describe('summarize', () => {
  it('agrupa por personagem, chefe e dificuldade, só os da conta', () => {
    const logs = [
      log({ foughtAt: '2026-12-12T21:00:00Z', durationSeconds: 250, entries: [entry('a', 'me', 300), entry('z', 'other', 999)] }),
      log({ foughtAt: '2026-12-10T21:00:00Z', durationSeconds: 300, entries: [entry('a', 'me', 100)] }),
      log({ difficulty: 'hard', entries: [entry('a', 'me', 50)] }),
    ]
    const out = summarize(logs, 'me')

    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({
      characterId: 'a',
      bossId: 'ludra-rahu',
      difficulty: 'normal',
      fights: 2,
      best: 300,
      average: 200,
      fastest: 250,
      trend: [100, 300],
    })
    expect(out[1]).toMatchObject({ difficulty: 'hard', fights: 1, best: 50 })
  })

  it('luta sem DPS conta, mas fica fora da média e da evolução', () => {
    const out = summarize([log({ entries: [entry('a', 'me', null)] }), log({ entries: [entry('a', 'me', 80)] })], 'me')
    expect(out[0]).toMatchObject({ fights: 2, best: 80, average: 80, trend: [80] })
  })

  it('sem nenhum DPS: melhor e média ficam vazios', () => {
    const out = summarize([log({ durationSeconds: null, entries: [entry('a', 'me', null)] })], 'me')
    expect(out[0]).toMatchObject({ best: null, average: null, fastest: null, trend: [] })
  })

  it('ordena por personagem e pela ordem do chefe na raid', () => {
    const out = summarize(
      [
        log({ bossId: 'ludra-eternal', bossOrder: 40, entries: [entry('a', 'me', 1)] }),
        log({ bossId: 'ludra-rahu', bossOrder: 20, entries: [entry('b', 'me', 1), entry('a', 'me', 1)] }),
      ],
      'me',
    )
    expect(out.map((s) => `${s.characterId}:${s.bossId}`)).toEqual(['a:ludra-rahu', 'a:ludra-eternal', 'b:ludra-rahu'])
  })

  it('evolução fica com as 10 lutas mais recentes', () => {
    const logs = Array.from({ length: 12 }, (_, i) =>
      log({ foughtAt: new Date(Date.UTC(2026, 11, i + 1)).toISOString(), entries: [entry('a', 'me', i)] }),
    )
    expect(summarize(logs, 'me')[0].trend).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })
})

describe('partyDps', () => {
  it('soma o DPS de quem tem', () => {
    expect(partyDps(log({ entries: [entry('a', 'me', 10), entry('b', 'x', null), entry('c', 'y', 5)] }))).toBe(15)
    expect(partyDps(log({ entries: [entry('a', 'me', null)] }))).toBeNull()
  })
})

describe('filterLogs', () => {
  const logs = [
    log({ id: 'x1', entries: [entry('a', 'me', 1)] }),
    log({ id: 'x2', bossId: 'ludra-ketu', entries: [entry('b', 'me', 1)] }),
    log({ id: 'x3', partyId: null, partyName: 'Antiga', entries: [entry('a', 'me', 1)] }),
  ]

  it('filtra por personagem, chefe e party (a excluída pelo nome)', () => {
    expect(filterLogs(logs, { characterId: 'a' }).map((l) => l.id)).toEqual(['x1', 'x3'])
    expect(filterLogs(logs, { bossId: 'ludra-ketu' }).map((l) => l.id)).toEqual(['x2'])
    expect(filterLogs(logs, { party: partyKey(logs[2]) }).map((l) => l.id)).toEqual(['x3'])
    expect(filterLogs(logs, {}).length).toBe(3)
  })
})
