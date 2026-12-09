-- Item level do santuário vira aviso: não impede mais de pedir vaga, ser convidado ou criar a party.
-- Assim quem está chegando no item level pode se candidatar antes; o líder vê o item level e decide.
-- O app continua mostrando o requisito e quanto falta.
--
-- Recria check_party_member sem a checagem de item level; o resto (região, um personagem por
-- conta e vagas) segue igual. O trigger party_members_check já aponta para ela.

-- Mesma região, um personagem por conta e vagas.
-- O lock por party serializa aceites simultâneos (senão dois "aceitar" ao
-- mesmo tempo passariam do limite).
create or replace function public.check_party_member()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p public.parties;
  s public.sanctuaries;
  c public.characters;
  taken integer;
begin
  select * into p from public.parties where id = new.party_id;
  select * into s from public.sanctuaries where id = p.sanctuary_id;
  select * into c from public.characters where id = new.character_id;

  if tg_op = 'INSERT' and c.region <> p.region then
    raise exception 'Esta party é da região %; o personagem é de outra região.', p.region using errcode = 'P0001';
  end if;

  -- Vale também ao reativar alguém recusado (o índice único é a garantia final).
  if new.status <> 'declined' and (tg_op = 'INSERT' or old.status = 'declined') and exists (
    select 1 from public.party_members m
     where m.party_id = new.party_id and m.owner_id = new.owner_id
       and m.id is distinct from new.id and m.status <> 'declined'
  ) then
    raise exception 'Este jogador já tem um personagem nesta party.' using errcode = 'P0001';
  end if;

  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status <> 'accepted') then
    perform pg_advisory_xact_lock(hashtextextended('party:' || new.party_id::text, 0));
    select count(*) into taken from public.party_members
      where party_id = new.party_id and status = 'accepted';
    if taken >= s.group_size then
      raise exception 'A party já está completa (% vagas).', s.group_size using errcode = 'P0001';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;
