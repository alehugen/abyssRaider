/**
 * Só a resposta mais recente vale (troca de tela, de idioma ou de conta no meio da consulta).
 *
 *   const requests = createLatest()
 *   async function load() {
 *     const isLatest = requests.begin()
 *     const data = await fetch...
 *     if (!isLatest()) return // chegou depois de outra: descarta
 *   }
 *
 * `invalidate()` descarta as que estão em andamento sem começar outra.
 */
export function createLatest() {
  let current = 0
  return {
    begin(): () => boolean {
      const mine = ++current
      return () => mine === current
    },
    invalidate(): void {
      current++
    },
  }
}
