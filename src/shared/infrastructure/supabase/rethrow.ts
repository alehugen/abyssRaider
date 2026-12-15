import { DomainError } from '@/shared/domain/DomainError'

export interface SupabaseError {
  code?: string
  message: string
}

/**
 * Erro do Supabase nos repositórios. Regra do banco (raise exception, errcode P0001) já vem
 * em português e vira DomainError; o resto sobe como veio (errorMessage traduz o que conhece).
 * `special` trata um caso do contexto antes (ex.: índice único violado = "já existe").
 */
export function rethrow(error: SupabaseError, special?: (error: SupabaseError) => DomainError | undefined): never {
  const mapped = special?.(error)
  if (mapped) throw mapped
  if (error.code === 'P0001') throw new DomainError('db.rule', error.message)
  throw error
}
