import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AionCharacter } from './aion.js'
import { handleCollect, parseCollectRequest, readTop, type CollectDeps } from './tops.js'

const ref = { region: 'la' as const, serverId: 1406, id: 'abc=' }
const post = (body: unknown, auth = 'Bearer s3cret') =>
  new Request('https://app/api/tops/collect', { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) })
const top = { character: { id: 'abc=' } as AionCharacter, build: { equipment: [], skills: [], boards: [] } }
const deps = (over: Partial<CollectDeps> = {}): CollectDeps => ({
  secret: 's3cret',
  read: vi.fn(async () => top),
  save: vi.fn(async () => {}),
  ...over,
})

describe('handleCollect', () => {
  it('sem o segredo certo não lê nada', async () => {
    const d = deps()
    expect((await handleCollect(post({ characters: [ref] }, 'Bearer outro'), d)).status).toBe(401)
    expect((await handleCollect(post({ characters: [ref] }), deps({ secret: undefined }))).status).toBe(401)
    expect(d.read).not.toHaveBeenCalled()
  })

  it('um que falha ou sumiu não impede os outros', async () => {
    const d = deps({
      read: vi.fn().mockRejectedValueOnce(new Error('429')).mockResolvedValueOnce(null).mockResolvedValueOnce(top),
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await handleCollect(post({ characters: [ref, ref, ref] }), d)
    expect(await res.json()).toEqual({ saved: 1, missing: 1, failed: 1 })
    expect(d.save).toHaveBeenCalledTimes(1)
  })

  it('recusa corpo fora do formato', () => {
    expect(parseCollectRequest({ characters: [ref] })).toEqual([ref])
    expect(parseCollectRequest({ characters: [] })).toBeNull()
    expect(parseCollectRequest({ characters: [ref, ref, ref, ref] })).toBeNull()
    expect(parseCollectRequest({ characters: [{ ...ref, region: 'kr' }] })).toBeNull()
    expect(parseCollectRequest({ characters: [null] })).toBeNull()
  })
})

describe('readTop', () => {
  afterEach(() => vi.unstubAllGlobals())

  const api = (itemStatus = 200) =>
    vi.stubGlobal('fetch', async (input: string) => {
      const url = new URL(input)
      if (url.pathname.endsWith('/equipment/item')) {
        return Response.json({ id: 9, level: 102, categoryName: 'Adaga' }, { status: itemStatus })
      }
      if (url.pathname.endsWith('/equipment')) {
        return Response.json({
          equipment: { equipmentList: [{ slotPos: 1, slotPosName: 'MainHand', id: 9, name: 'Adaga', grade: 'Unique', enchantLevel: 15, exceedLevel: 5 }] },
          skill: { skillList: [{ id: 1, name: 'Emboscada', category: 'Active', skillLevel: 21, acquired: 1 }] },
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

  it('guarda peças com o nível, skills e só os nós abertos', async () => {
    api()
    const { character, build } = (await readTop(ref))!
    expect(character.name).toBe('Dreger')
    expect(build.equipment[0]).toMatchObject({ slotName: 'MainHand', exceedLevel: 5, level: 102, category: 'Adaga', set: null })
    expect(build.skills).toEqual([{ name: 'Emboscada', icon: null, level: 21 }])
    expect(build.boards).toEqual([{ id: 41, open: [5] }])
  })

  it('peça que não carrega derruba a leitura inteira (nada de build pela metade)', async () => {
    api(500)
    await expect(readTop(ref)).rejects.toThrow()
  })
})
