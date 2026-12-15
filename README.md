# AbyssRaider

Organizador de raids para Aion 2: login com Discord, vínculo de personagem, parties e calendário de raids com notificações.

## Stack

- Vue 3 + TypeScript + Vite, Vue Router, Pinia
- Tailwind CSS 4, com temas Elyos, Asmodian e Abyss
- Supabase (Postgres, Auth com Discord, cron) e Vercel (hospedagem + funções em `/api`). O plano Hobby aceita até 12 funções por deploy: as rotas de um grupo ficam numa função só (`api/aion/[action].ts` atende `/api/aion/search`, `/api/aion/build`...; as rotas em si estão em `api/_lib/*Routes.ts`). Rota nova entra no grupo, não num arquivo novo.
- Arquitetura DDD por contexto em `src/contexts/<contexto>/{domain,application,infrastructure,presentation}`

## Desenvolvimento

```bash
cp .env.example .env   # preencha as chaves do Supabase
npm install
npm run dev
npm test
npm run build
```

## Temas

- Os temas ficam registrados em `src/shared/presentation/theme/themes.ts`.
- As paletas ficam em `src/app/styles/themes.css`.
- Use sempre as classes semânticas, no padrão do shadcn: `bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `border-border`.
- Extras do projeto: `bg-highlight`, `bg-glow`, `shadow-card`, e as classes de facção `bg-faction-soft`, `text-faction-ink` e `border-faction`. Estas valem dentro de um elemento com `.faction-elyos` ou `.faction-asmodian`.
- As variantes `dark:`, `elyos:`, `asmodian:` e `abyss:` estão disponíveis.

## Caminho de Fortalecimento

Em `/me/:linkId/fortalecimento`: a build a seguir na classe e o que falta para chegar nela. Abre com a **build popular** (a mais comum entre os 10 tops da região); dá para trocar pelo **top 3** (`?vs=top3`) ou por um jogador da mesma classe (`?vs=região:servidor:id`).

- Os dados vêm ao vivo do armory oficial, por `/api/aion/build`, `/api/aion/item` (uma consulta por peça) e `/api/aion/boards` (tabuleiros de Daevanion nó a nó).
- No celular, ao rolar além das abas elas viram ícones na borda da tela (`StrengthTabs.vue`).
- As regras ficam em `src/contexts/character/domain`. `guideBuild.ts` monta a build a seguir, com a mesma forma venha dos tops ou de um jogador; `strengthReport.ts` compara com o personagem e devolve tudo que a página mostra, usando `compareBuilds.ts` (peças e níveis), `gearLines.ts` (linhas), `DaevanionBoard.ts` (nós) e `strengthPath.ts` (próximos passos).
- Os textos do jogo (itens, skills, conjuntos, efeitos) são pedidos no idioma da tela (`?lang=`).
- **Tops:** `class_tops` guarda quem são e a build de cada um, com os nomes nos três idiomas. **É tudo automático:** a cada 2 min o cron `tops_tick` vê se há algo vencido e chama `/api/tops/collect`, que lê o ranking de um grupo (classe e região) ou a build de dois jogadores e grava por `tops_list` e `tops_save` (mesmo segredo do push, sem `service_role`). Lista e builds se renovam a cada 7 dias.
- Acompanhar: `select count(names) as coletados, count(*) as total from public.class_tops` e `select count(listed_at) as renovados, count(*) as total from public.class_top_groups`.
- O grupo são os 10 maiores item levels da classe na região do personagem; com menos de 5 na região, de todas juntas (`ClassTop.ts`). A ordem não é por CP porque ele às vezes vem inflado.
- **Linhas ideais** (`gearLines.ts`): em cada espaço, os atributos e skills de vínculo de alma que mais tops têm, com o valor mediano. Não há tabela de "atributo bom" feita à mão.
- Os nomes vêm do ranking do MetaBot.GG, que pede crédito com link na tela: não tire o link do `TopsCard.vue`.
- A API não informa o custo em pontos de cada nó, então o app mostra o que falta, mas não monta a rota.

## Simulador de arcanas

Em `/arcanas`: a pessoa escolhe a classe e o nível que quer em cada skill, e a página monta as linhas de cada carta para chegar lá. As simulações ficam salvas na conta (`arcana_simulations`, só o dono vê, até 50 por conta).

- **Regras** (`src/contexts/arcana/domain/planArcana.ts`): cada linha começa no nível 1, cada encantamento dá +1 a uma linha e nenhuma passa do teto. Linhas, encantamento e teto entram como dado. Hoje a carta Única tem 4 linhas, até +5 e teto 4 (soma 9, como 4/3/1/1).
- **Catálogo** (`ArcanaCatalog.ts`): sai das cartas dos tops coletados (`class_tops`), não de tabela feita à mão. As skills de cada carta são as que já apareceram naquele espaço na classe. Carta que já trouxe ativa e passiva (o Cálice) aceita qualquer skill. Carta, série ou espaço novo de um patch entra sozinho na próxima coleta; se os dados mostrarem linha, encantamento ou teto maiores que os de hoje, vale o maior.
- **Depois de um patch de arcanas**, force uma coleta nova dos tops (senão o catálogo leva até 7 dias para mudar) e confira as regras com uma carta nova no armory.
- **Classe nova:** sem tops coletados dela, o simulador avisa que ainda não há cartas. A coleta só vê as classes da lista em `api/_lib/topsRanking.ts` e na migration dos tops.
- A estimativa de CP fica de fora: não há fórmula do global.

## Celular e PWA

O app é instalável (PWA), com o celular como prioridade.

- **Instalar:** no menu do usuário, "Instalar app". No Android/Chrome abre o convite do navegador; no iPhone/iPad mostra o passo a passo (Compartilhar > Adicionar à Tela de Início). O item some quando o app já está instalado.
- **Atualização:** cada build gera um service worker novo. O app procura versão nova ao abrir, ao voltar para a frente e a cada hora, e mostra "Nova versão disponível" com o botão Atualizar. Nunca recarrega sozinho; se a pessoa ignorar, a versão nova entra na próxima abertura.
- **Offline:** a interface abre e navega sem rede, com um aviso fixo de "Sem conexão". Os dados (Supabase e `/api`) não passam pelo cache do service worker, para nunca mostrar dado velho ou de outra conta.
- **Hospedagem:** `index.html`, `sw.js` e `manifest.webmanifest` precisam ir sem cache (`Cache-Control: no-cache`), senão a atualização não chega. Isso está em `vercel.json`, junto dos cabeçalhos de segurança.
- **Ícones:** gerados de `public/pwa-source.png` com `npx pwa-assets-generator` (config em `pwa-assets.config.ts`). Para trocar o ícone, substitua esse arquivo (512×512 ou maior) e rode de novo.
- **Testar:** `npm run build` e `npm run preview`, depois DevTools > Application > Manifest (sem erros) e Service Workers (marque Offline e recarregue). Em `npm run dev` o service worker fica desligado (`devOptions` em `vite.config.ts`).
- **Service worker:** é nosso, em `src/sw/sw.ts` (modo `injectManifest`): precache da interface (inclusive as fontes, que vêm do `@fontsource`), rotas offline e push. Ao tocar numa notificação com o app aberto, o app navega pelo router, sem recarregar; o push que chega atualiza o sino na hora e marca o ícone do app.
- **Jeito de app:** tela de abertura com o logo no `index.html`; atalhos no ícone (Agenda, Parties, Patch notes); instalado, sem o elástico e o puxar-para-recarregar; as telas recarregam sozinhas ao voltar para o app (`useRefreshOnResume`); o link da party abre o compartilhar do celular.
- **Layout:** telas desenhadas a partir de 360px. No celular, a navegação fica na barra inferior; a partir de `md`, no cabeçalho. Use os utilitários de área segura do `main.css` (`pt-safe`, `pb-safe`, `px-safe`, `pb-nav`, `bottom-nav`) em vez de valores soltos, e prefira `dvh` a `vh`. Em tela de toque, botões e itens de menu aceitam toque numa área de pelo menos 44×44px.

## Notificações push

Cada pessoa ativa no menu do usuário, em "Notificações no aparelho", e escolhe o que recebe:

- **Party e raids:** tudo que aparece no sino.
  - Party: convite, convite aceito, pedido para entrar (recebido, aceito, recusado), removido da party pelo líder e party excluída.
  - Raids: raid marcada, raid cancelada, lembrete do líder e lembrete automático 1 h antes. O lembrete automático vale para toda party, com ou sem Discord.
- **Patch notes:** cada patch novo, junto com o post no Discord. Por isso depende de `patch_notes_feed` configurado.

Vale por aparelho e por conta. Ao sair da conta, o aparelho deixa de receber. No Android e no computador funciona pelo navegador; no iPhone e no iPad só com o app instalado na Tela de Início (iOS 16.4+).

**Como funciona:** o banco junta os aparelhos de quem deve ser avisado e, pelo `pg_net`, chama `/api/push/send` com um segredo. A função monta o texto no idioma de cada aparelho e entrega pelo serviço de push do navegador, que é gratuito. Os aparelhos que cancelaram voltam pela `push_forget` e são apagados. Nada usa a `service_role`.

**Configuração (uma vez):**

1. No SQL Editor, grave o endereço do app: `update public.push_config set app_url = 'https://seu-app.vercel.app'`. A coleta dos tops usa o mesmo endereço. Ele nunca vem dos avisos das parties, que qualquer líder grava.
2. Gere as chaves com `npx web-push generate-vapid-keys`.
3. Na Vercel, cadastre estas variáveis e faça um novo deploy (a chave pública entra no build):
   - `VITE_VAPID_PUBLIC_KEY`: a chave pública.
   - `VAPID_PRIVATE_KEY`: a chave privada.
   - `PUSH_SECRET`: o resultado de `select secret from public.push_config`.

O aparelho confere o próprio cadastro ao abrir o app logado: se o navegador trocar a inscrição, ela volta sozinha.

**Conferir:** os envios ficam em `net._http_response`. Por exemplo, `select status_code, content from net._http_response order by created desc limit 5` mostra `{"sent":1,...}`.

## Banco (Supabase)

- As migrations ficam em `supabase/migrations/` e rodam **em ordem de nome** no SQL Editor do Supabase.
- Os oito arquivos de 03/12 são a base, um por assunto: perfis e personagens, parties, agenda (raids, presença, recorrência, disponibilidade), sino, push, Discord, patch notes e tops das classes. Cada objeto aparece uma vez só, já na forma final. Eles são para um banco novo; num banco que já existe, param no primeiro objeto sem mudar nada.
- Mudanças novas entram como arquivos seguintes (data mais recente no nome), sempre idempotentes (`create or replace`, `if not exists`).
- `supabase/manutencao/` guarda scripts de uma vez só para o banco que já está no ar. O de 03/12 confere, só lendo, se ele é igual à base.
- `supabase/checks/consistency.sql` confere os dados (só leitura): nenhuma linha = tudo consistente.
- Os avisos do Discord e os lembretes usam as extensões gratuitas `pg_net` e `pg_cron`. Se a migration reclamar de permissão, ligue as duas em **Database → Extensions** e rode de novo.
- Patch notes no Discord: a cada 5 min na quarta (dia dos patches) e uma vez por dia nos outros (09:00 de Brasília) o banco (`patch_notes_tick`) consulta `/api/patch-notes/discord` e posta no canal só os patches novos. O webhook do canal fica em `patch_notes_feed`, que o app não lê; a configuração está no topo de `20261203060000_patch_notes.sql`. Para ver como está: `select last_status, last_run_at from public.patch_notes_feed`.
- O sino de notificações usa o Realtime: confira em **Database → Publications** que `notifications` está na `supabase_realtime`.
- No front e no `.env` vão só a URL e a chave pública (`sb_publishable_...`). Nunca a `service_role`.

Aviso: este projeto não tem afiliação com a NCSOFT. Aion é marca registrada da NCSOFT Corporation.

## UI

- Componentes do shadcn-vue ficam em `src/shared/presentation/ui`.
- Para adicionar um componente, use **`npm run ui:add -- <nome>`** em vez de `npx shadcn-vue add`. O script corrige um bug do CLI.
- Os ícones vêm do [Phosphor](https://phosphoricons.com) (`@phosphor-icons/vue`). Exemplo: `import { PhSword } from '@phosphor-icons/vue'`.
