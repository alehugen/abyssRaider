import { describe, expect, it, vi } from 'vitest'
import type { RaidLogDraft, RaidLogRepository } from '../domain/RaidLog'
import { saveRaidLog } from './saveRaidLog'

const draft = (over: Partial<RaidLogDraft> = {}): RaidLogDraft => ({
  bossId: 'ludra-rahu',
  difficulty: 'normal',
  foughtAt: '2026-12-18T21:00:00Z',
  durationSeconds: null,
  url: null,
  imagePath: null,
  note: null,
  entries: [{ characterId: 'c1', dps: null }],
  ...over,
})

function fakeRepo(over: Partial<RaidLogRepository> = {}) {
  return {
    listBosses: vi.fn(),
    listForParty: vi.fn(),
    listMine: vi.fn(),
    save: vi.fn(async () => 'log1'),
    remove: vi.fn(),
    uploadImage: vi.fn(async () => 'p1/new.webp'),
    removeImage: vi.fn(async () => {}),
    imageUrl: vi.fn(),
    importReport: vi.fn(),
    getReport: vi.fn(),
    removeReport: vi.fn(),
    ...over,
  } satisfies RaidLogRepository
}

const NOW = new Date('2026-12-18T22:00:00Z')
const image = new Blob(['x'], { type: 'image/webp' })

describe('saveRaidLog', () => {
  it('sobe o print e grava com o caminho dele', async () => {
    const repo = fakeRepo()
    const id = await saveRaidLog(repo, { partyId: 'p1', draft: draft(), newImage: image }, NOW)

    expect(id).toBe('log1')
    expect(repo.uploadImage).toHaveBeenCalledWith('p1', image)
    expect(repo.save).toHaveBeenCalledWith('p1', expect.objectContaining({ imagePath: 'p1/new.webp' }), undefined)
  })

  it('valida antes de subir o print', async () => {
    const repo = fakeRepo()
    await expect(
      saveRaidLog(repo, { partyId: 'p1', draft: draft({ entries: [] }), newImage: image }, NOW),
    ).rejects.toMatchObject({ code: 'raidlogs.entries_required' })
    expect(repo.uploadImage).not.toHaveBeenCalled()
  })

  it('sem link nem print não grava', async () => {
    const repo = fakeRepo()
    await expect(saveRaidLog(repo, { partyId: 'p1', draft: draft() }, NOW)).rejects.toMatchObject({
      code: 'raidlogs.attachment_required',
    })
  })

  it('o banco recusou: apaga o print que acabou de subir', async () => {
    const repo = fakeRepo({ save: vi.fn(async () => Promise.reject(new Error('x'))) })
    await expect(saveRaidLog(repo, { partyId: 'p1', draft: draft(), newImage: image }, NOW)).rejects.toThrow('x')
    expect(repo.removeImage).toHaveBeenCalledWith('p1/new.webp')
  })

  it('editando com print novo: apaga o antigo depois de gravar', async () => {
    const repo = fakeRepo()
    await saveRaidLog(
      repo,
      { partyId: 'p1', id: 'log1', draft: draft({ imagePath: 'p1/old.webp' }), newImage: image, previousImagePath: 'p1/old.webp' },
      NOW,
    )
    expect(repo.save).toHaveBeenCalledWith('p1', expect.objectContaining({ imagePath: 'p1/new.webp' }), 'log1')
    expect(repo.removeImage).toHaveBeenCalledWith('p1/old.webp')
  })

  it('editando sem mexer no print: não apaga nada', async () => {
    const repo = fakeRepo()
    await saveRaidLog(
      repo,
      { partyId: 'p1', id: 'log1', draft: draft({ imagePath: 'p1/old.webp' }), previousImagePath: 'p1/old.webp' },
      NOW,
    )
    expect(repo.removeImage).not.toHaveBeenCalled()
  })

  it('tirou o print na edição (ficou o link): apaga o antigo', async () => {
    const repo = fakeRepo()
    await saveRaidLog(
      repo,
      { partyId: 'p1', id: 'log1', draft: draft({ url: 'https://shugo.gg/x' }), previousImagePath: 'p1/old.webp' },
      NOW,
    )
    expect(repo.removeImage).toHaveBeenCalledWith('p1/old.webp')
  })

  it('falha ao apagar o print antigo não desfaz o log salvo', async () => {
    const repo = fakeRepo({ removeImage: vi.fn(async () => Promise.reject(new Error('storage'))) })
    await expect(
      saveRaidLog(repo, { partyId: 'p1', id: 'log1', draft: draft({ url: 'https://shugo.gg/x' }), previousImagePath: 'p1/old.webp' }, NOW),
    ).resolves.toBe('log1')
  })
})
