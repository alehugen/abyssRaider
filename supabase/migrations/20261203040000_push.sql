-- Notificações push (celular e computador): tudo que entra no sino e, para quem quiser, os
-- patch notes. Cada aparelho escolhe o que recebe.
--
-- Fluxo: o banco junta os aparelhos de quem deve ser avisado e, pelo pg_net, chama
-- /api/push/send do app (Vercel) com um segredo; a função monta o texto no idioma
-- de cada aparelho e entrega pelo serviço de push do navegador. Aparelhos que
-- cancelaram a inscrição voltam pela push_forget e são apagados.
--
-- Configuração (uma vez, depois de rodar):
--   1. update public.push_config set app_url = 'https://seu-app.vercel.app';
--   2. select secret from public.push_config;
--      -> copie para a variável PUSH_SECRET na Vercel.

create extension if not exists pg_net;


-- 1. Aparelhos inscritos ----------------------------------------------------------------------

create table public.push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 2048),
  p256dh      text not null check (p256dh ~ '^[A-Za-z0-9_=-]{1,200}$'),
  auth        text not null check (auth ~ '^[A-Za-z0-9_=-]{1,100}$'),
  locale      text not null default 'pt-BR' check (locale in ('pt-BR', 'en', 'es')),
  -- Tudo que entra no sino (party e raids).
  raids       boolean not null default true,
  patch_notes boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: dono lê"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

-- Gravar e apagar só pelas funções abaixo.
revoke insert, update, delete on public.push_subscriptions from anon, authenticated;

-- Ativa (ou atualiza) este aparelho para a conta logada. Trocar de conta no mesmo aparelho
-- passa a inscrição para a nova (o navegador manda as mesmas chaves); quem só conhece o
-- endpoint não consegue tomar o aparelho de outra conta.
create function public.push_subscribe(
  p_endpoint text, p_p256dh text, p_auth text, p_locale text, p_raids boolean, p_patch_notes boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para ativar as notificações.' using errcode = 'P0001';
  end if;
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, locale, raids, patch_notes)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(p_locale, 'pt-BR'),
          coalesce(p_raids, true), coalesce(p_patch_notes, true))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, locale = excluded.locale,
        raids = excluded.raids, patch_notes = excluded.patch_notes, updated_at = now()
    where s.user_id = excluded.user_id or s.auth = excluded.auth;
end;
$$;

create function public.push_unsubscribe(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.push_subscribe(text, text, text, text, boolean, boolean) from public, anon;
revoke execute on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text, boolean, boolean) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;


-- 2. Configuração e envio ---------------------------------------------------------------------

create table public.push_config (
  id      boolean primary key default true check (id),
  -- Segredo compartilhado com a Vercel (PUSH_SECRET). 2 UUIDs aleatórios = 64 caracteres hex.
  secret  text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  app_url text check (app_url ~ '^https://[A-Za-z0-9.:-]+$')
);
insert into public.push_config default values;

-- Só o banco lê: sem policies.
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

-- Manda um evento para os aparelhos (lista jsonb de {endpoint, p256dh, auth, locale}).
create function public.push_send(p_subs jsonb, p_event jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.push_config;
  base text;
begin
  if p_subs is null or jsonb_array_length(p_subs) = 0 then
    return;
  end if;
  select * into c from public.push_config where id;
  if not found then
    return;
  end if;
  -- Nunca o app_url dos avisos das parties: qualquer líder grava esse campo.
  base := coalesce(c.app_url, (select f.app_url from public.patch_notes_feed f where f.id));
  if base is null then
    return;
  end if;
  perform net.http_post(
    url := base || '/api/push/send',
    body := jsonb_build_object('subscriptions', p_subs, 'event', p_event),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
    timeout_milliseconds := 30000
  );
end;
$$;

-- Chamada pela função da Vercel com os aparelhos que o serviço de push recusou (404/410).
create function public.push_forget(p_secret text, p_endpoints text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_secret is null or p_secret is distinct from (select secret from public.push_config where id) then
    raise exception 'Não autorizado.' using errcode = 'P0001';
  end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.push_send(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.push_forget(text, text[]) from public;
grant execute on function public.push_forget(text, text[]) to anon, authenticated;


-- 3. O que entra no sino vira push -------------------------------------------------------------

create function public.notifications_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.push_send(
    (select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'locale', s.locale))
       from public.push_subscriptions s
      where s.user_id = new.user_id and s.raids),
    jsonb_build_object('kind', new.kind, 'partyId', new.party_id, 'data', new.data)
  );
  return null;
end;
$$;

create trigger notifications_push
  after insert on public.notifications
  for each row execute function public.notifications_push();
