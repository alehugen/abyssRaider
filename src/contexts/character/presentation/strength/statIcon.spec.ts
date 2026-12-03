import { expect, it } from 'vitest'
import { statIcon } from './statIcon'

// O mesmo efeito como a API devolve em cada idioma (pt-BR, en-US, es-ES).
const EFFECTS = [
  ['Ataque Adicional +3', 'Attack Bonus +3', 'Ataque Adicional +3'],
  ['Acerto Crítico +10', 'Critical Hit +10', 'Crítico +10'],
  ['Resistência a Acerto Crítico +10', 'Critical Hit Resist +10', 'Resistencia Crítica +10'],
  ['PV +100', 'HP +100', 'Puntos de Vida +100'],
  ['Defesa Adicional +30', 'Defense Bonus +30', 'Defensa Adicional +30'],
  ['PM +50', 'MP +50', 'Puntos de Maná +50'],
  ['Redução de Tempo de Recarga +1.5%', 'Cooldown Reduction +1.5%', 'Reducción de Tiempo de Enfriamiento +1.5%'],
  ['Velocidade de Combate +1.5%', 'Combat Speed +1.5%', 'Velocidad de Hechizo +1.5%'],
  ['Tolerância a Dano +1.5%', 'Damage Tolerance +1.5%', 'Tolerancia a Daño +1.5%'],
  ['Amplificação de Dano Crítico +1.5%', 'Critical Damage Boost +1.5%', 'Amplificación de Daño Crítico +1.5%'],
  ['Acerto de Golpes Múltiplos +1.5%', 'Multi-hit Chance +1.5%', 'Acierto de Multigolpe +1.5%'],
  ['Precisão em JvA +5', 'PvE Accuracy +5', 'Precisión JcE +5'],
  ['Evasão em JvA +5', 'PvE Evasion +5', 'Evasión JcE +5'],
  ['Defesa contra Chefe +30', 'Boss Defense +30', 'Defensa de Jefe +30'],
  ['Aumento de Dano contra Chefe +1%', 'Boss Damage Boost +1%', 'Amplificación de Daño de Jefe +1%'],
]

it('o ícone é o mesmo nos três idiomas', () => {
  for (const [pt, en, es] of EFFECTS) {
    expect(statIcon(en!), en).toBe(statIcon(pt!))
    expect(statIcon(es!), es).toBe(statIcon(pt!))
  }
  expect(new Set(EFFECTS.map(([pt]) => statIcon(pt!))).size).toBe(11)
})
