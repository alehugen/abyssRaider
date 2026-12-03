import {
  PhCrosshair,
  PhDrop,
  PhFire,
  PhHeart,
  PhLightning,
  PhShield,
  PhShieldCheck,
  PhSword,
  PhTarget,
  PhTimer,
  PhWind,
} from '@phosphor-icons/vue'
import type { Component } from 'vue'

/** Nomes como a API devolve, em português, inglês e espanhol. O primeiro que casar vale. */
const ICONS: ReadonlyArray<[RegExp, Component]> = [
  [/^(PV|HP|Puntos de Vida)/, PhHeart],
  [/^(PM|MP|Puntos de Maná)/, PhDrop],
  [/Recarga|Cooldown|Enfriamiento/, PhTimer],
  [/Velocidad|Speed/, PhLightning],
  [/Resist|Toler/, PhShieldCheck],
  [/Amplifica|Aumento|Boost/, PhFire],
  [/Evas/, PhWind],
  [/Precis|Accuracy/, PhTarget],
  [/Defes|Defen/, PhShield],
  [/Ataque|Attack/, PhSword],
]

/** Ícone de um efeito de atributo do Daevanion ("PV +100"); sem regra própria, acerto/crítico. */
export function statIcon(effect: string): Component {
  return ICONS.find(([re]) => re.test(effect))?.[1] ?? PhCrosshair
}
