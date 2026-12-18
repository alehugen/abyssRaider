import { prepareLogDraft, type RaidLogDraft, type RaidLogRepository } from '../domain/RaidLog'

export interface SaveRaidLogInput {
  partyId: string
  /** `imagePath`: o print que continua no log (null se foi tirado ou é novo). */
  draft: RaidLogDraft
  /** Editando: o id do log. */
  id?: string
  /** Print novo, já comprimido. */
  newImage?: Blob | null
  /** Editando: o print que o log tinha antes. */
  previousImagePath?: string | null
}

/**
 * Valida, sobe o print novo e grava. Se o banco recusar, o print novo é apagado; se gravou,
 * o print antigo que saiu do log é apagado (falhar aí não desfaz o log: o print fica órfão).
 */
export async function saveRaidLog(repo: RaidLogRepository, input: SaveRaidLogInput, now = new Date()): Promise<string> {
  const { partyId, id, newImage, previousImagePath } = input
  // Valida com um caminho provisório: o print ainda não subiu.
  const clean = prepareLogDraft(newImage ? { ...input.draft, imagePath: 'pending' } : input.draft, now)

  const uploaded = newImage ? await repo.uploadImage(partyId, newImage) : null
  const final = uploaded ? { ...clean, imagePath: uploaded } : clean

  let logId: string
  try {
    logId = await repo.save(partyId, final, id)
  } catch (e) {
    if (uploaded) await repo.removeImage(uploaded).catch(() => {})
    throw e
  }

  if (previousImagePath && previousImagePath !== final.imagePath) {
    await repo.removeImage(previousImagePath).catch(() => {})
  }
  return logId
}
