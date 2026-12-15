import { describe, expect, it } from 'vitest'
import { describeNotification, timeAgo, type AppNotification } from './Notification'

const n = (kind: AppNotification['kind'], data: AppNotification['data'] = {}): AppNotification => ({
  id: 1,
  kind,
  partyId: 'p1',
  data: { party_name: 'Ludra', character_name: 'Bi', leader_name: 'Lu', ...data },
  createdAt: new Date(),
  readAt: null,
})

describe('describeNotification', () => {
  it('monta título, texto e link de cada tipo', () => {
    expect(describeNotification(n('invite_received'))).toMatchObject({
      title: 'Convite para Ludra',
      body: 'Lu convidou Bi. Aceite ou recuse na página da party.',
      link: '/parties/p1',
    })
    expect(describeNotification(n('invite_accepted')).title).toBe('Bi aceitou o convite')
    expect(describeNotification(n('request_received')).title).toBe('Bi pediu para entrar')
    expect(describeNotification(n('request_accepted')).title).toBe('Você entrou em Ludra')
    expect(describeNotification(n('request_declined')).body).toBe('O líder de Ludra recusou Bi.')
  })

  it('raid usa o horário de Brasília e o recado', () => {
    // 12/11/2026 00:00 UTC = quarta 11/11, 21:00 em Brasília
    const v = describeNotification(n('raid_scheduled', { starts_at: '2026-11-12T00:00:00Z', note: 'levar poções' }))
    expect(v.title).toBe('Raid marcada em Ludra')
    expect(v.body).toContain('quarta-feira, 11 de novembro, às 21:00 (horário de Brasília)')
    expect(v.body).toContain('levar poções')
    expect(describeNotification(n('raid_reminder', { starts_at: '2026-11-12T00:00:00Z' })).title).toBe(
      'Lembrete: raid em Ludra',
    )
    expect(describeNotification(n('raid_cancelled', { starts_at: '2026-11-12T00:00:00Z' })).body).toContain(
      'quarta-feira, 11 de novembro, às 21:00',
    )
  })

  it('raid alterada: diz o horário antigo e o novo, ou só o recado novo', () => {
    // 11/11 21:00 -> 12/11 20:00 em Brasília
    const moved = describeNotification(
      n('raid_rescheduled', { previous_starts_at: '2026-11-12T00:00:00Z', starts_at: '2026-11-12T23:00:00Z', note: 'levar poções' }),
    )
    expect(moved.title).toBe('Raid alterada em Ludra')
    expect(moved.body).toBe(
      'Mudou de quarta-feira, 11 de novembro, às 21:00 para quinta-feira, 12 de novembro, às 20:00 (horário de Brasília). Confira se você ainda pode ir. “levar poções”',
    )
    const noteOnly = describeNotification(n('raid_rescheduled', { starts_at: '2026-11-12T00:00:00Z', note: 'levar poções' }))
    expect(noteOnly.body).toContain('quarta-feira, 11 de novembro, às 21:00')
    expect(noteOnly.body).toContain('levar poções')
  })

  it('horário da raid em 24h também em inglês', async () => {
    const { setLocale } = await import('@/shared/i18n')
    setLocale('en')
    try {
      expect(describeNotification(n('raid_scheduled', { starts_at: '2026-11-12T00:00:00Z' })).body).toContain('21:00')
    } finally {
      setLocale('pt-BR')
    }
  })

  it('tempo relativo no passado', () => {
    const now = new Date('2026-11-10T20:00:00Z')
    expect(timeAgo(new Date('2026-11-10T19:59:30Z'), now)).toBe('agora')
    expect(timeAgo(new Date('2026-11-10T19:55:00Z'), now)).toBe('há 5 minutos')
    expect(timeAgo(new Date('2026-11-10T17:00:00Z'), now)).toBe('há 3 horas')
    expect(timeAgo(new Date('2026-11-09T20:00:00Z'), now)).toBe('ontem')
  })
})

describe('party excluída', () => {
  it('avisa sem link (a party não existe mais)', () => {
    const v = describeNotification({ id: 2, kind: 'party_deleted', partyId: null, data: { party_name: 'Ludra' }, createdAt: new Date(), readAt: null })
    expect(v).toMatchObject({ title: 'Ludra foi excluída', link: null })
  })
})

describe('removido da party', () => {
  it('diz qual personagem saiu e não aponta para a party (não é mais membro)', () => {
    const v = describeNotification({
      id: 3,
      kind: 'member_removed',
      partyId: 'p1',
      data: { party_name: 'Ludra', character_name: 'Kael' },
      createdAt: new Date(),
      readAt: null,
    })
    expect(v).toMatchObject({ title: 'Você foi removido de Ludra', body: 'O líder removeu Kael da party.', link: null, tone: 'cancel' })
  })
})

describe('tipo desconhecido (banco mais novo que o app)', () => {
  it('não quebra o sino: mostra um aviso genérico com link para a party', () => {
    const v = describeNotification(n('algo_novo' as AppNotification['kind']))
    expect(v).toMatchObject({ title: 'Nova notificação', tone: 'invite', link: '/parties/p1' })
    expect(v.body).toContain('Ludra')
  })
})
