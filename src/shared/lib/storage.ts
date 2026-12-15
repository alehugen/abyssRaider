/**
 * localStorage sem quebrar quando ele não existe ou está bloqueado (aba anônima do Safari,
 * cota cheia, cookies desligados): lê null e a gravação vale só nesta visita.
 */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* sem storage: vale só nesta visita */
  }
}
