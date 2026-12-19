import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AionCharacter } from './aion.js'
import { handleCollect, parseCollectRequest, readTop, type CollectDeps, type TopReading } from './tops.js'
import { parseRanking, readRanking } from './topsRanking.js'

const ref = { region: 'la' as const, serverId: 1406, id: 'abc=' }
const post = (body: unknown, auth = 'Bearer s3cret') =>
  new Request('https://app/api/tops/collect', { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) })
const top = { character: { id: 'abc=' } as AionCharacter } as TopReading
const deps = (over: Partial<CollectDeps> = {}): CollectDeps => ({
  secret: 's3cret',
  readTop: vi.fn(async () => top),
  readRanking: vi.fn(async () => [{ serverId: 1406, id: 'abc=', name: 'Dreger' }]),
  saveTop: vi.fn(async () => {}),
  saveRanking: vi.fn(async () => {}),
  ...over,
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('handleCollect', () => {
  it('sem o segredo certo não lê nada', async () => {
    const d = deps()
    expect((await handleCollect(post({ characters: [ref] }, 'Bearer outro'), d)).status).toBe(401)
    expect((await handleCollect(post({ characters: [ref] }), deps({ secret: undefined }))).status).toBe(401)
    expect(d.readTop).not.toHaveBeenCalled()
  })

  it('um que falha ou sumiu não impede os outros', async () => {
    const d = deps({
      readTop: vi.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValueOnce(null).mockResolvedValueOnce(top),
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await handleCollect(post({ characters: [ref, ref, ref] }), d)
    expect(await res.json()).toEqual({ saved: 1, missing: 1, failed: 1 })
    expect(d.saveTop).toHaveBeenCalledTimes(1)
  })

  it('renova a lista de um grupo; ranking vazio não apaga a que existe', async () => {
    const d = deps()
    const job = { ranking: { region: 'la', className: 'Assassin' } }
    expect(await (await handleCollect(post(job), d)).json()).toEqual({ listed: 1 })
    expect(d.saveRanking).toHaveBeenCalledWith('la', 'Assassin', [{ serverId: 1406, id: 'abc=', name: 'Dreger' }])

    vi.spyOn(console, 'error').mockImplementation(() => {})
    const empty = deps({ readRanking: vi.fn(async () => []) })
    expect((await handleCollect(post(job), empty)).status).toBe(502)
    expect(empty.saveRanking).not.toHaveBeenCalled()
  })

  it('recusa corpo fora do formato', () => {
    expect(parseCollectRequest({ characters: [ref] })).toEqual({ characters: [ref] })
    expect(parseCollectRequest({ characters: [] })).toBeNull()
    expect(parseCollectRequest({ characters: [ref, ref, ref, ref] })).toBeNull()
    expect(parseCollectRequest({ characters: [{ ...ref, region: 'kr' }] })).toBeNull()
    expect(parseCollectRequest({ characters: [null] })).toBeNull()
    expect(parseCollectRequest({ ranking: { region: 'la', className: '../x' } })).toBeNull()
    // Lutador (temporada 2) entra na coleta como as outras classes.
    expect(parseCollectRequest({ ranking: { region: 'eu', className: 'Brawler' } })).toEqual({ ranking: { region: 'eu', className: 'Brawler' } })
  })
})

describe('readTop', () => {
  const api = (itemStatus = 200) =>
    vi.stubGlobal('fetch', async (input: string) => {
      const url = new URL(input)
      const lang = url.searchParams.get('lang')
      if (url.pathname.endsWith('/equipment/item')) {
        const card = url.searchParams.get('id') === '7'
        return Response.json(
          {
            id: 9,
            level: 102,
            categoryName: `Cálice ${lang}`,
            subStats: card ? [] : [{ id: 'CombatSpeed', name: `Velocidade ${lang}`, value: '13%' }],
            subSkills: [{ id: 1, name: `Emboscada ${lang}`, level: 3 }],
            set: card ? { id: 'A', name: `Vigor ${lang}`, equippedCount: 1, bonuses: [] } : null,
          },
          { status: itemStatus },
        )
      }
      if (url.pathname.endsWith('/equipment')) {
        return Response.json({
          equipment: {
            equipmentList: [
              { slotPos: 1, slotPosName: 'MainHand', id: 9, name: `Adaga ${lang}`, grade: 'Unique', enchantLevel: 15, exceedLevel: 5 },
              { slotPos: 41, slotPosName: 'Arcana1', id: 7, name: `Carta ${lang}`, grade: 'Unique', enchantLevel: 5, exceedLevel: 0 },
            ],
          },
          skill: { skillList: [{ id: 1, name: `Emboscada ${lang}`, category: 'Active', skillLevel: 21, acquired: 1, equip: 1 }] },
        })
      }
      if (url.pathname.endsWith('/detail')) {
        return Response.json({ nodeList: [{ nodeId: 5, type: 'Stat', open: 1 }, { nodeId: 6, type: 'Stat', open: 0 }] })
      }
      return Response.json({
        profile: { characterId: 'abc=', characterName: 'Dreger', className: 'Assassin' },
        daevanion: { boardList: [{ id: 41, name: 'Nezekan', open: 1 }] },
      })
    })

  it('build só com ids e números, e os nomes nos três idiomas', async () => {
    api()
    const { character, build, names } = (await readTop(ref))!
    expect(character.name).toBe('Dreger')
    expect(build.equipment.map((g) => [g.slotName, g.level, g.lines, g.skills.length, g.set])).toEqual([
      ['MainHand', 102, [{ id: 'CombatSpeed', value: '13%' }], 1, null],
      ['Arcana1', 102, [], 1, 'A'],
    ])
    expect(JSON.stringify(build)).not.toMatch(/Adaga|Emboscada|Vigor|Velocidade/)
    expect(build.skills).toEqual([{ id: 1, icon: null, category: 'active', level: 21, equipped: true }])
    expect(build.boards).toEqual([{ id: 41, open: [5] }])
    expect(names.en).toEqual({
      items: { 7: 'Carta en-US', 9: 'Adaga en-US' },
      skills: { 1: 'Emboscada en-US' },
      stats: { CombatSpeed: 'Velocidade en-US' },
      categories: { 7: 'Cálice en-US' },
      sets: { A: { name: 'Vigor en-US', bonuses: [] } },
    })
    expect(names.es.items[9]).toBe('Adaga es-ES')
  })

  it('peça que não carrega derruba a leitura inteira (nada de build pela metade)', async () => {
    api(500)
    await expect(readTop(ref)).rejects.toThrow()
  })
})

describe('ranking', () => {
  // Recorte do formato real da página (dez/2026): os dados da linha vêm em data-k
  // ([posição, nome, guilda, CP, variação, item level]) e o servidor pelo nome de exibição.
  const row = (name: string, server: string, cp: number, itemLevel: number) =>
    `<tr data-k="[1,&quot;${name}&quot;,null,${cp},null,${itemLevel}]"><th scope="row"><span>1</span></th><td><span><a class="O1RLHa_player" role="link" tabindex="0">${name}</a><span class="O1RLHa_sub">${server}<!-- --> · <span class="O1RLHa_race">Asmodian</span></span></span></td><td class="B32I9a_num">${cp}</td><td class="B32I9a_num">${itemLevel}</td></tr>`
  const html = `<table>${row('xLautii', 'Vaizel', 482783, 1146)}${row('Dreger', 'Ariel', 294345, 3622)}${row('Falc&#xE3;o', 'Lady Siel', 265245, 3445)}</table>`

  it('lê nome e servidor e ordena por item level, não por CP', () => {
    expect(parseRanking(html)).toEqual([
      { server: 'ariel', name: 'Dreger' },
      { server: 'lady-siel', name: 'Falcão' },
      { server: 'vaizel', name: 'xLautii' },
    ])
    expect(parseRanking('<html>manutenção</html>')).toEqual([])
    expect(parseRanking('<tr data-k="quebrado"><td>x</td></tr>')).toEqual([])
  })

  it('pega o id pela busca oficial, no servidor certo; quem não aparece fica de fora', async () => {
    vi.stubGlobal('fetch', async (input: string) => {
      const url = new URL(input)
      if (url.hostname === 'metabot.gg') return new Response(html)
      const list =
        url.searchParams.get('keyword') === 'Dreger'
          ? [
              { characterId: 'siel%3D', name: '<strong>Dreger</strong>', serverId: 1401, serverName: 'Siel' },
              { characterId: 'ariel%3D', name: '<strong>Dreger</strong>', serverId: 1406, serverName: 'Ariel' },
            ]
          : []
      return Response.json({ list })
    })
    expect(await readRanking('la', 'Assassin')).toEqual([{ serverId: 1406, id: 'ariel=', name: 'Dreger' }])
  })
})
