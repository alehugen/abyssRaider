/** Raridade dos itens do jogo como classe CSS (as cores ficam em app/styles/main.css). */
const GRADE_CLASS: Record<string, string> = {
  Common: 'grade-common',
  Rare: 'grade-rare',
  Legend: 'grade-legend',
  Unique: 'grade-unique',
  Epic: 'grade-epic',
  Special: 'grade-special',
  Mythic: 'grade-mythic',
}

/** Classe CSS da raridade (define --grade e --grade-ink). */
export function gradeClass(grade: string): string {
  return GRADE_CLASS[grade] ?? 'grade-common'
}
