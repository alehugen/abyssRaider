import { layoutPages } from '../domain/pdfLayout'

/** A4 retrato, em mm. */
const PAGE = { width: 210, height: 297, margin: 12, gap: 5 }

/** Espera as imagens carregarem; as "lazy" fora da tela só carregam se virarem "eager". */
async function imagesReady(root: HTMLElement): Promise<void> {
  const images = [...root.querySelectorAll('img')]
  for (const img of images) img.loading = 'eager'
  await Promise.all(
    images.map((img) =>
      img.complete
        ? null
        : new Promise((done) => {
            img.addEventListener('load', done, { once: true })
            img.addEventListener('error', done, { once: true })
          }),
    ),
  )
}

/**
 * Gera e baixa um PDF com os blocos `[data-pdf-block]` de `sheet`, um abaixo do outro, sem
 * cortar nenhum entre páginas. As bibliotecas só são baixadas na hora de exportar.
 * As imagens precisam ser do mesmo endereço do app (proxiedIcon), senão saem em branco.
 */
export async function exportPdf(sheet: HTMLElement, fileName: string): Promise<void> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')])
  await imagesReady(sheet)
  await document.fonts?.ready

  const canvases: HTMLCanvasElement[] = []
  for (const block of sheet.querySelectorAll<HTMLElement>('[data-pdf-block]')) {
    canvases.push(await html2canvas(block, { scale: 2, useCORS: true, backgroundColor: null, logging: false }))
  }

  const width = PAGE.width - 2 * PAGE.margin
  const heights = canvases.map((c) => (c.height * width) / c.width)
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  layoutPages(heights, { height: PAGE.height - 2 * PAGE.margin, gap: PAGE.gap }).forEach((page, i) => {
    if (i > 0) pdf.addPage()
    for (const { block, y, scale } of page) {
      const w = width * scale
      pdf.addImage(canvases[block]!, 'PNG', PAGE.margin + (width - w) / 2, PAGE.margin + y, w, heights[block]! * scale)
    }
  })
  pdf.save(fileName)
}

/** Nome de arquivo sem os caracteres que Windows e macOS recusam. */
export function pdfFileName(name: string): string {
  return `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'arcanas'}.pdf`
}
