-- Butikken: varer, menyer, lager og bestillinger. Bygger på clubkey-betaling-2026-12-22.sql.
--
-- Klubben styrer alt i kundeportalen (portal-syntriq, db/golf-butikk-2026-12-22.sql). Samme vareliste brukes overalt:
-- `steder` sier hvor en vare selges (appen, nettsiden, golfbilskjermen, SafeGolf), `anledninger` når man kan bestille den.
--
-- BARE TILLEGG for portalen: nye tabeller og funksjoner, typen «butikk» i clubkey_bestillinger, og nye versjoner av
-- clubkey-funksjonene som må kjenne den. Alt er av til klubben har golf_clubkey OG har åpnet butikken.
-- Golfbilbookingen (booking_rules) leses og endres aldri herfra.
--
-- Sikringer: prisen hentes alltid herfra, varene reserveres i samme transaksjon som bestillingen, og går betalingen ikke
-- gjennom, legges de tilbake. Kan kjøres flere ganger.

begin;

create table if not exists public.golf_butikk (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  apen boolean not null default false,
  hentested text not null default '' check (length(hentested) <= 200),
  -- Arbeidsflyten er klubbens egen. `samling` er stedet som samler og leverer ut det som kommer fra begge: kjøkkenet,
  -- proshopen, eller «felles» når de deler disk (da gir den som blir ferdig sist, kunden beskjed). Gjelder bestillingen
  -- bare ett sted, leverer det stedet ut selv, og da kan proshopen ha sitt eget hentested.
  samling text not null default 'kjokken' check (samling in ('kjokken', 'proshop', 'felles')),
  hentested_proshop text not null default '' check (length(hentested_proshop) <= 200),
  navn_kjokken text not null default 'kjøkkenet' check (length(btrim(navn_kjokken)) between 1 and 40),
  navn_proshop text not null default 'proshopen' check (length(btrim(navn_proshop)) between 1 and 40),
  -- Hvor lenge før hentetiden en bestilling skal frem på skjermen til hvert av stedene.
  minutter_kjokken integer not null default 45 check (minutter_kjokken between 5 and 240),
  minutter_proshop integer not null default 45 check (minutter_proshop between 5 and 240),
  siste_nr integer not null default 0
);

create table if not exists public.golf_varer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  type text not null default 'vare' check (type in ('vare', 'meny')),
  gruppe text not null default 'annet' check (gruppe in ('mat', 'drikke', 'golfballer', 'utstyr', 'klaer', 'annet')),
  navn text not null check (length(btrim(navn)) between 1 and 80),
  beskrivelse text not null default '' check (length(beskrivelse) <= 600),
  varenr text check (length(varenr) <= 60),
  bilde text check (bilde ~ '^https://' and length(bilde) <= 500),
  pris_ore integer not null check (pris_ore between 100 and 10000000),
  -- Null = lageret telles ikke (mat som lages på stedet). En meny har aldri eget lager, det følger av innholdet.
  antall integer check (antall is null or (antall >= 0 and type = 'vare')),
  -- Så mange holdes igjen til disken: med 2 blir varen utsolgt på nett når det er to igjen i hylla.
  holdes_igjen integer not null default 0 check (holdes_igjen between 0 and 1000),
  aktiv boolean not null default true,
  steder text[] not null default '{clubkey,nettside}' check (steder <@ array['clubkey', 'nettside', 'golfbilskjerm', 'safegolf']),
  anledninger text[] not null default '{naa,runden,simulator}' check (anledninger <@ array['naa', 'runden', 'simulator']),
  endret timestamptz not null default now(),
  unique (id, tenant_id)
);
-- Prisen for medlemmer klubben har bekreftet (clubkey-medlem-2026-12-23.sql). Gjelder bare når den er lavere enn prisen.
alter table public.golf_varer add column if not exists medlemspris_ore integer check (medlemspris_ore between 100 and 10000000);
-- Omtrent hvor mange minutter det tar å gjøre varen klar. 0 = den er klar med en gang. En meny tar like lang tid som det
-- som tar lengst i den. Ingen får en hentetid som er tidligere enn dette.
alter table public.golf_varer add column if not exists lagetid_min integer not null default 0 check (lagetid_min between 0 and 240);
create index if not exists golf_varer_tenant_idx on public.golf_varer (tenant_id);

-- Fremmednøklene har med klubben, så en meny aldri kan inneholde en annen klubbs vare.
create table if not exists public.golf_meny_innhold (
  tenant_id uuid not null,
  meny_id uuid not null,
  vare_id uuid not null,
  antall integer not null check (antall between 1 and 20),
  primary key (meny_id, vare_id),
  foreign key (meny_id, tenant_id) references public.golf_varer (id, tenant_id) on delete cascade,
  foreign key (vare_id, tenant_id) references public.golf_varer (id, tenant_id)
);
create index if not exists golf_meny_innhold_vare_idx on public.golf_meny_innhold (vare_id);

