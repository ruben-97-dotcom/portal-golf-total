-- Konto i Clubkey: innlogging med Google og Apple. Bygger på clubkey-2026-12-21.sql.
--
-- HELT ADSKILT FRA PORTALENS INNLOGGING: medlemmene ligger ALDRI i auth.users, så en Clubkey-konto gir ingen tilgang til
-- portalen. Bare serverfunksjonen supabase/functions/clubkey-konto (service_role) når tabellene. Klubbene ser dem ikke:
-- kontoen er personens egen og gjelder på tvers av klubber.
--
-- clubkey_konto_profil og clubkey_konto_klubber byttes ut i clubkey-medlem-2026-12-23.sql: kjør den etter denne.
--
-- BARE TILLEGG: fem nye tabeller og nye funksjoner. Ingen eksisterende tabell, funksjon eller rad endres.
-- Alle hemmeligheter (økt, engangskode, state) ligger som hash. Nøklene til bookingene ligger kryptert, med en
-- hemmelighet databasen ikke har.
-- SafeGolf-posisjoner har INGENTING med denne filen å gjøre, og skal aldri få det.

create table if not exists public.clubkey_kontoer (
  id uuid primary key default gen_random_uuid(),
  navn text not null default '',
  epost text not null default '',
  -- Klubbene personen SELV sier hen er medlem i (Clubkey-navnene, «annen» = en klubb som ikke er i appen).
  -- null = ikke spurt ennå, tom = ikke medlem noe sted. Beviser ingenting: gir ALDRI medlemspris før klubben har bekreftet.
  klubber text[],
  opprettet timestamptz not null default now()
);
create table if not exists public.clubkey_konto_identiteter (
  leverandor text not null check (leverandor in ('google', 'apple')),
  subjekt text not null,
  konto_id uuid not null references public.clubkey_kontoer(id) on delete cascade,
  -- Apple krever at tilgangen trekkes tilbake når kontoen slettes. Kryptert.
  apple_token text,
  primary key (leverandor, subjekt)
);
create index if not exists clubkey_konto_identiteter_konto_idx on public.clubkey_konto_identiteter (konto_id);
-- Innlogginger som pågår. Leves høyst ti minutter.
create table if not exists public.clubkey_konto_innlogginger (
  state_hash text primary key,
  leverandor text not null check (leverandor in ('google', 'apple')),
  nonce text not null,
  utfordring text not null,
  retur text not null,
  brukt boolean not null default false,
  konto_id uuid references public.clubkey_kontoer(id) on delete cascade,
  kode_hash text unique,
  utloper timestamptz not null default now() + interval '10 minutes'
);
create table if not exists public.clubkey_konto_okter (
  token_hash text primary key,
  konto_id uuid not null references public.clubkey_kontoer(id) on delete cascade,
  sist_brukt timestamptz not null default now()
);
create index if not exists clubkey_konto_okter_konto_idx on public.clubkey_konto_okter (konto_id);
create table if not exists public.clubkey_konto_bestillinger (
  bestilling_id uuid primary key references public.clubkey_bestillinger(id) on delete cascade,
  konto_id uuid not null references public.clubkey_kontoer(id) on delete cascade,
  nokkel_kryptert text not null
);
create index if not exists clubkey_konto_bestillinger_konto_idx on public.clubkey_konto_bestillinger (konto_id);

alter table public.clubkey_kontoer enable row level security;
alter table public.clubkey_konto_identiteter enable row level security;
alter table public.clubkey_konto_innlogginger enable row level security;
alter table public.clubkey_konto_okter enable row level security;
alter table public.clubkey_konto_bestillinger enable row level security;
revoke all on public.clubkey_kontoer, public.clubkey_konto_identiteter, public.clubkey_konto_innlogginger,
  public.clubkey_konto_okter, public.clubkey_konto_bestillinger from public, anon, authenticated;

