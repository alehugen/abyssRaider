/** Onde cada bloco entra no PDF: página, altura (`y`) e redução (`scale`, 1 = tamanho normal). */
export interface PlacedBlock {
  block: number
  y: number
  scale: number
}

/**
 * Distribui blocos (alturas na mesma unidade da página) pelas páginas, sem cortar nenhum:
 * o que não cabe no resto da página vai inteiro para a próxima, e um bloco maior que a
 * página fica sozinho numa página, reduzido para caber.
 */
export function layoutPages(heights: readonly number[], page: { height: number; gap: number }): PlacedBlock[][] {
  const pages: PlacedBlock[][] = []
  let current: PlacedBlock[] | null = null
  let y = 0
  heights.forEach((height, block) => {
    if (height > page.height) {
      pages.push([{ block, y: 0, scale: page.height / height }])
      current = null
      return
    }
    if (!current || y + height > page.height) {
      current = []
      pages.push(current)
      y = 0
    }
    current.push({ block, y, scale: 1 })
    y += height + page.gap
  })
  return pages
}
