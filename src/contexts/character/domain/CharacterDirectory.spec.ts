import { describe, expect, it } from 'vitest'
import { characterKey, parseCharacterKey } from './CharacterDirectory'

describe('characterKey', () => {
  it('vai e volta, inclusive com ":" no id do jogo', () => {
    const ref = { region: 'la' as const, serverId: 2401, id: 'abc:def=' }
    expect(characterKey(ref)).toBe('la:2401:abc:def=')
    expect(parseCharacterKey(characterKey(ref))).toEqual(ref)
  })

  it('o que não é chave vira null', () => {
    for (const value of [undefined, '', 'top3', 'kr:1:a', 'la:0:a', 'la:x:a', 'la:2401:', ['la:2401:a']]) {
      expect(parseCharacterKey(value)).toBeNull()
    }
  })
})