create table if not exists public.golf_butikk_ordre (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nr integer not null,
  -- venter = venter på betaling, varene er holdt av
  status text not null check (status in ('venter', 'ny', 'klar', 'hentet', 'avbrutt')),
  sted text not null check (sted in ('clubkey', 'nettside', 'safegolf')),
  anledning text not null check (anledning in ('naa', 'runden', 'simulator')),
  hentes timestamptz,
  navn text not null,
  telefon text not null,
  epost text not null,
  belop_ore integer not null,
  -- Klubben tok betalt i kassen da varene ble hentet.
  betalt_hos_klubben boolean not null default false,
  created_at timestamptz not null default now(),
  klar_tid timestamptz,
  hentet_tid timestamptz,
  unique (tenant_id, nr)
);
-- 26.12.2026: bestillinger lagt inn fra butikken i SafeGolf.
alter table public.golf_butikk_ordre drop constraint if exists golf_butikk_ordre_sted_check;
alter table public.golf_butikk_ordre add constraint golf_butikk_ordre_sted_check check (sted in ('clubkey', 'nettside', 'safegolf'));
-- Hvor lang tid bestillingen tar, låst da den ble lagt inn, og når den tiden begynte å løpe: da klubben fikk den (etter
-- betalingen), eller da kunden sist endret hentetiden.
alter table public.golf_butikk_ordre add column if not exists lagetid_min integer not null default 0, add column if not exists fra_tid timestamptz;
create or replace function public.golf_butikk_fra_tid()
returns trigger language plpgsql set search_path = '' as $$ begin new.fra_tid := now(); return new; end $$;
drop trigger if exists golf_butikk_fra_tid on public.golf_butikk_ordre;
create trigger golf_butikk_fra_tid before insert or update of status on public.golf_butikk_ordre
  for each row when (new.status = 'ny' and new.fra_tid is null) execute function public.golf_butikk_fra_tid();
create index if not exists golf_butikk_ordre_status_idx on public.golf_butikk_ordre (tenant_id, status, created_at);

-- Én linje per vare. En meny blir til linjer for det den inneholder, med sin del av menyprisen, så mat og utstyr
-- får hver sin mva. Id-en er kilden i salgsjournalen.
create table if not exists public.golf_butikk_linjer (
  id uuid primary key default gen_random_uuid(),
  ordre_id uuid not null references public.golf_butikk_ordre(id) on delete cascade,
  vare_id uuid references public.golf_varer(id) on delete set null,
  navn text not null,
  gruppe text not null,
  meny text,
  antall integer not null,
  belop_ore integer not null check (belop_ore >= 0),
  fra_lager boolean not null,
  plukket_tid timestamptz,
  -- Stedet har meldt sin del ferdig (og levert den dit bestillingen samles).
  levert_tid timestamptz
);
create index if not exists golf_butikk_linjer_ordre_idx on public.golf_butikk_linjer (ordre_id);
create index if not exists golf_butikk_linjer_vare_idx on public.golf_butikk_linjer (vare_id);

-- Skjermene i klubben (www.clubkey.no/store). «kjokken» ser mat og drikke, «proshop» resten, «alle» alt. «tavle» er skjermen
-- kundene ser: bare numre. En skjerm kobles til med en engangskode fra portalen, og har siden sin egen nøkkel.
create table if not exists public.golf_butikk_skjermer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  navn text not null check (length(btrim(navn)) between 1 and 60),
  stasjon text not null check (stasjon in ('alle', 'kjokken', 'proshop', 'tavle')),
  kode text unique,
  kode_utloper timestamptz,
  nokkel_hash text unique,
  sist_sett timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists golf_butikk_skjermer_tenant_idx on public.golf_butikk_skjermer (tenant_id);

