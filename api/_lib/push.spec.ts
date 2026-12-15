import { describe, expect, it, vi } from 'vitest'
import {
  handlePushSend,
  parseSendRequest,
  pushMessage,
  pushTtl,
  sendAll,
  type PushEvent,
  type PushTarget,
  type SendHandlerDeps,
} from './push.js'

const raid = (kind: 'raid_scheduled' | 'raid_cancelled' | 'raid_reminder' | 'raid_rescheduled', extra: Record<string, unknown> = {}): PushEvent => ({
  kind,
  partyId: 'p1',
  // quinta, 26/11/2026 às 21:00 de Brasília
  data: { party_name: 'Os Daevas', starts_at: '2026-11-27T00:00:00Z', event_id: 'e1', ...extra },
})

const target = (endpoint: string, locale: PushTarget['locale'] = 'pt-BR'): PushTarget => ({
  endpoint,
  p256dh: 'k',
  auth: 'a',
  locale,
})

describe('pushMessage', () => {
  it('raid marcada: party no título, data e hora de Brasília no corpo, link da party', () => {
    const m = pushMessage(raid('raid_scheduled', { note: 'Levem poções' }), 'pt-BR')
    expect(m.title).toBe('Raid marcada em Os Daevas')
    expect(m.body).toBe('Quinta-feira, 26 de novembro, às 21:00 (horário de Brasília). “Levem poções”')
    expect(m.url).toBe('/parties/p1')
    expect(m.tag).toBe('raid-e1')
  })

  it('lembrete automático e lembrete do líder têm títulos diferentes', () => {
    expect(pushMessage(raid('raid_reminder', { auto: true }), 'pt-BR').title).toBe('Raid em breve: Os Daevas')
    expect(pushMessage(raid('raid_reminder'), 'pt-BR').title).toBe('Lembrete do líder: Os Daevas')
  })

  it('raid cancelada', () => {
    const m = pushMessage(raid('raid_cancelled'), 'en')
    expect(m.title).toBe('Raid canceled in Os Daevas')
    expect(m.body).toBe('The raid on Thursday, November 26 at 9:00 PM (Brasília time) was canceled.')
  })

  it('raid alterada: horário antigo e novo, na mesma notificação da raid', () => {
    // quinta 21:00 -> sexta 20:00 em Brasília
    const m = pushMessage(raid('raid_rescheduled', { previous_starts_at: '2026-11-27T00:00:00Z', starts_at: '2026-11-27T23:00:00Z' }), 'pt-BR')
    expect(m.title).toBe('Raid alterada em Os Daevas')
    expect(m.body).toBe('Mudou de quinta-feira, 26 de novembro, às 21:00 para sexta-feira, 27 de novembro, às 20:00 (horário de Brasília).')
    expect(m.tag).toBe('raid-e1')
    // Só o recado mudou: horário e recado, como a raid marcada
    expect(pushMessage(raid('raid_rescheduled', { note: 'Levem poções' }), 'en').body).toBe(
      'Thursday, November 26 at 9:00 PM (Brasília time). “Levem poções”',
    )
  })

  it('no idioma do aparelho (espanhol)', () => {
    expect(pushMessage(raid('raid_scheduled'), 'es').title).toBe('Raid programada en Os Daevas')
  })

  it('patch notes: título do patch e link para a página dele', () => {
    const m = pushMessage({ kind: 'patch_notes', data: { id: '6b06', title: 'Atualização de 26/11' } }, 'pt-BR')
    expect(m).toEqual({ title: 'Patch notes novos', body: 'Atualização de 26/11', url: '/patch-notes/6b06', tag: 'patch-6b06' })
  })

  it('convite para party: quem convidou e qual personagem, link da party para aceitar', () => {
    const m = pushMessage(
      { kind: 'invite_received', partyId: 'p1', data: { party_name: 'Os Daevas', leader_name: 'Lyra', character_name: 'Kael' } },
      'pt-BR',
    )
    expect(m).toEqual({
      title: 'Convite para Os Daevas',
      body: 'Lyra convidou Kael. Toque para aceitar ou recusar.',
      url: '/parties/p1',
      tag: 'party-p1',
    })
    const en = pushMessage({ kind: 'invite_received', partyId: 'p1', data: { party_name: 'Os Daevas' } }, 'en')
    expect(en.body).toBe('The leader invited you. Tap to accept or decline.')
  })

  it('removido da party: não aponta para a party (não é mais membro)', () => {
    const m = pushMessage(
      { kind: 'member_removed', partyId: 'p1', data: { party_name: 'Os Daevas', character_name: 'Kael' } },
      'pt-BR',
    )
    expect(m).toEqual({
      title: 'Você foi removido de Os Daevas',
      body: 'O líder removeu Kael da party.',
      url: '/parties',
      tag: 'party-p1',
    })
  })

  it('todos os tipos do sino viram push (pedidos e convite aceito)', () => {
    const ev = (kind: Parameters<typeof pushMessage>[0]['kind']) =>
      pushMessage({ kind, partyId: 'p1', data: { party_name: 'Os Daevas', character_name: 'Kael' } } as PushEvent, 'pt-BR')
    expect(ev('request_received')).toMatchObject({ title: 'Kael pediu para entrar', url: '/parties/p1' })
    expect(ev('request_accepted')).toMatchObject({ title: 'Você entrou em Os Daevas', body: 'O líder aceitou Kael.' })
    expect(ev('request_declined')).toMatchObject({ title: 'Pedido recusado', url: '/parties' })
    expect(ev('invite_accepted')).toMatchObject({ title: 'Kael aceitou o convite', body: 'Agora faz parte de Os Daevas.' })
  })

  it('party excluída', () => {
    const m = pushMessage({ kind: 'party_deleted', partyId: null, data: { party_name: 'Os Daevas' } }, 'es')
    expect(m.title).toBe('Os Daevas fue eliminada')
    expect(m.url).toBe('/parties')
  })

  it('sem nome da party ou data, ainda monta um texto', () => {
    const m = pushMessage({ kind: 'raid_cancelled', partyId: null, data: {} }, 'pt-BR')
    expect(m.title).toBe('Raid cancelada em sua party')
    expect(m.body).toBe('Uma raid foi cancelada.')
    expect(m.url).toBe('/agenda')
  })
})

