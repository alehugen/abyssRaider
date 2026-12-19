import { describe, expect, it } from 'vitest'
import { DomainError } from '@/shared/domain/DomainError'
import {
  canEmbed,
  formatDuration,
  logTool,
  parseDps,
  parseDuration,
  prepareLogDraft,
  type RaidLogDraft,
} from './RaidLog'

const NOW = new Date('2026-12-18T22:00:00Z')

const draft = (over: Partial<RaidLogDraft> = {}): RaidLogDraft => ({
  bossId: 'ludra-rahu',
  difficulty: 'normal',
  foughtAt: '2026-12-18T21:30:00Z',
  durationSeconds: 272,
  url: 'https://shugo.gg/log/123',
  imagePath: null,
  note: null,
  entries: [{ characterId: 'c1', dps: 120000 }],
  ...over,
})

const code = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    return (e as DomainError).code
  }
  return null
}

describe('logTool', () => {
  it('reconhece as ferramentas mais usadas pelo endereço', () => {
    expect(logTool('https://shugo.gg/log/1')).toBe('shugo')
    expect(logTool('https://www.questlog.gg/aion-2/x')).toBe('questlog')
    expect(logTool('https://notmeter.com/r/abc')).toBe('notmeter')
    // Link real de relatório do questlog.
    expect(logTool('https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247')).toBe('questlog')
  })

  it('outro site ou texto inválido não tem ferramenta', () => {
    expect(logTool('https://example.com/shugo.gg')).toBeNull()
    expect(logTool('https://fakeshugo.gg/x')).toBeNull()
    expect(logTool('não é link')).toBeNull()
  })
})

describe('canEmbed', () => {
  it('questlog e notMeter abrem dentro do app; o shugo proíbe (frame-ancestors none)', () => {
    expect(canEmbed('https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247')).toBe(true)
    expect(canEmbed('https://notmeter.com/r/abc')).toBe(true)
    expect(canEmbed('https://shugo.gg/log/1')).toBe(false)
  })

  it('só https e só os sites conhecidos', () => {
    expect(canEmbed('http://questlog.gg/aion-2/x')).toBe(false)
    expect(canEmbed('https://example.com/log')).toBe(false)
    expect(canEmbed('não é link')).toBe(false)
  })
})

describe('duração', () => {
  it('lê mm:ss, h:mm:ss e só segundos', () => {
    expect(parseDuration('4:32')).toBe(272)
    expect(parseDuration(' 1:02:03 ')).toBe(3723)
    expect(parseDuration('95')).toBe(95)
  })

  it('vazio é sem duração; formato estranho é inválido', () => {
    expect(parseDuration('')).toBeNull()
    expect(parseDuration('4:75')).toBeNaN()
    expect(parseDuration('abc')).toBeNaN()
  })

  it('mostra em m:ss ou h:mm:ss', () => {
    expect(formatDuration(272)).toBe('4:32')
    expect(formatDuration(3723)).toBe('1:02:03')
    expect(formatDuration(5)).toBe('0:05')
  })
})

describe('parseDps', () => {
  it('aceita separador de milhar e vazio', () => {
    expect(parseDps('1.234.567')).toBe(1234567)
    expect(parseDps('98,500')).toBe(98500)
    expect(parseDps('')).toBeNull()
  })

  it('texto que não é número é inválido', () => {
    expect(parseDps('12k')).toBeNaN()
  })
})

describe('prepareLogDraft', () => {
  it('limpa o texto e mantém o resto', () => {
    const out = prepareLogDraft(draft({ url: '  https://shugo.gg/log/1 ', note: '  boa  ' }), NOW)
    expect(out.url).toBe('https://shugo.gg/log/1')
    expect(out.note).toBe('boa')
  })

  it('texto vazio vira null', () => {
    const out = prepareLogDraft(draft({ note: '   ', imagePath: 'p/x.webp', url: ' ' }), NOW)
    expect(out.note).toBeNull()
    expect(out.url).toBeNull()
  })

  it('precisa de link ou print', () => {
    expect(code(() => prepareLogDraft(draft({ url: null, imagePath: null }), NOW))).toBe('raidlogs.attachment_required')
  })

  it('link só https', () => {
    expect(code(() => prepareLogDraft(draft({ url: 'http://shugo.gg/x' }), NOW))).toBe('raidlogs.url_invalid')
    expect(code(() => prepareLogDraft(draft({ url: 'https://a b' }), NOW))).toBe('raidlogs.url_invalid')
  })

  it('precisa de pelo menos um participante, sem repetir', () => {
    expect(code(() => prepareLogDraft(draft({ entries: [] }), NOW))).toBe('raidlogs.entries_required')
    const out = prepareLogDraft(
      draft({ entries: [{ characterId: 'c1', dps: 1 }, { characterId: 'c1', dps: 2 }] }),
      NOW,
    )
    expect(out.entries).toEqual([{ characterId: 'c1', dps: 1 }])
  })

  it('DPS e duração dentro da faixa', () => {
    expect(code(() => prepareLogDraft(draft({ entries: [{ characterId: 'c1', dps: -1 }] }), NOW))).toBe('raidlogs.dps_invalid')
    expect(code(() => prepareLogDraft(draft({ entries: [{ characterId: 'c1', dps: Number.NaN }] }), NOW))).toBe('raidlogs.dps_invalid')
    expect(code(() => prepareLogDraft(draft({ durationSeconds: 0 }), NOW))).toBe('raidlogs.duration_invalid')
    expect(code(() => prepareLogDraft(draft({ durationSeconds: Number.NaN }), NOW))).toBe('raidlogs.duration_invalid')
    expect(prepareLogDraft(draft({ durationSeconds: null }), NOW).durationSeconds).toBeNull()
  })

  it('a luta não pode ser no futuro', () => {
    expect(code(() => prepareLogDraft(draft({ foughtAt: '2026-12-19T22:00:00Z' }), NOW))).toBe('raidlogs.date_invalid')
    expect(code(() => prepareLogDraft(draft({ foughtAt: 'x' }), NOW))).toBe('raidlogs.date_invalid')
  })

  it('recado até 200 caracteres', () => {
    expect(code(() => prepareLogDraft(draft({ note: 'a'.repeat(201) }), NOW))).toBe('raidlogs.note_too_long')
  })
})
