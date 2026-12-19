import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getQuestlogReport,
  normalizeReport,
  questlogReportId,
  readPastedReport,
  resetQuestlogCache,
} from './questlog.js'

const ID = '01a2865c-a86c-7aed-993a-f63f06fa9247'

// Formato da API do questlog (relatório real, reduzido; nomes e ids trocados).
const player = (name: string, cls: string, dps: number, percentile?: number) => ({
  name,
  server: 1402,
  characterId: `${name}-id=`,
  class: cls,
  combatPower: 200000,
  uploader: false,
  dps,
  rdps: dps * 0.9,
  ...(percentile === undefined ? {} : { percentile }),
})
const RAW = {
  id: ID,
  title: 'Abyssal Forge: Ludra @ Dec 17, 10:55 PM',
  visibility: 'public',
  startedAt: '2026-12-17T22:55:51.637Z',
  endedAt: '2026-12-17T23:35:50.245Z',
  region: 'la',
  status: 'processed',
  runs: [{ id: 'r1', dungeon: 600082, clearMs: 2131266, wipes: 8 }],
  fights: [
    {
      id: 'f11',
      npc: 2301014,
      dungeon: 600082,
      startedAt: '2026-12-17T23:22:29.367Z',
      durationMs: 533287,
      killed: true,
      damage: 194539321,
      dps: 364792.9,
      players: [player('Bia', 'sorcerer', 48724.21, 41), player('Ana', 'gladiator', 57074.19, 81)],
    },
    {
      id: 'f0',
      npc: 2301008,
      dungeon: 600082,
      startedAt: '2026-12-17T22:56:23.137Z',
      durationMs: 127644,
      killed: true,
      damage: 75047009,
      dps: 587939.94,
      players: [player('Ana', 'gladiator', 149178.47, 98)],
    },
    {
      id: 'f8',
      npc: 2301006,
      dungeon: 600082,
      startedAt: '2026-12-17T23:13:56.920Z',
      durationMs: 1000,
      killed: false,
      damage: 1297,
      dps: 1297,
      players: [player('Caio', 'elementalist', 1297)],
    },
  ],
}
const CATALOG = [
  {
    id: 600082,
    name: 'Abyssal Forge: Ludra',
    difficulty: 'normal',
    bosses: [
      { npc: 2301006, name: 'Isolation Specialist Rahu' },
      { npc: 2301008, name: 'Central Abyss Fusion Reactor' },
      { npc: 2301014, name: 'Eternal Ludra' },
    ],
  },
  { id: 600083, name: 'Abyssal Forge: Ludra', difficulty: 'advanced', bosses: [] },
]

describe('questlogReportId', () => {
  it('lê o id do link do relatório, com ou sem idioma, luta e run', () => {
    expect(questlogReportId(`https://questlog.gg/aion-2/combat-logs/reports/${ID}`)).toBe(ID)
    expect(questlogReportId(`https://questlog.gg/aion-2/en/combat-logs/reports/${ID}/3?run=x`)).toBe(ID)
    expect(questlogReportId(` https://www.questlog.gg/aion-2/combat-logs/reports/${ID.toUpperCase()} `)).toBe(ID)
  })

  it('outro site ou link sem relatório não serve', () => {
    expect(questlogReportId(`https://evil.example/aion-2/combat-logs/reports/${ID}`)).toBeNull()
    expect(questlogReportId('https://questlog.gg/aion-2/combat-logs')).toBeNull()
    expect(questlogReportId('https://questlog.gg/aion-2/combat-logs/reports/abc')).toBeNull()
    expect(questlogReportId('não é link')).toBeNull()
  })
})

