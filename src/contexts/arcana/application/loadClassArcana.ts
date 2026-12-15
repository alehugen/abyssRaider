import { buildCatalog, type ArcanaCatalogSource, type ClassArcana } from '../domain/ArcanaCatalog'

/** O que o simulador sabe da classe; null enquanto não há tops coletados dela. */
export async function loadClassArcana(source: ArcanaCatalogSource, className: string): Promise<ClassArcana | null> {
  const { cards, skills } = await source.observe(className)
  return buildCatalog(cards, skills)
}
