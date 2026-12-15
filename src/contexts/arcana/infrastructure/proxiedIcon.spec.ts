import { describe, expect, it } from 'vitest'
import { proxiedIcon } from './proxiedIcon'

describe('proxiedIcon', () => {
  it('imagem do jogo passa pelo endereço do app', () => {
    const icon = 'https://assets.playnccdn.com/static-aion2-gamedata/resources/Icon a.png'
    expect(proxiedIcon(icon)).toBe(`/api/aion/icon?src=${encodeURIComponent(icon)}`)
  })

  it('o resto fica como está (já é do app, ou não há imagem)', () => {
    expect(proxiedIcon('/class/cleric.webp')).toBe('/class/cleric.webp')
    expect(proxiedIcon(null)).toBeNull()
  })
})
