import { AionApiError, characterEndpoint, getItem, isPositiveInt } from '../_lib/aion.js'

/** GET /api/aion/item?region=eu&serverId=1313&id=<characterId>&itemId=1&slot=1&enchant=15: uma peça equipada. */
export function GET(request: Request): Promise<Response> {
  return characterEndpoint(request, 300, async (ref, params) => {
    const itemId = Number(params.get('itemId'))
    const slot = Number(params.get('slot'))
    const enchantLevel = Number(params.get('enchant') ?? 0)
    if (!isPositiveInt(itemId)) throw new AionApiError('Item inválido', 400)
    if (!isPositiveInt(slot) || slot > 99) throw new AionApiError('Slot inválido', 400)
    if (!Number.isInteger(enchantLevel) || enchantLevel < 0 || enchantLevel > 30) throw new AionApiError('Encantamento inválido', 400)
    const item = await getItem({ ...ref, itemId, slot, enchantLevel })
    return item && { item }
  })
}
