/** Imagem do jogo pelo endereço do app (api/aion/icon): só assim ela entra no PDF. */
export function proxiedIcon(src: string | null): string | null {
  if (!src?.startsWith('https://assets.playnccdn.com/')) return src
  return `/api/aion/icon?src=${encodeURIComponent(src)}`
}
