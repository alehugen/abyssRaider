import { currentLocale } from '@/shared/i18n'
import type { Gear, Skill } from '../domain/CharacterBuild'

/**
 * A tabela class_tops como a coleta grava (api/_lib/tops.ts). Lida pelos tops do Caminho de
 * Fortalecimento e pelo catálogo do simulador de arcanas: os dois usam daqui.
 */

/** A coleta é semanal: quem passou disso sumiu do armory (renomeado, transferido). */
const MAX_AGE_DAYS = 21

/** Corte de `synced_at` para só ler tops ainda no armory. */
export const freshSince = (): string => new Date(Date.now() - MAX_AGE_DAYS * 86_400_000).toISOString()

/** Coluna `names` só no idioma da tela ("pt", "en" ou "es"), para o select. */
export const namesColumn = (): string => `names:names->${currentLocale().slice(0, 2)}`

/** Espelho de StoredBuild e StoredNames em api/_lib/tops.ts (quem grava). */
export interface StoredBuild {
  equipment: Array<
    Omit<Gear, 'name'> & {
      level: number | null
      /** Ausente nas builds coletadas antes de 03/12. */
      lines?: Array<{ id: string; value: string }>
      skills: Array<{ id: number; icon: string | null; level: number }>
      set: string | null
    }
  >
  skills: Array<Omit<Skill, 'name'>>
  boards: Array<{ id: number; open: number[] }>
}
export interface StoredNames {
  items: Record<string, string>
  skills: Record<string, string>
  stats?: Record<string, string>
  categories: Record<string, string>
  sets: Record<string, { name: string; bonuses: Array<{ pieces: number; effects: string[] }> }>
}

