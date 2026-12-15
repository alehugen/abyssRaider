const GAME_DATA = 'https://assets.playnccdn.com/static-aion2-gamedata/'

/**
 * Imagem do jogo pelo endereço do app: só assim ela entra no PDF (o servidor do jogo não
 * manda CORS). /game-icons é um rewrite da Vercel (vercel.json) e um proxy no `npm run dev`
 * (vite.config.ts) para a pasta de dados do jogo: sem função serverless.
 */
export function proxiedIcon(src: string | null): string | null {
  if (!src?.startsWith(GAME_DATA)) return src
  return `/game-icons/${src.slice(GAME_DATA.length)}`
}