describe('normalizeReport', () => {
  const report = normalizeReport(RAW, CATALOG)

  it('nomeia chefe, dungeon e dificuldade pelo catálogo e ordena as lutas pelo horário', () => {
    expect(report).toMatchObject({ id: ID, title: 'Abyssal Forge: Ludra', region: 'la', clearMs: 2131266 })
    expect(report.fights.map((f) => [f.id, f.boss, f.killed])).toEqual([
      ['f0', 'Central Abyss Fusion Reactor', true],
      ['f8', 'Isolation Specialist Rahu', false],
      ['f11', 'Eternal Ludra', true],
    ])
    expect(report.fights[0]).toMatchObject({ dungeon: 'Abyssal Forge: Ludra', difficulty: 'normal', durationMs: 127644, dps: 587940 })
  })

  it('jogadores do maior para o menor DPS, com a classe no nome do app', () => {
    expect(report.fights[2].players).toEqual([
      { name: 'Ana', server: 1402, aionId: 'Ana-id=', className: 'Gladiator', dps: 57074, percentile: 81 },
      { name: 'Bia', server: 1402, aionId: 'Bia-id=', className: 'Sorcerer', dps: 48724, percentile: 41 },
    ])
    expect(report.fights[1].players[0]).toMatchObject({ className: 'Spiritmaster', percentile: null })
  })

  it('"advanced" do questlog é o Difícil do app; chefe fora do catálogo fica com o número', () => {
    const r = normalizeReport({ ...RAW, fights: [{ ...RAW.fights[0], npc: 999, dungeon: 600083 }] }, CATALOG)
    expect(r.fights[0]).toMatchObject({ boss: '#999', difficulty: 'hard' })
  })

  it('formato estranho não quebra', () => {
    expect(normalizeReport(null, null)).toMatchObject({ id: '', fights: [], clearMs: null })
  })
})

describe('getQuestlogReport', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    resetQuestlogCache()
  })

  const stub = (report: unknown) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        Response.json({ result: { data: url.includes('catalog') ? CATALOG : report } }),
      ),
    )

  it('busca o relatório e o catálogo na API do questlog', async () => {
    stub(RAW)
    const report = await getQuestlogReport(ID)
    expect(report.fights).toHaveLength(3)
    const urls = vi.mocked(fetch).mock.calls.map(([u]) => decodeURIComponent(String(u)))
    expect(urls).toContain(`https://questlog.gg/aion-2/api/trpc/combatLog.reports.report?input={"id":"${ID}"}`)
  })

  it('relatório ainda em processamento avisa', async () => {
    stub({ ...RAW, status: 'processing' })
    await expect(getQuestlogReport(ID)).rejects.toMatchObject({ status: 409 })
  })

  it('relatório inexistente ou privado: 404 com mensagem', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    await expect(getQuestlogReport(ID)).rejects.toMatchObject({
      status: 404,
      message: 'Relatório não encontrado no questlog.gg (pode ser privado ou ter sido apagado).',
    })
  })

  it('catálogo barrado (403 do Cloudflare): usa a cópia guardada no código', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('catalog') ? new Response('', { status: 403 }) : Response.json({ result: { data: RAW } }),
      ),
    )
    const report = await getQuestlogReport(ID)
    expect(report.fights.map((f) => f.boss)).toEqual([
      'Central Abyss Fusion Reactor',
      'Isolation Specialist Rahu',
      'Eternal Ludra',
    ])
  })
})

describe('readPastedReport', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    resetQuestlogCache()
  })
  const noNetwork = () => vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 403 })))

  it('lê a resposta da API copiada do navegador', async () => {
    noNetwork()
    const report = await readPastedReport(JSON.stringify({ result: { data: RAW } }), ID)
    expect(report.id).toBe(ID)
    expect(report.fights).toHaveLength(3)
    expect(report.fights[0].boss).toBe('Central Abyss Fusion Reactor')
  })

  it('aceita também só o relatório, com espaços em volta', async () => {
    noNetwork()
    const report = await readPastedReport(`  ${JSON.stringify(RAW)}\n`, ID)
    expect(report.fights).toHaveLength(3)
  })

  it('texto que não é JSON: 400 com mensagem', async () => {
    noNetwork()
    await expect(readPastedReport('Abyssal Forge: Ludra', ID)).rejects.toMatchObject({
      status: 400,
      message: 'Isso não parece os dados do relatório. Copie a página inteira que abriu e cole aqui.',
    })
  })

  it('dados de outro relatório: 422', async () => {
    noNetwork()
    await expect(readPastedReport(JSON.stringify(RAW), '01a2865c-0000-7aed-993a-f63f06fa9247')).rejects.toMatchObject({
      status: 422,
      message: 'Os dados colados são de outro relatório. Confira o link.',
    })
  })

  it('relatório em processamento ou sem lutas avisa como na busca', async () => {
    noNetwork()
    await expect(readPastedReport(JSON.stringify({ ...RAW, status: 'processing' }), ID)).rejects.toMatchObject({
      status: 409,
    })
    await expect(readPastedReport(JSON.stringify({ ...RAW, fights: [] }), ID)).rejects.toMatchObject({ status: 422 })
  })
})
