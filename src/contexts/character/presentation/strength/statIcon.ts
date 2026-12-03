import {
  PhCircle,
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

/** Nomes como a API devolve (sempre pt-BR). O primeiro que casar vale. */
const ICONS: ReadonlyArray<[RegExp, Component]> = [
  [/^PV/, PhHeart],
  [/^PM/, PhDrop],
  [/Recarga/, PhTimer],
  [/^Velocidade/, PhLightning],
  [/^Defesa/, PhShield],
  [/^(Resistência|Tolerância)/, PhShieldCheck],
  [/^Evasão/, PhWind],
  [/^Precisão/, PhTarget],
  [/^Acerto/, PhCrosshair],
  [/^Ataque/, PhSword],
  [/^(Amplificação|Aumento)/, PhFire],
]

/** Ícone de um efeito de atributo do Daevanion ("PV +100"). */
export function statIcon(effect: string): Component {
  return ICONS.find(([re]) => re.test(effect))?.[1] ?? PhCircle
}
