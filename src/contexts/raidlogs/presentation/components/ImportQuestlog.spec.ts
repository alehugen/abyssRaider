import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getContainer, overrideContainer } from '@/app/container'
import type { RaidReport, ReportFight } from '../../domain/RaidReport'
import ImportQuestlog from './ImportQuestlog.vue'

const URL_ = 'https://questlog.gg/aion-2/combat-logs/reports/01a2865c-a86c-7aed-993a-f63f06fa9247'

const player = (name: string, aionId: string, dps: number, percentile: number | null = null) => ({
  name,
  server: 1402,
  aionId,
  className: 'Gladiator',
  dps,
  percentile,
})
const fight = (id: string, boss: string, startedAt: string, killed: boolean, players = [player('Ana', 'a1', 150000, 98)]): ReportFight => ({
  id,
  boss,
  dungeon: 'Abyssal Forge: Ludra',
  difficulty: 'normal',
  startedAt,
  durationMs: 533_000,
  killed,
  damage: 194_500_000,
  dps: 364_800,
  players,
})
const REPORT: RaidReport = {
  id: '01a2865c-a86c-7aed-993a-f63f06fa9247',
  title: 'Abyssal Forge: Ludra',
  region: 'la',
  startedAt: '2026-12-17T22:55:51Z',
  endedAt: '2026-12-17T23:35:50Z',
  clearMs: 2_131_266,
  fights: [
    fight('f0', 'Central Abyss Fusion Reactor', '2026-12-17T22:56:00Z', true),
    fight('f1', 'Eternal Ludra', '2026-12-17T23:10:00Z', false, [player('Bia', 'b1', 5000)]),
    fight('f2', 'Eternal Ludra', '2026-12-17T23:22:00Z', true, [player('Ana', 'a1', 57074, 81), player('Bia', 'b1', 48724, 41)]),
  ],
}

let wrapper: VueWrapper | null = null
beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function setup(fetchReport = vi.fn(async () => REPORT), readPasted = vi.fn(async () => REPORT)) {
  overrideContainer({
    questlogSource: { fetchReport, readPasted },
    characterRepository: { ...getContainer().characterRepository, listByOwner: async () => [] },
  })
  const importReport = vi.fn(async () => {})
  wrapper = mount(ImportQuestlog, {
    props: { partyAionIds: ['a1', 'zz'], importReport },
    global: { stubs: { ClassIcon: true } },
  })
  return { fetchReport, readPasted, importReport }
}

const search = async (url: string) => {
  await wrapper!.get('#questlog-url').setValue(url)
  await wrapper!.get('form').trigger('submit')
  await flushPromises()
}

describe('ImportQuestlog', () => {
  it('link que não é de relatório do questlog nem busca', async () => {
    const { fetchReport } = setup()
    await search('https://shugo.gg/log/1')
    expect(wrapper!.get('[role="alert"]').text()).toContain('questlog.gg')
    expect(fetchReport).not.toHaveBeenCalled()
  })

  it('busca, mostra o relatório com o kill de cada chefe e importa com o link buscado', async () => {
    const { fetchReport, importReport } = setup()
    await search(` ${URL_} `)

    expect(fetchReport).toHaveBeenCalledWith(URL_)
    const text = wrapper!.text()
    expect(text).toContain('2 kills')
    expect(text).toContain('1 wipe')
    expect(text).toContain('concluída em 35:31')
    // Aba aberta: o último chefe, no kill (tentativa 2), com os jogadores do kill.
    expect(text).toContain('Tentativa 2 · Kill')
    expect(text).toContain('1 personagem da party no relatório')

    const button = wrapper!.findAll('button').find((b) => b.text().includes('Importar para a party'))!
    await button.trigger('click')
    await flushPromises()
    expect(importReport).toHaveBeenCalledWith(URL_, REPORT)
    expect(wrapper!.emitted('done')).toBeTruthy()
  })

  it('erro do questlog aparece e não mostra prévia', async () => {
    setup(vi.fn(async () => Promise.reject({ name: 'HttpError', status: 404, message: 'Relatório não encontrado no questlog.gg (pode ser privado ou ter sido apagado).' })))
    await search(URL_)
    expect(wrapper!.get('[role="alert"]').text()).toBe('Relatório não encontrado no questlog.gg (pode ser privado ou ter sido apagado).')
    expect(wrapper!.text()).not.toContain('Importar para a party')
    expect(wrapper!.find('#questlog-data').exists()).toBe(false)
  })

  it('questlog barrou a busca: abre os dados no navegador, cola e importa', async () => {
    const blocked = { name: 'HttpError', status: 502, message: 'O questlog.gg está com problema (erro 403). Tente mais tarde.' }
    const { readPasted, importReport } = setup(vi.fn(async () => Promise.reject(blocked)))
    await search(URL_)
    expect(wrapper!.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper!.text()).toContain('não deixou o app buscar')

    const open = wrapper!.get('a[target="_blank"]')
    expect(decodeURIComponent(open.attributes('href')!)).toBe(
      'https://questlog.gg/aion-2/api/trpc/combatLog.reports.report?input={"id":"01a2865c-a86c-7aed-993a-f63f06fa9247"}',
    )
    await wrapper!.get('#questlog-data').setValue('{"result":{"data":{}}}')
    await wrapper!.findAll('button').find((b) => b.text().includes('Ler dados'))!.trigger('click')
    await flushPromises()

    expect(readPasted).toHaveBeenCalledWith(URL_, '{"result":{"data":{}}}')
    expect(wrapper!.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper!.find('#questlog-data').exists()).toBe(false)
    await wrapper!.findAll('button').find((b) => b.text().includes('Importar para a party'))!.trigger('click')
    await flushPromises()
    expect(importReport).toHaveBeenCalledWith(URL_, REPORT)
  })

  it('colar vazio avisa sem chamar o servidor', async () => {
    const { readPasted } = setup(vi.fn(async () => Promise.reject({ name: 'HttpError', status: 502, message: 'erro 403' })))
    await search(URL_)
    await wrapper!.findAll('button').find((b) => b.text().includes('Ler dados'))!.trigger('click')
    await flushPromises()
    expect(readPasted).not.toHaveBeenCalled()
    expect(wrapper!.get('[role="alert"]').text()).toContain('Cole')
  })
})
