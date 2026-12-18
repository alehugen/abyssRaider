/**
 * Reduz o print antes de subir: até 1600 px no lado maior, em WebP (JPEG onde o navegador
 * não gera WebP). Um print de tela cheia cai para ~200-400 KB e cabe folgado no bucket.
 */
import { DomainError } from '@/shared/domain/DomainError'

const MAX_SIDE = 1600
const QUALITY = 0.8

const unreadable = () => new DomainError('raidlogs.image_invalid', 'Não foi possível ler a imagem. Use PNG, JPG ou WebP.')

export async function compressImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => Promise.reject(unreadable()))
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY))
  const webp = await encode('image/webp')
  // Sem suporte a WebP o navegador devolve PNG (pesado): usa JPEG.
  if (webp?.type === 'image/webp') return webp
  const jpeg = await encode('image/jpeg')
  if (!jpeg) throw unreadable()
  return jpeg
}