create or replace function public.clubkey_konto_start(p_state_hash text, p_leverandor text, p_nonce text, p_utfordring text, p_retur text, p_ip text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if public.flomgrense_treff('clubkey-konto:' || coalesce(p_ip, ''), 30, interval '1 hour') then return false; end if;
  delete from public.clubkey_konto_innlogginger where utloper < now();
  delete from public.clubkey_konto_okter where sist_brukt < now() - interval '180 days';
  insert into public.clubkey_konto_innlogginger (state_hash, leverandor, nonce, utfordring, retur)
  values (p_state_hash, p_leverandor, p_nonce, p_utfordring, p_retur);
  return true;
end $$;

-- Tilbake fra Google eller Apple. Hver innlogging kan bare brukes én gang.
create or replace function public.clubkey_konto_tilbake(p_state_hash text, p_leverandor text)
returns jsonb language sql security definer set search_path = '' as $$
  update public.clubkey_konto_innlogginger set brukt = true
   where state_hash = p_state_hash and leverandor = p_leverandor and not brukt and utloper > now()
  returning jsonb_build_object('nonce', nonce, 'retur', retur);
$$;

-- Google eller Apple har bekreftet hvem det er. Finner eller lager kontoen, og gir en engangskode for fem minutter.
create or replace function public.clubkey_konto_godkjent(p_state_hash text, p_leverandor text, p_subjekt text, p_navn text, p_epost text,
  p_apple_token text, p_kode_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_konto uuid;
begin
  if coalesce(p_subjekt, '') = '' then return false; end if;
  perform 1 from public.clubkey_konto_innlogginger
    where state_hash = p_state_hash and leverandor = p_leverandor and brukt and kode_hash is null and utloper > now() for update;
  if not found then return false; end if;
  -- To samtidige første innlogginger skal ikke gi to kontoer.
  perform pg_advisory_xact_lock(hashtextextended('clubkey-konto:' || p_leverandor || ':' || p_subjekt, 0));
  select konto_id into v_konto from public.clubkey_konto_identiteter where leverandor = p_leverandor and subjekt = p_subjekt;
  if v_konto is null then
    insert into public.clubkey_kontoer (navn, epost) values (left(coalesce(p_navn, ''), 120), left(coalesce(p_epost, ''), 254)) returning id into v_konto;
    insert into public.clubkey_konto_identiteter (leverandor, subjekt, konto_id, apple_token) values (p_leverandor, p_subjekt, v_konto, p_apple_token);
  else
    -- Apple sender navnet bare første gang.
    update public.clubkey_kontoer set navn = left(coalesce(nullif(p_navn, ''), navn), 120), epost = left(coalesce(nullif(p_epost, ''), epost), 254) where id = v_konto;
    update public.clubkey_konto_identiteter set apple_token = coalesce(p_apple_token, apple_token) where leverandor = p_leverandor and subjekt = p_subjekt;
  end if;
  update public.clubkey_konto_innlogginger set konto_id = v_konto, kode_hash = p_kode_hash, utloper = now() + interval '5 minutes' where state_hash = p_state_hash;
  return true;
end $$;

create or replace function public.clubkey_konto_profil(p_konto uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('navn', k.navn, 'epost', k.epost, 'klubber', k.klubber,
    'leverandor', (select i.leverandor from public.clubkey_konto_identiteter i where i.konto_id = k.id limit 1))
    from public.clubkey_kontoer k where k.id = p_konto;
$$;

-- Engangskoden byttes i en økt. `p_utfordring` beviser at det er den samme telefonen som startet innloggingen.
create or replace function public.clubkey_konto_fullfor(p_kode_hash text, p_utfordring text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_i public.clubkey_konto_innlogginger%rowtype;
begin
  delete from public.clubkey_konto_innlogginger where kode_hash = p_kode_hash returning * into v_i;
  if v_i.konto_id is null or v_i.utloper < now() or v_i.utfordring is distinct from p_utfordring then return null; end if;
  insert into public.clubkey_konto_okter (token_hash, konto_id) values (p_token_hash, v_i.konto_id);
  return public.clubkey_konto_profil(v_i.konto_id);
end $$;

-- Kontoen til en økt. Økten varer i 180 dager etter at den sist ble brukt.
create or replace function public.clubkey_konto_okt(p_token_hash text)
returns uuid language sql security definer set search_path = '' as $$
  update public.clubkey_konto_okter set sist_brukt = now()
   where token_hash = p_token_hash and sist_brukt > now() - interval '180 days' returning konto_id;
$$;

-- Legger bookingene fra telefonen i kontoen (nøkkelen må stemme, og en booking kan bare ligge i én konto), og svarer med
-- alle bookingene i kontoen. Null når økten er ugyldig.
create or replace function public.clubkey_konto_synk(p_token_hash text, p_nye jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash);
begin
  if v_konto is null then return null; end if;
  if jsonb_typeof(p_nye) = 'array' then
    insert into public.clubkey_konto_bestillinger (bestilling_id, konto_id, nokkel_kryptert)
    select b.id, v_konto, n ->> 'kryptert'
      from jsonb_array_elements(p_nye) n
      join public.clubkey_bestillinger b on b.id::text = n ->> 'id' and b.nokkel_hash = n ->> 'nokkel_hash'
     where b.tenant_id = public.clubkey_klubb_id(n ->> 'slug') and n ->> 'kryptert' is not null
    on conflict (bestilling_id) do nothing;
  end if;
  return jsonb_build_object('profil', public.clubkey_konto_profil(v_konto), 'bookinger', coalesce((
    select jsonb_agg(jsonb_build_object('slug', x.slug, 'id', x.id, 'kryptert', x.nokkel_kryptert) order by x.created_at)
      from (select t.slug, b.id, k.nokkel_kryptert, b.created_at
              from public.clubkey_konto_bestillinger k
              join public.clubkey_bestillinger b on b.id = k.bestilling_id
              join public.tenants t on t.id = b.tenant_id
             where k.konto_id = v_konto and public.clubkey_klubb_id(t.slug) is not null
             order by b.created_at desc limit 300) x), '[]'::jsonb));
end $$;

create or replace function public.clubkey_konto_klubber(p_token_hash text, p_klubber text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash);
begin
  if v_konto is null then return null; end if;
  if p_klubber is null or cardinality(p_klubber) > 20 or exists (select 1 from unnest(p_klubber) k where k is null or k !~ '^[a-z0-9-]{1,60}$') then
    raise exception 'ugyldige klubber';
  end if;
  update public.clubkey_kontoer set klubber = array(select distinct k from unnest(p_klubber) k order by k) where id = v_konto;
  return public.clubkey_konto_profil(v_konto);
end $$;

create or replace function public.clubkey_konto_loggut(p_token_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from public.clubkey_konto_okter where token_hash = p_token_hash;
$$;

-- Sletter kontoen, øktene og koblingene. Bookingene står hos klubben. Svarer med Apple-tilgangene som skal trekkes tilbake.
create or replace function public.clubkey_konto_slett(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash); v_apple jsonb;
begin
  if v_konto is null then return null; end if;
  select coalesce(jsonb_agg(apple_token), '[]'::jsonb) into v_apple from public.clubkey_konto_identiteter where konto_id = v_konto and apple_token is not null;
  delete from public.clubkey_kontoer where id = v_konto;
  return jsonb_build_object('apple', v_apple);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'clubkey\_konto\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
