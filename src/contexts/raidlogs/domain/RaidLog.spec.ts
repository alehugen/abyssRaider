import { describe, expect, it } from 'vitest'
import { canEmbed, logTool, parseLogUrl } from './RaidLog'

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

describe('parseLogUrl', () => {
  it('limpa os espaços do link colado', () => {
    expect(parseLogUrl('  https://questlog.gg/aion-2/combat-logs/reports/x \n')).toBe('https://questlog.gg/aion-2/combat-logs/reports/x')
  })

  it('só https, com endereço de verdade e até 500 caracteres', () => {
    for (const bad of ['http://questlog.gg/x', 'questlog.gg/x', 'https://', 'https://questlog', 'https://a.gg/ x', `https://a.gg/${'x'.repeat(500)}`]) {
      expect(() => parseLogUrl(bad), bad).toThrow('O link precisa começar com https://.')
    }
  })
})