describe('pushTtl', () => {
  it('lembrete vale até a raid começar; o resto, 1 dia', () => {
    const now = Date.parse('2026-11-26T23:00:00Z')
    expect(pushTtl(raid('raid_reminder'), now)).toBe(3600)
    expect(pushTtl(raid('raid_reminder'), Date.parse('2026-11-27T01:00:00Z'))).toBe(60)
    expect(pushTtl(raid('raid_scheduled'), now)).toBe(86400)
  })
})

describe('parseSendRequest', () => {
  it('raid alterada chega com o horário antigo (o texto diz "mudou de ... para ...")', () => {
    const parsed = parseSendRequest({
      subscriptions: [target('https://push/1')],
      event: raid('raid_rescheduled', { previous_starts_at: '2026-11-27T00:00:00Z', starts_at: '2026-11-27T23:00:00Z' }),
    })
    expect(parsed?.event.data).toMatchObject({ previous_starts_at: '2026-11-27T00:00:00Z' })
    expect(pushMessage(parsed!.event, 'pt-BR').body).toContain('Mudou de quinta-feira')
  })

  it('aceita só o formato que o banco manda', () => {
    const ok = parseSendRequest({ subscriptions: [target('https://push/1')], event: raid('raid_scheduled') })
    expect(ok?.targets).toHaveLength(1)
    expect(parseSendRequest({ subscriptions: [], event: raid('raid_scheduled') })).toBeNull()
    expect(parseSendRequest({ subscriptions: [target('http://inseguro')], event: raid('raid_scheduled') })).toBeNull()
    expect(parseSendRequest({ subscriptions: [target('https://push/1')], event: { kind: 'outro', data: {} } })).toBeNull()
    expect(parseSendRequest(null)).toBeNull()
    const invite = parseSendRequest({
      subscriptions: [target('https://push/1')],
      event: { kind: 'invite_received', partyId: 'p1', data: { party_name: 'X', leader_name: 'Lyra', character_name: 'Kael' } },
    })
    expect(invite?.event).toMatchObject({ kind: 'invite_received', data: { leader_name: 'Lyra', character_name: 'Kael' } })
  })

  it('idioma desconhecido vira português', () => {
    const ok = parseSendRequest({ subscriptions: [{ ...target('https://push/1'), locale: 'fr' }], event: raid('raid_scheduled') })
    expect(ok?.targets[0]?.locale).toBe('pt-BR')
  })
})

describe('sendAll', () => {
  it('envia para cada aparelho e separa os que não existem mais (404/410)', async () => {
    const send = vi.fn(async (t: PushTarget, _payload: string, _options: { TTL: number }) => {
      if (t.endpoint.endsWith('/gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 })
      if (t.endpoint.endsWith('/fail')) throw Object.assign(new Error('Erro'), { statusCode: 500 })
    })
    const result = await sendAll(
      [target('https://push/ok'), target('https://push/gone', 'en'), target('https://push/fail')],
      raid('raid_scheduled'),
      send,
    )
    expect(result).toEqual({ sent: 1, failed: 1, gone: ['https://push/gone'] })
    const payload = JSON.parse(send.mock.calls[1]![1])
    expect(payload.title).toBe('Raid scheduled in Os Daevas')
    expect(send.mock.calls[0]![2]).toMatchObject({ TTL: 86400 })
  })
})

describe('handlePushSend', () => {
  const body = { subscriptions: [target('https://push/ok'), target('https://push/gone')], event: raid('raid_scheduled') }
  const request = (auth: string | null, payload: unknown = body) =>
    new Request('https://app.test/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
      body: JSON.stringify(payload),
    })
  const deps = (over: Partial<SendHandlerDeps> = {}): SendHandlerDeps => ({
    secret: 's3cr3t',
    send: vi.fn(async (t: PushTarget) => {
      if (t.endpoint.endsWith('/gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 })
    }),
    forget: vi.fn(async () => {}),
    ...over,
  })

  it('recusa sem o segredo certo', async () => {
    expect((await handlePushSend(request(null), deps())).status).toBe(401)
    expect((await handlePushSend(request('Bearer errado'), deps())).status).toBe(401)
    expect((await handlePushSend(request('Bearer s3cr3t'), deps({ secret: undefined }))).status).toBe(401)
  })

  it('sem chaves VAPID: erro de configuração', async () => {
    expect((await handlePushSend(request('Bearer s3cr3t'), deps({ send: null }))).status).toBe(500)
  })

  it('corpo inválido: 400', async () => {
    expect((await handlePushSend(request('Bearer s3cr3t', { x: 1 }), deps())).status).toBe(400)
  })

  it('envia e pede ao banco para apagar os aparelhos que saíram', async () => {
    const d = deps()
    const res = await handlePushSend(request('Bearer s3cr3t'), d)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sent: 1, failed: 0, gone: ['https://push/gone'] })
    expect(d.forget).toHaveBeenCalledWith(['https://push/gone'])
  })
})
