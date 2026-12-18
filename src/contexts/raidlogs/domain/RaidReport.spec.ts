import { describe, expect, it } from 'vitest'
import { bossTabs, reportTotals, type RaidReport, type ReportFight } from './RaidReport'

const fight = (id: string, boss: string, startedAt: string, killed: boolean): ReportFight => ({
  id,
  boss,
  dungeon: 'Abyssal Forge: Ludra',
  difficulty: 'normal',
  startedAt,
  durationMs: 60_000,
  killed,
  damage: 1,
  dps: 1,
  players: [],
})

const report = (fights: ReportFight[]): RaidReport => ({
  id: 'r1',
  title: 'Abyssal Forge: Ludra',
  region: 'la',
  startedAt: '2026-12-17T22:55:00Z',
  endedAt: '2026-12-17T23:35:00Z',
  clearMs: null,
  fights,
})

describe('bossTabs', () => {
  it('uma aba por chefe, na ordem em que foram enfrentados, com as tentativas', () => {
    const tabs = bossTabs(
      report([
        fight('f3', 'Eternal Ludra', '2026-12-17T23:20:00Z', true),
        fight('f1', 'Rahu', '2026-12-17T23:00:00Z', false),
        fight('f0', 'Reactor', '2026-12-17T22:56:00Z', true),
        fight('f2', 'Rahu', '2026-12-17T23:10:00Z', true),
      ]),
    )
    expect(tabs.map((t) => [t.boss, t.pulls.map((p) => p.id), t.main.id, t.killed])).toEqual([
      ['Reactor', ['f0'], 'f0', true],
      ['Rahu', ['f1', 'f2'], 'f2', true],
      ['Eternal Ludra', ['f3'], 'f3', true],
    ])
  })

  it('chefe sem kill mostra a última tentativa', () => {
    const [tab] = bossTabs(
      report([fight('a', 'Ketu', '2026-12-17T23:00:00Z', false), fight('b', 'Ketu', '2026-12-17T23:05:00Z', false)]),
    )
    expect(tab).toMatchObject({ killed: false, main: { id: 'b' } })
  })
})

describe('reportTotals', () => {
  it('conta kills e wipes e pega a dificuldade', () => {
    const r = report([fight('a', 'X', '1', true), fight('b', 'X', '2', false), fight('c', 'Y', '3', false)])
    expect(reportTotals(r)).toEqual({ kills: 1, wipes: 2, difficulty: 'normal' })
  })
})
