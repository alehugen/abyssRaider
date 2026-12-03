import { expect, it, vi } from 'vitest'
import type { Gear } from '../domain/CharacterBuild'
import { HttpCharacterDirectory } from './HttpCharacterDirectory'

it('build, peça e tabuleiros são pedidos no idioma da tela', async () => {
  let locale = 'pt-BR'
  const fetchFn = vi.fn(async (_: RequestInfo | URL) => Response.json({ build: null, item: {}, boards: [] }))
  const directory = new HttpCharacterDirectory('/api/aion', fetchFn, () => locale)
  const ref = { region: 'la' as const, serverId: 1401, id: 'a=' }
  await directory.build(ref)
  locale = 'en'
  await directory.build(ref)
  await directory.gear(ref, { itemId: 1, slot: 1, enchantLevel: 0 } as Gear)
  await directory.boards(ref, [41, 42])
  const langs = fetchFn.mock.calls.map(([url]) => new URL(String(url), 'https://app').searchParams.get('lang'))
  expect(langs).toEqual(['pt-BR', 'en', 'en', 'en'])
})
