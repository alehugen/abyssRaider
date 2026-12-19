/**
 * Mensagens que chegam prontas em português do banco (P0001), da nossa API (/api) e
 * de DomainError. O banco e a API continuam em pt-BR (o Discord também); aqui elas
 * são traduzidas para o idioma da tela. Cada '%' é um valor variável (nome, número)
 * e é repassado na mesma ordem.
 *
 * Mensagem nova no banco ou na API: acrescente aqui. Sem tradução, a tela mostra o
 * original em português.
 */
import { currentLocale } from './index'

type Entry = readonly [pt: string, en: string, es: string]

const ENTRIES: readonly Entry[] = [
  // ---- banco (raise exception) ----
  ['% já está na party.', '% is already in the party.', '% ya está en la party.'],
  ['% já foi convidado.', '% has already been invited.', '% ya fue invitado.'],
  ['% requer item level %.', '% requires item level %.', '% requiere item level %.'],
  ['A formação tem vaga ou membro inválido.', 'The lineup has an invalid slot or member.', 'La formación tiene un puesto o miembro inválido.'],
  [
    'A identidade do personagem (dono, região, servidor) não pode mudar.',
    "The character's identity (owner, region, server) can't change.",
    'La identidad del personaje (dueño, región, servidor) no puede cambiar.',
  ],
  ['A party já está completa (% vagas).', 'The party is already full (% slots).', 'La party ya está completa (% puestos).'],
  ['A party já está completa.', 'The party is already full.', 'La party ya está completa.'],
  [
    'A party mudou enquanto você olhava. Recarregue a página e avise de novo.',
    'The party changed while you were looking. Reload the page and announce again.',
    'La party cambió mientras mirabas. Recarga la página y avisa de nuevo.',
  ],
  ['Cada dia da recorrência tem um horário só.', 'Each day of the routine has only one time.', 'Cada día de la rutina tiene un solo horario.'],
  [
    'Configure os avisos no Discord (webhook do canal) antes de avisar.',
    'Set up Discord alerts (channel webhook) before announcing.',
    'Configura los avisos de Discord (webhook del canal) antes de avisar.',
  ],
  ['Convite não encontrado (pode ter sido cancelado).', 'Invite not found (it may have been cancelled).', 'Invitación no encontrada (puede haber sido cancelada).'],
  ['Disponibilidade inválida.', 'Invalid availability.', 'Disponibilidad inválida.'],
  ['Duas pessoas na mesma vaga.', 'Two people in the same slot.', 'Dos personas en el mismo puesto.'],
  ['Escolha um horário no futuro.', 'Pick a time in the future.', 'Elige un horario en el futuro.'],
  ['Essa mudança na party não é permitida.', "That party change isn't allowed.", 'Ese cambio en la party no está permitido.'],
  [
    'Esta party foi finalizada: ela fica só como histórico.',
    'This party is finished: it stays only as history.',
    'Esta party fue finalizada: queda solo como historial.',
  ],
  ['Esta party já foi finalizada.', 'This party is already finished.', 'Esta party ya fue finalizada.'],
  [
    'Esta party é da região %; o personagem é de outra região.',
    'This party is in region %; the character is from another region.',
    'Esta party es de la región %; el personaje es de otra región.',
  ],
  ['Esta raid já começou.', 'This raid has already started.', 'Esta raid ya empezó.'],
  ['Este jogador já tem um personagem nesta party.', 'This player already has a character in this party.', 'Este jugador ya tiene un personaje en esta party.'],
  [
    'Este personagem já está (ou já pediu para entrar) nesta party.',
    'This character is already in (or already asked to join) this party.',
    'Este personaje ya está (o ya pidió entrar) en esta party.',
  ],
  ['Este personagem já está na party.', 'This character is already in the party.', 'Este personaje ya está en la party.'],
  ['Este santuário não está aberto.', "This sanctuary isn't open.", 'Este santuario no está abierto.'],
  ['Faixas demais: no máximo 42 por semana.', 'Too many time ranges: at most 42 per week.', 'Demasiadas franjas: como máximo 42 por semana.'],
  ['Faça login para salvar a disponibilidade.', 'Sign in to save your availability.', 'Inicia sesión para guardar tu disponibilidad.'],
  ['Faça login.', 'Sign in.', 'Inicia sesión.'],
  ['Formação inválida.', 'Invalid lineup.', 'Formación inválida.'],
  ['Fuso horário inválido: %.', 'Invalid time zone: %.', 'Zona horaria inválida: %.'],
  ['Há faixas sobrepostas no mesmo dia.', 'There are overlapping time ranges on the same day.', 'Hay franjas superpuestas en el mismo día.'],
  [
    'Limite de 10 parties ativas por líder. Finalize ou exclua alguma.',
    'Limit of 10 active parties per leader. Finish or delete one.',
    'Límite de 10 parties activas por líder. Finaliza o elimina alguna.',
  ],
  ['Limite de 12 personagens por conta.', 'Limit of 12 characters per account.', 'Límite de 12 personajes por cuenta.'],
  [
    'Limite de 50 simulações por conta. Exclua alguma para salvar outra.',
    'Limit of 50 simulations per account. Delete one to save another.',
    'Límite de 50 simulaciones por cuenta. Elimina alguna para guardar otra.',
  ],
  [
    'O líder não pode sair da própria party; para encerrar, exclua a party.',
    "The leader can't leave their own party; to end it, delete the party.",
    'El líder no puede salir de su propia party; para terminarla, elimina la party.',
  ],
  ['O nome da party precisa ter de 2 a 40 caracteres.', 'The party name must be 2 to 40 characters.', 'El nombre de la party debe tener de 2 a 40 caracteres.'],
  ['O nome da party precisa ter de 2 a 40 letras.', 'The party name must be 2 to 40 characters.', 'El nombre de la party debe tener de 2 a 40 caracteres.'],
  ['Personagem não encontrado na sua conta.', 'Character not found in your account.', 'Personaje no encontrado en tu cuenta.'],
  ['Personagem não encontrado.', 'Character not found.', 'Personaje no encontrado.'],
  ['Recorrência inválida.', 'Invalid routine.', 'Rutina inválida.'],
  [
    'Recorrência inválida: escolha dias da semana e horários (HH:MM).',
    'Invalid routine: pick weekdays and times (HH:MM).',
    'Rutina inválida: elige días de la semana y horarios (HH:MM).',
  ],
  ['Salve o webhook antes de testar.', 'Save the webhook before testing.', 'Guarda el webhook antes de probar.'],
  ['Só membros da party podem confirmar presença.', 'Only party members can RSVP.', 'Solo los miembros de la party pueden confirmar asistencia.'],
  ['Só o jogador convidado pode aceitar o convite.', 'Only the invited player can accept the invite.', 'Solo el jugador invitado puede aceptar la invitación.'],
  ['Só o líder organiza a formação.', 'Only the leader arranges the lineup.', 'Solo el líder organiza la formación.'],
  ['Só o líder pode alterar esta raid.', 'Only the leader can change this raid.', 'Solo el líder puede cambiar esta raid.'],
  ['Só o líder pode avisar no Discord.', 'Only the leader can announce on Discord.', 'Solo el líder puede avisar en Discord.'],
  ['Só o líder pode convidar para a party.', 'Only the leader can invite to the party.', 'Solo el líder puede invitar a la party.'],
  ['Só o líder pode finalizar a party.', 'Only the leader can finish the party.', 'Solo el líder puede finalizar la party.'],
  ['Só o líder pode mandar lembrete desta raid.', 'Only the leader can send a reminder for this raid.', 'Solo el líder puede enviar un recordatorio de esta raid.'],
  ['Só o líder pode mudar a recorrência.', 'Only the leader can change the routine.', 'Solo el líder puede cambiar la rutina.'],
  ['Só o líder pode testar os avisos.', 'Only the leader can test the alerts.', 'Solo el líder puede probar los avisos.'],
  [
    'Você acabou de avisar no Discord. Espere uns minutos para avisar de novo.',
    'You just announced on Discord. Wait a few minutes to announce again.',
    'Acabas de avisar en Discord. Espera unos minutos para avisar de nuevo.',
  ],
  [
    'Você acabou de lembrar o grupo desta raid. Espere uns minutos para lembrar de novo.',
    'You just reminded the group about this raid. Wait a few minutes to remind again.',
    'Acabas de recordarle al grupo esta raid. Espera unos minutos para recordar de nuevo.',
  ],
  [
    'Você já foi convidado: aceite o convite na página da party.',
    "You've already been invited: accept the invite on the party page.",
    'Ya fuiste invitado: acepta la invitación en la página de la party.',
  ],
  [
    'Você já pediu para entrar com este personagem. Agora é com o líder.',
    "You've already asked to join with this character. Now it's up to the leader.",
    'Ya pediste entrar con este personaje. Ahora depende del líder.',
  ],
  ['Você não pode mudar sua participação desse jeito.', "You can't change your participation that way.", 'No puedes cambiar tu participación de esa forma.'],
  [
    'Entre na sua conta para ativar as notificações.',
    'Sign in to turn on notifications.',
    'Inicia sesión para activar las notificaciones.',
  ],

  // logs de raid
  ['Party não encontrada.', 'Party not found.', 'Party no encontrada.'],
  ['Só membros da party podem enviar logs.', 'Only party members can send logs.', 'Solo los miembros de la party pueden enviar logs.'],
  ['Log não encontrado.', 'Log not found.', 'Log no encontrado.'],
  [
    'Só quem enviou o log ou o líder pode editar.',
    'Only whoever sent the log or the leader can edit it.',
    'Solo quien envió el log o el líder puede editarlo.',
  ],
  ['Esse chefe não é do santuário da party.', "That boss isn't from the party's sanctuary.", 'Ese jefe no es del santuario de la party.'],
  [
    'A data da luta precisa ser no último ano, até agora.',
    'The fight date must be within the last year, up to now.',
    'La fecha de la pelea debe ser del último año, hasta ahora.',
  ],
  ['Mande o link ou o print do log.', 'Send the log link or screenshot.', 'Envía el enlace o la captura del log.'],
  ['Print inválido.', 'Invalid screenshot.', 'Captura inválida.'],
  ['Marque de 1 a % participantes.', 'Mark 1 to % participants.', 'Marca de 1 a % participantes.'],
  ['Só personagens da party podem estar no log.', 'Only party characters can be in the log.', 'Solo los personajes de la party pueden estar en el log.'],
  ['Limite de 40 logs por dia na party.', 'Limit of 40 logs per day in the party.', 'Límite de 40 logs por día en la party.'],
  ['Relatório do questlog inválido.', 'Invalid questlog report.', 'Informe de questlog inválido.'],
  [
    'Esse relatório já foi importado nesta party.',
    'This report was already imported into this party.',
    'Este informe ya fue importado en esta party.',
  ],
  ['Limite de 20 relatórios por dia na party.', 'Limit of 20 reports per day in the party.', 'Límite de 20 informes por día en la party.'],
  ['Esse relatório não tem chefe morto de %.', 'This report has no killed boss from %.', 'Este informe no tiene ningún jefe derrotado de %.'],
  [
    'Logs importados do questlog não podem ser editados.',
    "Logs imported from questlog can't be edited.",
    'Los logs importados de questlog no se pueden editar.',
  ],

  // ---- front (DomainError) ----
  ['Já tem raid marcada nesse horário.', 'There is already a raid scheduled at that time.', 'Ya hay una raid programada a esa hora.'],
  [
    'O app ainda está carregando. Tente de novo em instantes.',
    'The app is still loading. Try again in a moment.',
    'La app aún está cargando. Inténtalo de nuevo en un momento.',
  ],
  ['Dê um nome à simulação.', 'Give the simulation a name.', 'Ponle un nombre a la simulación.'],
  ['O link do log precisa começar com https://.', 'The log link must start with https://.', 'El enlace del log debe empezar con https://.'],
  ['O recado pode ter até % caracteres.', 'The note can have up to % characters.', 'La nota puede tener hasta % caracteres.'],
  [
    'Tempo de luta inválido. Use minutos:segundos, até 2 horas.',
    'Invalid fight time. Use minutes:seconds, up to 2 hours.',
    'Tiempo de pelea inválido. Usa minutos:segundos, hasta 2 horas.',
  ],
  ['Marque quem participou da luta.', 'Mark who took part in the fight.', 'Marca quién participó en la pelea.'],
  ['DPS inválido. Use só números.', 'Invalid DPS. Use numbers only.', 'DPS inválido. Usa solo números.'],
  [
    'Só quem importou o relatório ou o líder pode excluir.',
    'Only whoever imported the report or the leader can delete it.',
    'Solo quien importó el informe o el líder puede eliminarlo.',
  ],
  [
    'Não foi possível ler o relatório do questlog.gg (erro %). Tente de novo.',
    "Couldn't read the questlog.gg report (error %). Try again.",
    'No se pudo leer el informe de questlog.gg (error %). Intenta de nuevo.',
  ],
  ['Só quem enviou o log ou o líder pode excluir.', 'Only whoever sent the log or the leader can delete it.', 'Solo quien envió el log o el líder puede eliminarlo.'],
  [
    'Não foi possível ler a imagem. Use PNG, JPG ou WebP.',
    "Couldn't read the image. Use PNG, JPG or WebP.",
    'No se pudo leer la imagen. Usa PNG, JPG o WebP.',
  ],
  ['O nome da simulação pode ter até % caracteres.', 'The simulation name can have up to % characters.', 'El nombre de la simulación puede tener hasta % caracteres.'],
  ['Escolha a classe da simulação.', 'Choose the simulation class.', 'Elige la clase de la simulación.'],
  [
    'Esta simulação não existe mais. Use "Salvar como nova".',
    'This simulation no longer exists. Use "Save as new".',
    'Esta simulación ya no existe. Usa "Guardar como nueva".',
  ],
  ['Faça login para gerenciar personagens.', 'Sign in to manage characters.', 'Inicia sesión para gestionar personajes.'],
  [
    'Este personagem já está vinculado a outra conta.',
    'This character is already linked to another account.',
    'Este personaje ya está vinculado a otra cuenta.',
  ],
  ['Personagem não encontrado na API do Aion.', 'Character not found in the Aion API.', 'Personaje no encontrado en la API de Aion.'],
  ['Erro % ao consultar o Aion', 'Error % querying Aion', 'Error % al consultar Aion'],
  ['Essa não é uma URL de webhook do Discord.', "That isn't a Discord webhook URL.", 'Esa no es una URL de webhook de Discord.'],
  ['Não foi possível cancelar: recarregue a página.', "Couldn't cancel: reload the page.", 'No se pudo cancelar: recarga la página.'],
  [
    'Não foi possível: a party pode ter mudado ou você não tem permissão. Recarregue a página.',
    "Couldn't do that: the party may have changed or you don't have permission. Reload the page.",
    'No se pudo: la party puede haber cambiado o no tienes permiso. Recarga la página.',
  ],

  // ---- nossa API (/api) ----
  ['A API do Aion demorou para responder. Tente de novo.', 'The Aion API took too long to respond. Try again.', 'La API de Aion tardó en responder. Intenta de nuevo.'],
  [
    'A API do Aion está limitando requisições. Tente em instantes.',
    'The Aion API is rate limiting requests. Try again shortly.',
    'La API de Aion está limitando las solicitudes. Intenta en unos instantes.',
  ],
  [
    'A API do Aion respondeu algo inesperado (manutenção?). Tente mais tarde.',
    'The Aion API returned something unexpected (maintenance?). Try later.',
    'La API de Aion respondió algo inesperado (¿mantenimiento?). Intenta más tarde.',
  ],
  ['Não foi possível falar com a API do Aion. Tente de novo.', "Couldn't reach the Aion API. Try again.", 'No se pudo contactar la API de Aion. Intenta de nuevo.'],
  [
    'A API do Aion está com problema (erro %). Tente mais tarde.',
    'The Aion API is having problems (error %). Try later.',
    'La API de Aion tiene problemas (error %). Intenta más tarde.',
  ],
  ['Personagem não encontrado no Aion.', 'Character not found in Aion.', 'Personaje no encontrado en Aion.'],
  ['Falha ao consultar a API do Aion. Tente de novo.', 'Failed to query the Aion API. Try again.', 'Error al consultar la API de Aion. Intenta de nuevo.'],
  [
    'Não foi possível buscar os patch notes no site do AION 2. Tente de novo.',
    "Couldn't fetch the patch notes from the AION 2 website. Try again.",
    'No se pudieron obtener las notas del parche del sitio de AION 2. Intenta de nuevo.',
  ],
  [
    'O site do AION 2 está com problema (erro %). Tente mais tarde.',
    'The AION 2 website is having problems (error %). Try later.',
    'El sitio de AION 2 tiene problemas (error %). Intenta más tarde.',
  ],
  [
    'O site do AION 2 respondeu algo inesperado (manutenção?). Tente mais tarde.',
    'The AION 2 website returned something unexpected (maintenance?). Try later.',
    'El sitio de AION 2 respondió algo inesperado (¿mantenimiento?). Intenta más tarde.',
  ],
  ['Patch note inválido.', 'Invalid patch note.', 'Nota de parche inválida.'],
  [
    'Link do questlog.gg inválido. Use o link do relatório (…/combat-logs/reports/…).',
    'Invalid questlog.gg link. Use the report link (…/combat-logs/reports/…).',
    'Enlace de questlog.gg inválido. Usa el enlace del informe (…/combat-logs/reports/…).',
  ],
  ['Não foi possível falar com o questlog.gg. Tente de novo.', "Couldn't reach questlog.gg. Try again.", 'No se pudo conectar con questlog.gg. Intenta de nuevo.'],
  ['O questlog.gg demorou para responder. Tente de novo.', 'questlog.gg took too long to respond. Try again.', 'questlog.gg tardó en responder. Intenta de nuevo.'],
  [
    'O questlog.gg pediu para esperar um pouco. Tente de novo em instantes.',
    'questlog.gg asked us to wait a bit. Try again in a moment.',
    'questlog.gg pidió esperar un poco. Intenta de nuevo en un momento.',
  ],
  [
    'Relatório não encontrado no questlog.gg (pode ser privado ou ter sido apagado).',
    'Report not found on questlog.gg (it may be private or deleted).',
    'Informe no encontrado en questlog.gg (puede ser privado o haber sido eliminado).',
  ],
  ['O questlog.gg está com problema (erro %). Tente mais tarde.', 'questlog.gg is having problems (error %). Try later.', 'questlog.gg tiene problemas (error %). Intenta más tarde.'],
  [
    'Isso não parece os dados do relatório. Copie a página inteira que abriu e cole aqui.',
    'That doesn’t look like the report data. Copy the whole page that opened and paste it here.',
    'Eso no parece los datos del informe. Copia toda la página que se abrió y pégala aquí.',
  ],
  [
    'Os dados colados são de outro relatório. Confira o link.',
    'The pasted data is from another report. Check the link.',
    'Los datos pegados son de otro informe. Revisa el enlace.',
  ],
  [
    'Não foi possível ler os dados colados (erro %). Tente de novo.',
    'Couldn’t read the pasted data (error %). Try again.',
    'No se pudieron leer los datos pegados (error %). Inténtalo de nuevo.',
  ],
  ['O questlog.gg respondeu algo inesperado. Tente mais tarde.', 'questlog.gg returned something unexpected. Try later.', 'questlog.gg respondió algo inesperado. Intenta más tarde.'],
  [
    'O questlog.gg ainda está processando esse relatório. Tente de novo em alguns minutos.',
    'questlog.gg is still processing this report. Try again in a few minutes.',
    'questlog.gg aún está procesando este informe. Intenta de nuevo en unos minutos.',
  ],
  ['Esse relatório do questlog.gg não tem lutas.', 'This questlog.gg report has no fights.', 'Este informe de questlog.gg no tiene peleas.'],
  ['Patch note não encontrado.', 'Patch note not found.', 'Nota de parche no encontrada.'],
  ['Região inválida', 'Invalid region', 'Región inválida'],
  ['Informe o patch note.', 'Specify the patch note.', 'Indica la nota de parche.'],
  ['Encantamento inválido', 'Invalid enchantment', 'Encantamiento inválido'],
  ['Informe um nome entre 2 e 32 caracteres', 'Enter a name between 2 and 32 characters', 'Ingresa un nombre de 2 a 32 caracteres'],
  ['Item inválido', 'Invalid item', 'Ítem inválido'],
  ['Personagem inválido', 'Invalid character', 'Personaje inválido'],
  ['Servidor inválido', 'Invalid server', 'Servidor inválido'],
  ['Slot inválido', 'Invalid slot', 'Slot inválido'],
  ['Tabuleiro inválido', 'Invalid board', 'Tablero inválido'],
  ['Não encontrado no jogo', 'Not found in the game', 'No encontrado en el juego'],
]

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const COMPILED = ENTRIES.map(([pt, en, es]) => ({
  re: new RegExp(`^${pt.split('%').map(escape).join('(.+?)')}$`),
  en,
  es,
}))

const fill = (template: string, values: string[]) => {
  let i = 0
  return template.replace(/%/g, () => values[i++] ?? '')
}

/** Traduz uma mensagem pronta em português; sem tradução conhecida, devolve o original. */
export function translateServerMessage(text: string): string {
  const locale = currentLocale()
  if (locale === 'pt-BR') return text
  for (const { re, en, es } of COMPILED) {
    const m = re.exec(text)
    if (m) return fill(locale === 'en' ? en : es, m.slice(1))
  }
  return text
}