do $$ declare t text; begin
  foreach t in array array['golf_butikk', 'golf_varer', 'golf_meny_innhold', 'golf_butikk_ordre', 'golf_butikk_linjer', 'golf_butikk_skjermer'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

alter table public.clubkey_bestillinger drop constraint if exists clubkey_bestillinger_type_check;
alter table public.clubkey_bestillinger add constraint clubkey_bestillinger_type_check check (type in ('tid', 'golfbil', 'kurs', 'baller', 'butikk', 'ai')); -- «ai»: clubkey-ai-trener-2026-12-26.sql

-- Hvem som gjør en vare klar.
create or replace function public.golf_butikk_stasjon(p_gruppe text)
returns text language sql immutable set search_path = '' as $$ select case when p_gruppe in ('mat', 'drikke') then 'kjokken' else 'proshop' end $$;

-- Hvor mange som kan selges nå. Null = ingen grense.
create or replace function public.golf_vare_ledig(v public.golf_varer)
returns integer language sql stable security definer set search_path = '' as $$
  select case when not v.aktiv then 0
    when v.type = 'vare' then case when v.antall is null then null else greatest(v.antall - v.holdes_igjen, 0) end
    else (select case when count(*) = 0 or bool_or(not x.aktiv) then 0
                 else min(case when x.antall is null then null else greatest(x.antall - x.holdes_igjen, 0) / i.antall end) end
            from public.golf_meny_innhold i join public.golf_varer x on x.id = i.vare_id where i.meny_id = v.id) end;
$$;

-- Legger varene i en bestilling tilbake på lageret. Låser i samme rekkefølge som ved kjøp, så to aldri står og venter på hverandre.
create or replace function public.golf_butikk_tilbake(p_ordre uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.golf_varer where id in (select vare_id from public.golf_butikk_linjer where ordre_id = p_ordre and fra_lager) order by id for update;
  update public.golf_varer v set antall = v.antall + l.n
    from (select vare_id, sum(antall)::integer n from public.golf_butikk_linjer where ordre_id = p_ordre and fra_lager group by 1) l
   where v.id = l.vare_id and v.antall is not null;
end $$;

-- Bestillinger som aldri ble betalt, gir varene tilbake. Stripe-siden er åpen i 35 minutter. Navn og telefon slettes etter 90 dager.
create or replace function public.golf_butikk_rydd(p_tenant uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  for v_id in select o.id from public.golf_butikk_ordre o
               where o.tenant_id = p_tenant and o.status = 'venter' and o.created_at < now() - interval '45 minutes' for update skip locked loop
    update public.golf_butikk_ordre set status = 'avbrutt' where id = v_id;
    perform public.golf_butikk_tilbake(v_id);
  end loop;
  update public.golf_butikk_ordre set navn = '', telefon = '', epost = ''
   where tenant_id = p_tenant and status in ('hentet', 'avbrutt') and navn <> '' and created_at < now() - interval '90 days';
end $$;

-- Det som selges et sted. Antallet på lager gis aldri ut, bare om det er lite igjen, og hvor mange man kan ta (høyst 10).
create or replace function public.public_clubkey_butikk(p_slug text, p_sted text default 'clubkey')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_b public.golf_butikk%rowtype;
begin
  select * into v_b from public.golf_butikk where tenant_id = v_id;
  if v_id is null or v_b.apen is not true then return jsonb_build_object('ok', true, 'apen', false); end if;
  perform public.golf_butikk_rydd(v_id);
  return jsonb_build_object('ok', true, 'apen', true, 'hentetid', true, 'hentested', v_b.hentested, 'hentested_proshop', v_b.hentested_proshop, 'samling', v_b.samling, 'varer', coalesce((
    select jsonb_agg(jsonb_build_object('id', v.id, 'type', v.type, 'gruppe', v.gruppe, 'navn', v.navn, 'beskrivelse', v.beskrivelse,
             'bilde', v.bilde, 'pris_ore', v.pris_ore, 'medlemspris_ore', case when v.medlemspris_ore < v.pris_ore then v.medlemspris_ore end, 'anledninger', v.anledninger,
             'maks', least(coalesce(l.ledig, 10), 10), 'faa_igjen', coalesce(l.ledig between 1 and 3, false),
             'lagetid', case when v.type = 'meny' then coalesce(i.lagetid, 0) else v.lagetid_min end,
             'innhold', i.innhold, 'for_ore', i.for_ore, 'stasjon', case when v.type = 'meny' then i.stasjon else public.golf_butikk_stasjon(v.gruppe) end) order by v.type, v.gruppe, v.navn)
      from public.golf_varer v
      cross join lateral (select public.golf_vare_ledig(v) as ledig) l
      left join lateral (select jsonb_agg(jsonb_build_object('navn', x.navn, 'antall', m.antall) order by x.pris_ore desc) innhold,
                                sum(x.pris_ore * m.antall) for_ore, max(x.lagetid_min) lagetid,
                                case when count(distinct public.golf_butikk_stasjon(x.gruppe)) > 1 then 'begge' else min(public.golf_butikk_stasjon(x.gruppe)) end stasjon
                           from public.golf_meny_innhold m join public.golf_varer x on x.id = m.vare_id where m.meny_id = v.id) i on true
     where v.tenant_id = v_id and v.aktiv and p_sted = any(v.steder)), '[]'::jsonb));
end $$;

-- Hva kunden får vite når hentetiden er tidligere enn kjøkkenet rekker. Null = tiden er grei. To minutters slakk til å fylle ut kassen.
create or replace function public.golf_butikk_for_tidlig(p_hentes timestamptz, p_minutter integer)
returns text language sql stable set search_path = '' as $$
  select case when p_hentes < now() + make_interval(mins => p_minutter - 2) then
    'Dette tar ca. ' || p_minutter || ' minutter å gjøre klart. Velg kl. ' || to_char((date_bin('5 minutes', now() + make_interval(mins => p_minutter, secs => 299), 'epoch')) at time zone 'Europe/Oslo', 'HH24:MI') || ' eller senere.' end;
$$;

-- Lager en bestilling og holder av varene. p_linjer: [{ id, antall }]. p_belop_ore er summen kunden så: er prisen endret
-- i mellomtiden, stopper vi heller enn å ta et annet beløp. Med Stripe venter bestillingen på betaling, ellers går den rett til klubben.
-- p_okt_hash: økten til kunden, bare for medlemspris. Om hen er bekreftet medlem HER, avgjøres i databasen.
drop function if exists public.golf_butikk_bestill(text, text, jsonb, integer, text, timestamptz, text, text, text, boolean, text);
create or replace function public.golf_butikk_bestill(p_slug text, p_sted text, p_linjer jsonb, p_belop_ore integer, p_anledning text,
  p_hentes timestamptz, p_navn text, p_telefon text, p_epost text, p_betal boolean, p_ip text, p_okt_hash text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.clubkey_klubb_id(p_slug); v_ordre uuid := gen_random_uuid(); v_nr integer; v_sum integer := 0; v_tittel text := '';
  l record; d record; v public.golf_varer%rowtype; v_full integer; v_rest integer; v_igjen integer; v_del integer;
  v_medlem boolean := false; v_lagetid integer;
begin
  if v_id is null or p_sted is null or p_sted not in ('clubkey', 'nettside', 'safegolf') or not exists (select 1 from public.golf_butikk where tenant_id = v_id and apen) then
    return jsonb_build_object('ok', false, 'error', 'Butikken er stengt nå');
  end if;
  if p_betal is distinct from (public.clubkey_stripe_konto(v_id) is not null) then
    return jsonb_build_object('ok', false, 'error', 'Klubben har endret hvordan man betaler. Last siden på nytt.');
  end if;
  if length(btrim(coalesce(p_navn, ''))) not between 2 and 120 or length(regexp_replace(coalesce(p_telefon, ''), '\D', '', 'g')) not between 8 and 15
     or length(p_telefon) > 30 or coalesce(p_epost, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_epost) > 200 then
    return jsonb_build_object('ok', false, 'error', 'Fyll inn navn, mobil og e-post');
  end if;
  if p_anledning is null or p_anledning not in ('naa', 'runden', 'simulator') then return jsonb_build_object('ok', false, 'error', 'Velg når du skal ha varene'); end if;
  -- I SafeGolf er man midt i runden. Der gjelder bare krysset for SafeGolf på varen, ikke valget «Når kan den bestilles til?».
  if p_sted = 'safegolf' and p_anledning <> 'naa' then return jsonb_build_object('ok', false, 'error', 'Velg når du skal ha varene'); end if;
  if p_anledning <> 'naa' and (p_hentes is null or p_hentes <= now() or p_hentes > now() + interval '62 days') then
    return jsonb_build_object('ok', false, 'error', 'Velg et klokkeslett som ikke er passert');
  end if;
  -- «Nå» uten klokkeslett er så fort den er klar. Med klokkeslett er det senere samme dag, f.eks. når man passerer klubbhuset.
  if p_anledning = 'naa' and (p_hentes <= now() or p_hentes > now() + interval '12 hours') then
    return jsonb_build_object('ok', false, 'error', 'Velg et klokkeslett de neste 12 timene');
  end if;
  if jsonb_typeof(p_linjer) is distinct from 'array' or jsonb_array_length(p_linjer) not between 1 and 30
     or exists (select 1 from jsonb_array_elements(p_linjer) e where coalesce(e ->> 'antall', '') !~ '^([1-9]|10)$' or coalesce(e ->> 'id', '') !~ '^[0-9a-fA-F-]{36}$')
     or (select count(*) <> count(distinct lower(e ->> 'id')) from jsonb_array_elements(p_linjer) e) then
    return jsonb_build_object('ok', false, 'error', 'Handlekurven er ugyldig');
  end if;
  if public.flomgrense_treff('clubkey-butikk:' || v_id || ':' || coalesce(p_ip, ''), 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Prøv igjen senere.');
  end if;
  perform public.golf_butikk_rydd(v_id);
  if p_okt_hash is not null then v_medlem := public.clubkey_konto_medlem(p_okt_hash, v_id); end if;

  -- Én bestilling om gangen per klubb: ingen kan kjøpe den samme siste varen, og hentenumrene blir fortløpende.
  update public.golf_butikk set siste_nr = siste_nr + 1 where tenant_id = v_id returning siste_nr into v_nr;
  insert into public.golf_butikk_ordre (id, tenant_id, nr, status, sted, anledning, hentes, navn, telefon, epost, belop_ore)
  values (v_ordre, v_id, v_nr, case when p_betal then 'venter' else 'ny' end, p_sted, p_anledning, p_hentes,
          btrim(p_navn), btrim(p_telefon), btrim(p_epost), 0);

  for l in select (e ->> 'id')::uuid as id, (e ->> 'antall')::integer as antall from jsonb_array_elements(p_linjer) with ordinality x(e, nr) order by x.nr loop
    select * into v from public.golf_varer where id = l.id and tenant_id = v_id and aktiv and p_sted = any(steder) and (p_sted = 'safegolf' or p_anledning = any(anledninger));
    if not found then raise exception using errcode = 'P0B01', message = 'En av varene selges ikke lenger. Se over handlekurven.'; end if;
    if v_medlem then v.pris_ore := least(v.pris_ore, v.medlemspris_ore); end if;
    v_sum := v_sum + v.pris_ore * l.antall;
    v_tittel := v_tittel || case when v_tittel = '' then '' else ', ' end || case when l.antall > 1 then l.antall || ' × ' else '' end || v.navn;
    if v.type = 'vare' then
      insert into public.golf_butikk_linjer (ordre_id, vare_id, navn, gruppe, antall, belop_ore, fra_lager)
      values (v_ordre, v.id, v.navn, v.gruppe, l.antall, v.pris_ore * l.antall, v.antall is not null);
    else
      -- Menyprisen fordeles etter det varene koster hver for seg. Siste vare tar avrundingen, så summen alltid stemmer.
      select sum(x.pris_ore * m.antall), count(*) into v_full, v_igjen from public.golf_meny_innhold m join public.golf_varer x on x.id = m.vare_id where m.meny_id = v.id;
      if v_igjen = 0 then raise exception using errcode = 'P0B01', message = v.navn || ' er utsolgt'; end if;
      v_rest := v.pris_ore * l.antall;
      for d in select x.*, m.antall as per_meny from public.golf_meny_innhold m join public.golf_varer x on x.id = m.vare_id where m.meny_id = v.id order by x.pris_ore, x.id loop
        v_del := case when v_igjen = 1 then v_rest else round(v.pris_ore::numeric * l.antall * d.pris_ore * d.per_meny / v_full) end;
        v_rest := v_rest - v_del; v_igjen := v_igjen - 1;
        if not d.aktiv then raise exception using errcode = 'P0B01', message = v.navn || ' er utsolgt'; end if;
        insert into public.golf_butikk_linjer (ordre_id, vare_id, navn, gruppe, meny, antall, belop_ore, fra_lager)
        values (v_ordre, d.id, d.navn, d.gruppe, v.navn, d.per_meny * l.antall, v_del, d.antall is not null);
      end loop;
    end if;
  end loop;
  if v_sum is distinct from p_belop_ore then raise exception using errcode = 'P0B01', message = 'Prisen er endret. Se over handlekurven.'; end if;

  select coalesce(max(x.lagetid_min), 0) into v_lagetid from public.golf_butikk_linjer i join public.golf_varer x on x.id = i.vare_id where i.ordre_id = v_ordre;
  if public.golf_butikk_for_tidlig(p_hentes, v_lagetid) is not null then
    raise exception using errcode = 'P0B01', message = public.golf_butikk_for_tidlig(p_hentes, v_lagetid); end if;

  -- Trekk fra lageret, i fast rekkefølge. Samme vare kan ligge både alene og i en meny, så de telles sammen.
  for d in select vare_id, min(navn) navn, sum(antall)::integer n from public.golf_butikk_linjer where ordre_id = v_ordre and fra_lager group by 1 order by 1 loop
    update public.golf_varer set antall = antall - d.n where id = d.vare_id and antall - holdes_igjen >= d.n;
    if not found then
      raise exception using errcode = 'P0B01', message = case when exists (select 1 from public.golf_varer where id = d.vare_id and antall > holdes_igjen)
        then 'Det er ikke nok igjen av ' || d.navn else d.navn || ' er utsolgt' end;
    end if;
  end loop;
  update public.golf_butikk_ordre set belop_ore = v_sum, lagetid_min = v_lagetid where id = v_ordre;
  return public.clubkey_kvittering(v_id, 'butikk', v_ordre::text, v_tittel, null, null, v_sum) || jsonb_build_object('ordre', public.golf_butikk_kvittering(v_ordre));
exception when sqlstate 'P0B01' then
  return jsonb_build_object('ok', false, 'error', sqlerrm); -- alt over er rullet tilbake
end $$;

-- Hvem som samler og leverer ut: stedet som har alt, ellers det klubben har valgt. Null = den som blir ferdig sist.
create or replace function public.golf_butikk_utlever(p_ordre uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when count(distinct public.golf_butikk_stasjon(l.gruppe)) = 1 then min(public.golf_butikk_stasjon(l.gruppe)) else nullif(min(b.samling), 'felles') end
    from public.golf_butikk_ordre o join public.golf_butikk_linjer l on l.ordre_id = o.id join public.golf_butikk b on b.tenant_id = o.tenant_id where o.id = p_ordre;
$$;

create or replace function public.golf_butikk_hentested(p_ordre uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when public.golf_butikk_utlever(p_ordre) = 'proshop' and b.hentested_proshop <> '' then b.hentested_proshop else b.hentested end
    from public.golf_butikk_ordre o join public.golf_butikk b on b.tenant_id = o.tenant_id where o.id = p_ordre;
$$;

create or replace function public.golf_butikk_kan_endre(p_o public.golf_butikk_ordre)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_o.status = 'ny' and not exists (select 1 from public.golf_butikk_linjer l where l.ordre_id = p_o.id and (l.plukket_tid is not null or l.levert_tid is not null));
$$;
create or replace function public.golf_butikk_kan_naa(p_o public.golf_butikk_ordre)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_o.anledning = 'naa' or not exists (select 1 from public.golf_butikk_linjer l left join public.golf_varer x on x.id = l.vare_id
    where l.ordre_id = p_o.id and not coalesce('naa' = any(x.anledninger), false));
$$;

create or replace function public.golf_butikk_kvittering(p_ordre uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nr', o.nr, 'status', o.status, 'anledning', o.anledning, 'hentes', o.hentes, 'hentested', public.golf_butikk_hentested(o.id))
    from public.golf_butikk_ordre o where o.id = p_ordre;
$$;

-- Kunden endrer når bestillingen hentes, til klubben har begynt på den. p_hentes null = så fort den er klar, som bare går når
-- varene kan bestilles til «nå». Bundet til klubben OG nøkkelen til bestillingen.
create or replace function public.public_clubkey_butikk_hentetid(p_slug text, p_id uuid, p_nokkel text, p_hentes timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_o public.golf_butikk_ordre%rowtype; v_feil text;
begin
  -- Bestillingen før ordren, som på skjermene og i betalingen.
  select o.* into v_o from public.clubkey_bestillinger b join public.golf_butikk_ordre o on o.id::text = b.ref and o.tenant_id = b.tenant_id
   where b.id = p_id and b.type = 'butikk' and b.tenant_id = public.clubkey_klubb_id(p_slug)
     and b.nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex');
  if v_o.id is null then return jsonb_build_object('ok', false, 'error', 'Fant ikke bestillingen.'); end if;
  perform 1 from public.clubkey_bestillinger where id = p_id for update;
  select * into v_o from public.golf_butikk_ordre where id = v_o.id for update;
  if not public.golf_butikk_kan_endre(v_o) then return jsonb_build_object('ok', false, 'error', 'De har begynt på bestillingen, så tiden kan ikke endres.'); end if;
  v_feil := case when p_hentes is null and not public.golf_butikk_kan_naa(v_o) then 'Noe av dette må bestilles til et klokkeslett.'
    when p_hentes <= now() then 'Velg et klokkeslett som ikke er passert'
    when p_hentes > now() + case when v_o.anledning = 'naa' then interval '12 hours' else interval '62 days' end then 'Tiden er for langt frem.'
    else public.golf_butikk_for_tidlig(p_hentes, v_o.lagetid_min) end;
  if v_feil is not null then return jsonb_build_object('ok', false, 'error', v_feil); end if;
  update public.golf_butikk_ordre set hentes = p_hentes, fra_tid = now() where id = v_o.id;
  return jsonb_build_object('ok', true, 'ordre', public.golf_butikk_kvittering(v_o.id));
end $$;

-- Klubber uten Stripe: bestill nå, betal når du henter.
drop function if exists public.public_clubkey_butikk_bestill(text, jsonb, integer, text, timestamptz, text, text, text, text);
create or replace function public.public_clubkey_butikk_bestill(p_slug text, p_linjer jsonb, p_belop_ore integer, p_anledning text,
  p_hentes timestamptz, p_navn text, p_telefon text, p_epost text, p_sted text default 'clubkey', p_okt text default null)
returns jsonb language sql security definer set search_path = '' as $$
  select public.golf_butikk_bestill(p_slug, p_sted, p_linjer, p_belop_ore, p_anledning, p_hentes, p_navn, p_telefon, p_epost, false, public.klient_ip(),
    encode(sha256(convert_to(p_okt, 'UTF8')), 'hex'));
$$;

-- Betalingen til en bestilling, for den som har nøkkelen. Brukes når kunden avbryter hos Stripe.
create or replace function public.clubkey_betaling_min(p_slug text, p_bestilling uuid, p_nokkel text)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.clubkey_betalinger p join public.clubkey_bestillinger b on b.id = p.bestilling_id
   where b.id = p_bestilling and b.type = 'butikk' and b.tenant_id = public.clubkey_klubb_id(p_slug) and p.status = 'venter'
     and b.nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex');
$$;

/* ------------------------------------------------------------------ gjøre klar og hente: portalen og skjermene */

-- «klar» gir kunden beskjed i appen og på tavla. «hentet» på en bestilling som ikke er betalt i appen, betyr at klubben har tatt betalt.
create or replace function public.golf_butikk_sett_status(p_tenant uuid, p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_o public.golf_butikk_ordre%rowtype; v_betaling text;
begin
  -- Samme låserekkefølge som betalingen: bestillingen først.
  perform 1 from public.clubkey_bestillinger where tenant_id = p_tenant and type = 'butikk' and ref = p_id::text for update;
  select * into v_o from public.golf_butikk_ordre where id = p_id and tenant_id = p_tenant for update;
  if not found or v_o.status not in ('ny', 'klar') or p_status is null or p_status not in ('ny', 'klar', 'hentet') then raise exception 'ugyldig status' using errcode = '22023'; end if;
  select p.status into v_betaling from public.clubkey_bestillinger b join public.clubkey_betalinger p on p.bestilling_id = b.id
   where b.tenant_id = p_tenant and b.type = 'butikk' and b.ref = p_id::text and p.status in ('venter', 'betalt', 'refunderes') limit 1;
  if p_status = 'hentet' and v_betaling = 'venter' then raise exception 'kunden betaler nå' using errcode = '55006'; end if;
  if p_status <> 'ny' then update public.golf_butikk_linjer set plukket_tid = coalesce(plukket_tid, now()), levert_tid = coalesce(levert_tid, now()) where ordre_id = p_id; end if;
  update public.golf_butikk_ordre set status = p_status,
         klar_tid = case when p_status <> 'ny' then coalesce(klar_tid, now()) end, hentet_tid = case when p_status = 'hentet' then now() end,
         betalt_hos_klubben = p_status = 'hentet' and v_betaling is null
   where id = p_id;
end $$;

-- Skjermen taster koden fra portalen og får sin egen nøkkel. Koden virker én gang, i et kvarter.
create or replace function public.public_butikkskjerm_koble(p_kode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_nokkel text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'); v_id uuid;
begin
  if public.flomgrense_treff('clubkey-skjerm:' || public.klient_ip(), 10, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Vent ti minutter.');
  end if;
  update public.golf_butikk_skjermer set nokkel_hash = encode(sha256(convert_to(v_nokkel, 'UTF8')), 'hex'), kode = null, kode_utloper = null, sist_sett = now()
   where kode = upper(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g')) and kode_utloper > now() and public.golf_modul_paa(tenant_id, 'clubkey') returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Koden er feil eller utløpt. Lag en ny i kundeportalen.'); end if;
  return jsonb_build_object('ok', true, 'nokkel', v_nokkel);
end $$;

create or replace function public.golf_butikk_skjerm(p_nokkel text)
returns public.golf_butikk_skjermer language sql stable security definer set search_path = '' as $$
  select s.* from public.golf_butikk_skjermer s
   where s.nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex') and public.golf_modul_paa(s.tenant_id, 'clubkey');
$$;

-- Bestillingene til en skjerm. Tavla får bare numre. Ingen skjerm får telefon eller e-post.
create or replace function public.public_butikkskjerm(p_nokkel text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.golf_butikk_skjermer%rowtype; v_b public.golf_butikk%rowtype;
begin
  v := public.golf_butikk_skjerm(p_nokkel);
  if v.id is null then return jsonb_build_object('ok', false, 'ukjent', true); end if;
  if v.sist_sett is null or v.sist_sett < now() - interval '1 minute' then
    update public.golf_butikk_skjermer set sist_sett = now() where id = v.id;
    perform public.golf_butikk_rydd(v.tenant_id);
  end if;
  select * into v_b from public.golf_butikk where tenant_id = v.tenant_id;
  return jsonb_build_object('ok', true, 'navn', v.navn, 'stasjon', v.stasjon,
    'steder', jsonb_build_object('kjokken', v_b.navn_kjokken, 'proshop', v_b.navn_proshop),
    'klargjor', case v.stasjon when 'kjokken' then v_b.minutter_kjokken when 'proshop' then v_b.minutter_proshop else greatest(v_b.minutter_kjokken, v_b.minutter_proshop) end,
    'klubb', (select t.name from public.tenants t where t.id = v.tenant_id),
    'hentested', coalesce(v_b.hentested, ''),
    'ordre', coalesce((select jsonb_agg(case when v.stasjon = 'tavle'
        then jsonb_build_object('id', o.id, 'nr', o.nr, 'status', o.status, 'hentes', o.hentes, 'klar_tid', o.klar_tid, 'hentested', public.golf_butikk_hentested(o.id))
        else jsonb_build_object('id', o.id, 'nr', o.nr, 'status', o.status, 'anledning', o.anledning, 'hentes', o.hentes, 'bestilt', coalesce(o.fra_tid, o.created_at), 'lagetid', o.lagetid_min, 'klar_tid', o.klar_tid,
          'navn', o.navn, 'belop_ore', o.belop_ore, 'utlever', u.sted,
          'betalt', exists (select 1 from public.clubkey_bestillinger b join public.clubkey_betalinger p on p.bestilling_id = b.id where b.tenant_id = v.tenant_id and b.type = 'butikk' and b.ref = o.id::text and p.status = 'betalt'),
          'linjer', (select jsonb_agg(jsonb_build_object('id', l.id, 'navn', l.navn, 'antall', l.antall, 'meny', l.meny, 'stasjon', public.golf_butikk_stasjon(l.gruppe), 'plukket', l.plukket_tid is not null, 'levert', l.levert_tid is not null)
                       order by public.golf_butikk_stasjon(l.gruppe), l.meny nulls last, l.navn, l.id) from public.golf_butikk_linjer l where l.ordre_id = o.id)) end order by coalesce(o.hentes, o.created_at), o.nr)
      from public.golf_butikk_ordre o cross join lateral (select public.golf_butikk_utlever(o.id) sted) u
     where o.tenant_id = v.tenant_id and o.status in ('ny', 'klar')
       -- En klar bestilling står bare hos den som leverer den ut.
       and (o.status = 'ny' or v.stasjon in ('alle', 'tavle') or u.sted is null or u.sted = v.stasjon)
       and (v.stasjon in ('alle', 'tavle') or exists (select 1 from public.golf_butikk_linjer l where l.ordre_id = o.id and public.golf_butikk_stasjon(l.gruppe) = v.stasjon))), '[]'::jsonb));
end $$;

-- Det skjermen kan gjøre: krysse av en vare, melde sin del ferdig, angre og levere ut. Bare stedet som samler bestillingen,
-- gir kunden beskjed og leverer ut. «samlet» er når det stedet har alt selv, f.eks. baller fra eget lager. Tavla kan ingenting.
create or replace function public.public_butikkskjerm_gjor(p_nokkel text, p_ordre uuid, p_handling text, p_linje uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.golf_butikk_skjermer%rowtype; v_status text; v_utlever text; v_leverer boolean;
begin
  v := public.golf_butikk_skjerm(p_nokkel);
  if v.id is null then return jsonb_build_object('ok', false, 'ukjent', true); end if;
  if v.stasjon = 'tavle' or p_handling is null then return jsonb_build_object('ok', false, 'error', 'Denne skjermen kan ikke gjøre det'); end if;
  -- Bestillingen før ordren, som i betalingen, så to skjermer og en betaling aldri står og venter på hverandre.
  perform 1 from public.clubkey_bestillinger where tenant_id = v.tenant_id and type = 'butikk' and ref = p_ordre::text for update;
  select o.status into v_status from public.golf_butikk_ordre o where o.id = p_ordre and o.tenant_id = v.tenant_id for update;
  if v_status is null or v_status not in ('ny', 'klar') or (v.stasjon <> 'alle' and not exists (
       select 1 from public.golf_butikk_linjer l where l.ordre_id = p_ordre and public.golf_butikk_stasjon(l.gruppe) = v.stasjon)) then return jsonb_build_object('ok', false, 'error', 'Bestillingen er allerede hentet eller avbestilt'); end if;

  v_utlever := public.golf_butikk_utlever(p_ordre);
  v_leverer := v.stasjon = 'alle' or v_utlever is null or v_utlever = v.stasjon;
  if not v_leverer and p_handling in ('samlet', 'angre', 'hentet') then return jsonb_build_object('ok', false, 'error', 'Bestillingen leveres ut et annet sted'); end if;

  if p_handling in ('plukk', 'angre_plukk') and v_status = 'ny' then
    update public.golf_butikk_linjer l set plukket_tid = case when p_handling = 'plukk' then now() end, levert_tid = null
     where l.id = p_linje and l.ordre_id = p_ordre and v.stasjon in ('alle', public.golf_butikk_stasjon(l.gruppe));
  elsif p_handling = 'ferdig' and v_status = 'ny' then
    update public.golf_butikk_linjer l set plukket_tid = coalesce(plukket_tid, now()), levert_tid = coalesce(levert_tid, now()) where l.ordre_id = p_ordre and v.stasjon in ('alle', public.golf_butikk_stasjon(l.gruppe));
    if v_leverer and not exists (select 1 from public.golf_butikk_linjer where ordre_id = p_ordre and levert_tid is null) then
      perform public.golf_butikk_sett_status(v.tenant_id, p_ordre, 'klar');
    end if;
  elsif p_handling = 'samlet' and v_status = 'ny' then
    perform public.golf_butikk_sett_status(v.tenant_id, p_ordre, 'klar');
  elsif p_handling = 'angre' and v_status = 'klar' then
    perform public.golf_butikk_sett_status(v.tenant_id, p_ordre, 'ny');
  elsif p_handling = 'hentet' and v_status = 'klar' then
    begin
      perform public.golf_butikk_sett_status(v.tenant_id, p_ordre, 'hentet');
    exception when object_in_use then return jsonb_build_object('ok', false, 'error', 'Kunden betaler i appen akkurat nå. Vent litt.');
    end;
  end if; -- ellers har en annen skjerm gjort det først, og det nye bildet viser det
  return public.public_butikkskjerm(p_nokkel);
end $$;

/* ------------------------------------------------------------------ clubkey-funksjonene som må kjenne butikken */

create or replace function public.clubkey_booking_status(b public.clubkey_bestillinger)
returns text language sql stable security definer set search_path = '' as $$
  select case b.type
    when 'tid' then coalesce((select case when s.status = 'avmeldt' then 'avbestilt' else 'bekreftet' end
                                from public.golf_modul_paameldinger s where s.id::text = b.ref), 'avbestilt')
    when 'golfbil' then coalesce((select case when g ->> 'status' = 'cancelled' then 'avbestilt' else 'bekreftet' end
                                    from public.tenants t, jsonb_array_elements(t.booking_rules -> 'buggies' -> 'bookings') g
                                   where t.id = b.tenant_id and g ->> 'id' = b.ref limit 1), 'avbestilt')
    when 'baller' then case when b.ref like 'venter:%' then 'venter' else
      coalesce((select case when k.brukt >= k.maks_bruk then 'brukt' else 'bekreftet' end
                  from public.betalingsterminal_koder k where k.id::text = b.ref), 'brukt') end
    when 'butikk' then coalesce((select case o.status when 'venter' then 'venter' when 'hentet' then 'brukt' when 'avbrutt' then 'avbestilt' else 'bekreftet' end
                                   from public.golf_butikk_ordre o where o.id::text = b.ref), 'avbestilt')
    else 'bekreftet' end;
$$;

create or replace function public.clubkey_fort_betalt(b public.clubkey_bestillinger)
returns boolean language sql stable security definer set search_path = '' as $$
  select case b.type
    when 'tid' then exists (select 1 from public.golf_modul_paameldinger s where s.id::text = b.ref and s.betaling_status in ('betalt', 'refundert'))
    when 'kurs' then exists (select 1 from public.course_signups s where s.id = public.clubkey_kurspaamelding(b) and s.betaling_status in ('betalt', 'refundert'))
    when 'butikk' then exists (select 1 from public.golf_butikk_ordre o where o.id::text = b.ref and o.betalt_hos_klubben)
    else false end;
$$;

-- Betalingen avgjør hva som skjer med varene. En trigger, så det gjelder uansett hvilken vei betalingen endres.
create or replace function public.golf_butikk_betaling()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ordre uuid;
begin
  select o.id into v_ordre from public.clubkey_bestillinger b join public.golf_butikk_ordre o on o.id::text = b.ref
   where b.id = new.bestilling_id and b.type = 'butikk' for update of o;
  if not found then return null; end if;
  if new.status = 'betalt' then
    update public.golf_butikk_ordre set status = 'ny' where id = v_ordre and status = 'venter';
  elsif new.status = 'avbrutt' and new.okt is not null then -- uten økt svarte Stripe aldri, og betalingen startes på nytt
    update public.golf_butikk_ordre set status = 'avbrutt' where id = v_ordre and status = 'venter';
    if found then perform public.golf_butikk_tilbake(v_ordre); end if;
  elsif new.status = 'refundert' then -- klubben refunderte selv i Stripe
    update public.golf_butikk_ordre set status = 'avbrutt' where id = v_ordre and status in ('ny', 'klar');
    if found then perform public.golf_butikk_tilbake(v_ordre); end if;
  end if;
  return null;
end $$;
drop trigger if exists golf_butikk_betaling_trg on public.clubkey_betalinger;
create trigger golf_butikk_betaling_trg after update of status on public.clubkey_betalinger
  for each row when (old.status is distinct from new.status) execute function public.golf_butikk_betaling();

create or replace function public.public_clubkey_mine(p_slug text, p_nokler jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug);
begin
  if v_id is null or jsonb_typeof(p_nokler) is distinct from 'array' or jsonb_array_length(p_nokler) > 100 then
    return jsonb_build_object('ok', false, 'error', 'Ugyldig forespørsel');
  end if;
  return jsonb_build_object('ok', true, 'bestillinger', coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'type', b.type, 'tittel', b.tittel, 'starter', b.starter, 'slutter', b.slutter,
             'belop_ore', b.belop_ore,
             'status', public.clubkey_booking_status(b),
             'betaling', coalesce(
               (select p.status from public.clubkey_betalinger p where p.bestilling_id = b.id and p.status <> 'avbrutt'
                 order by p.created_at desc limit 1),
               case when public.clubkey_fort_betalt(b) then 'betalt' end),
             'kan_betales', b.belop_ore > 0 and public.clubkey_stripe_konto(v_id) is not null
               and public.clubkey_booking_status(b) in ('bekreftet', 'venter') and not public.clubkey_fort_betalt(b)
               and not exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = b.id and p.status in ('betalt', 'refunderes', 'refundert')),
             'kode', case when b.type = 'baller' then (select k.kode from public.betalingsterminal_koder k where k.id::text = b.ref) end,
             'ordre', case when b.type = 'butikk' then public.golf_butikk_kvittering(b.ref::uuid) end)
             order by b.starter nulls last, b.created_at)
      from public.clubkey_bestillinger b
      join jsonb_array_elements(p_nokler) n on n ->> 'id' = b.id::text
       and b.nokkel_hash = encode(sha256(convert_to(coalesce(n ->> 'nokkel', ''), 'UTF8')), 'hex')
     where b.tenant_id = v_id and b.ref not like 'venter:%'
       -- Et kjøp som aldri ble betalt, er ikke en bestilling.
       and not (b.type = 'butikk' and public.clubkey_booking_status(b) = 'avbestilt'
                and exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = b.id)
                and not exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = b.id and p.betalt_tid is not null))), '[]'::jsonb));
end $$;

do $$
declare f text;
begin
  foreach f in array array['golf_vare_ledig(public.golf_varer)', 'golf_butikk_tilbake(uuid)', 'golf_butikk_rydd(uuid)', 'golf_butikk_kvittering(uuid)', 'golf_butikk_utlever(uuid)', 'golf_butikk_hentested(uuid)', 'golf_butikk_betaling()', 'golf_butikk_sett_status(uuid, uuid, text)', 'golf_butikk_skjerm(text)', 'golf_butikk_stasjon(text)',
    'golf_butikk_fra_tid()', 'golf_butikk_for_tidlig(timestamptz, integer)', 'golf_butikk_kan_endre(public.golf_butikk_ordre)', 'golf_butikk_kan_naa(public.golf_butikk_ordre)',
    'golf_butikk_bestill(text, text, jsonb, integer, text, timestamptz, text, text, text, boolean, text, text)', 'clubkey_betaling_min(text, uuid, text)',
    'clubkey_booking_status(public.clubkey_bestillinger)', 'clubkey_fort_betalt(public.clubkey_bestillinger)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  foreach f in array array['public_clubkey_butikk(text, text)', 'public_clubkey_butikk_bestill(text, jsonb, integer, text, timestamptz, text, text, text, text, text)', 'public_clubkey_mine(text, jsonb)', 'public_clubkey_butikk_hentetid(text, uuid, text, timestamptz)',
    'public_butikkskjerm_koble(text)', 'public_butikkskjerm(text)', 'public_butikkskjerm_gjor(text, uuid, text, uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    execute 'grant execute on function public.' || f || ' to anon, authenticated, service_role';
  end loop;
end $$;

commit;
