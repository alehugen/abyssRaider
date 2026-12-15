import { describe, expect, it } from 'vitest'
import { layoutPages } from './pdfLayout'

// Página de 100 de altura útil, 10 de espaço entre blocos.
const PAGE = { height: 100, gap: 10 }

describe('layoutPages', () => {
  it('empilha os blocos na mesma página enquanto cabem', () => {
    expect(layoutPages([30, 40, 10], PAGE)).toEqual([
      [
        { block: 0, y: 0, scale: 1 },
        { block: 1, y: 40, scale: 1 },
        { block: 2, y: 90, scale: 1 },
      ],
    ])
  })

  it('bloco que não cabe no resto da página vai inteiro para a próxima', () => {
    expect(layoutPages([60, 50, 30], PAGE)).toEqual([
      [{ block: 0, y: 0, scale: 1 }],
      [
        { block: 1, y: 0, scale: 1 },
        { block: 2, y: 60, scale: 1 },
      ],
    ])
  })

  it('bloco maior que a página ganha uma página só e é reduzido para caber', () => {
    expect(layoutPages([20, 200, 20], PAGE)).toEqual([
      [{ block: 0, y: 0, scale: 1 }],
      [{ block: 1, y: 0, scale: 0.5 }],
      [{ block: 2, y: 0, scale: 1 }],
    ])
  })

  it('sem blocos, nenhuma página', () => {
    expect(layoutPages([], PAGE)).toEqual([])
  })
})
