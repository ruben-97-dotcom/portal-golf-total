-- Innlogging i Clubkey med Face ID, fingeravtrykk eller skjermlås (passnøkkel). Bygger på clubkey-konto-2026-12-22.sql.
--
-- Man logger inn med Google eller Apple første gang, og slår det på i kontoen. Ansiktet og fingeravtrykket forlater
-- aldri telefonen: her ligger bare en offentlig nøkkel, som ikke kan brukes til å logge inn.
--
-- BARE TILLEGG: to nye tabeller og fire nye funksjoner. Ingen eksisterende tabell, funksjon eller rad endres.
-- Bare serverfunksjonen clubkey-konto (service_role) når dem.

create table if not exists public.clubkey_konto_passnokler (
  id text primary key check (length(id) between 16 and 1400),
  konto_id uuid not null references public.clubkey_kontoer(id) on delete cascade,
  offentlig_nokkel text not null check (length(offentlig_nokkel) <= 2000),
  algoritme int not null check (algoritme in (-7, -257)),
  -- Telleren i nøkkelen. Går den bakover, er nøkkelen kopiert. Alltid 0 for nøkler som følger med til nye telefoner.
  teller bigint not null default 0,
  opprettet timestamptz not null default now(),
  sist_brukt timestamptz
);
create index if not exists clubkey_konto_passnokler_konto_idx on public.clubkey_konto_passnokler (konto_id);
-- Utfordringer som venter på svar. Lever i fem minutter, og kan bare brukes én gang.
create table if not exists public.clubkey_konto_utfordringer (
  hash text primary key,
  -- Kontoen nøkkelen skal legges til i. null = innlogging.
  konto_id uuid references public.clubkey_kontoer(id) on delete cascade,
  utloper timestamptz not null default now() + interval '5 minutes'
);
create index if not exists clubkey_konto_utfordringer_konto_idx on public.clubkey_konto_utfordringer (konto_id);
alter table public.clubkey_konto_passnokler enable row level security;
alter table public.clubkey_konto_utfordringer enable row level security;
revoke all on public.clubkey_konto_passnokler, public.clubkey_konto_utfordringer from public, anon, authenticated;

-- En ny utfordring. Med økt: for å legge til en nøkkel (svarer med navnet og nøklene som finnes). Uten: for å logge inn.
create or replace function public.clubkey_konto_passnokkel_start(p_hash text, p_token_hash text, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid;
begin
  if public.flomgrense_treff('clubkey-passnokkel:' || coalesce(p_ip, ''), 60, interval '1 hour') then return jsonb_build_object('feil', 'flom'); end if;
  if p_token_hash is not null then
    v_konto := public.clubkey_konto_okt(p_token_hash);
    if v_konto is null then return null; end if;
  end if;
  delete from public.clubkey_konto_utfordringer where utloper < now();
  insert into public.clubkey_konto_utfordringer (hash, konto_id) values (p_hash, v_konto);
  return jsonb_build_object(
    'konto', v_konto,
    'navn', (select coalesce(nullif(k.epost, ''), nullif(k.navn, ''), 'Clubkey') from public.clubkey_kontoer k where k.id = v_konto),
    'nokler', coalesce((select jsonb_agg(n.id) from public.clubkey_konto_passnokler n where n.konto_id = v_konto), '[]'::jsonb));
end $$;

-- Legger nøkkelen i kontoen til økten. Høyst ti nøkler per konto; den eldste går ut.
create or replace function public.clubkey_konto_passnokkel_ny(p_hash text, p_token_hash text, p_id text, p_nokkel text, p_algoritme int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash);
begin
  if v_konto is null then return false; end if;
  delete from public.clubkey_konto_utfordringer where hash = p_hash and konto_id = v_konto and utloper > now();
  if not found then return false; end if;
  insert into public.clubkey_konto_passnokler (id, konto_id, offentlig_nokkel, algoritme) values (p_id, v_konto, p_nokkel, p_algoritme)
  on conflict (id) do nothing;
  if not found then return false; end if;
  delete from public.clubkey_konto_passnokler where id in (
    select n.id from public.clubkey_konto_passnokler n where n.konto_id = v_konto order by coalesce(n.sist_brukt, n.opprettet) desc offset 10);
  return true;
end $$;

-- Bruker opp utfordringen, og gir nøkkelen som serverfunksjonen skal kontrollere signaturen mot.
create or replace function public.clubkey_konto_passnokkel_hent(p_hash text, p_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  delete from public.clubkey_konto_utfordringer where hash = p_hash and konto_id is null and utloper > now();
  if not found then return null; end if;
  return (select jsonb_build_object('nokkel', n.offentlig_nokkel, 'algoritme', n.algoritme) from public.clubkey_konto_passnokler n where n.id = p_id);
end $$;

-- Signaturen er kontrollert: gi en økt. Svarer null når telleren går bakover.
create or replace function public.clubkey_konto_passnokkel_inn(p_id text, p_teller bigint, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid;
begin
  update public.clubkey_konto_passnokler set teller = p_teller, sist_brukt = now()
   where id = p_id and (p_teller > teller or (p_teller = 0 and teller = 0)) returning konto_id into v_konto;
  if v_konto is null then return null; end if;
  insert into public.clubkey_konto_okter (token_hash, konto_id) values (p_token_hash, v_konto);
  return public.clubkey_konto_profil(v_konto);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'clubkey\_konto\_passnokkel\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
