import { describe, expect, it } from 'vitest'
import { proxiedIcon } from './proxiedIcon'

describe('proxiedIcon', () => {
  it('imagem do jogo passa pelo endereço do app (/game-icons, rewrite da Vercel)', () => {
    expect(proxiedIcon('https://assets.playnccdn.com/static-aion2-gamedata/resources/Icon_Arcana_Card_Grail_u_PveSet2.png')).toBe(
      '/game-icons/resources/Icon_Arcana_Card_Grail_u_PveSet2.png',
    )
  })

  it('o resto fica como está (já é do app, de outra pasta, ou não há imagem)', () => {
    expect(proxiedIcon('/class/cleric.webp')).toBe('/class/cleric.webp')
    expect(proxiedIcon('https://assets.playnccdn.com/outra-pasta/a.png')).toBe('https://assets.playnccdn.com/outra-pasta/a.png')
    expect(proxiedIcon(null)).toBeNull()
  })
})
