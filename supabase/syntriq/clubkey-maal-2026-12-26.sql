-- Mål og premier i Clubkey: startmål, månedsmål og sesongmål, med premier. Bygd i fire steg; dette er steg 1 (databasen).
--
-- Kjøres i portalen ETTER clubkey-konto, clubkey-medlem, clubkey-butikk, clubkey-gebyr, betalingsterminal og golf-biler.
--
-- BARE TILLEGG: nye tabeller, nye funksjoner og én indeks. Ingen eksisterende kolonne, funksjon, trigger eller rad endres. Bookinger og
-- kjøp LESES bare (golf_maal_kilde), så golfbilbookingen og resten av portalen er urørt. Alt er av til klubben har både
-- golf_clubkey og golf_maal i module_overrides, og hver funksjon sjekker det først (golf_maal_paa).
--
-- Slik henger det sammen: hver booking og hvert kjøp blir ÉN rad i golf_maal_hendelser, med en unik kilde. Framgangen
-- lagres aldri, den regnes ut fra loggen. Derfor kan ingenting telle to ganger, og en avbestilling eller refusjon trekker
-- framgangen tilbake av seg selv. Premier deles bare ut her, aldri av appen.
--
-- Medlemmene er ikke brukere i portalen, så ingen når tabellene direkte: RLS er på uten regler. Serverfunksjonen
-- clubkey-konto er eneste vei inn for medlemmene (clubkey_maal_*), og finner alltid personen fra økten.
-- Framgangen slettes når personen melder seg av, tar bort klubben eller sletter kontoen. Utdelte premier står (uten navn).
--
-- SafeGolf-posisjoner har INGENTING med denne filen å gjøre, og skal aldri få det. Kan kjøres flere ganger.

begin;

create or replace function public.golf_maal_paa(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.golf_modul_paa(p_tenant, 'clubkey') and public.golf_modul_paa(p_tenant, 'maal');
$$;
create or replace function public.golf_maal_dag(p_tid timestamptz)
returns date language sql stable set search_path = '' as $$ select (p_tid at time zone 'Europe/Oslo')::date $$;

/* ------------------------------------------------------------------ det klubben setter opp */

create table if not exists public.golf_maal_premier (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  navn text not null check (length(btrim(navn)) between 1 and 80),
  beskrivelse text not null default '' check (length(beskrivelse) <= 300),
  -- baller: `antall` bøtter, én kode til ballmaskinen for hver. simulator og protime: `antall` minutter. annet: én ting.
  type text not null check (type in ('baller', 'simulator', 'protime', 'annet')),
  antall integer not null default 1 check (antall between 1 and 600),
  produkt_id uuid references public.betalingsterminal_produkter(id),
  gyldig_dager integer not null default 60 check (gyldig_dager between 1 and 730),
  -- Når den kan brukes (dagtid, hverdager). 1 = mandag. Tomt = alltid.
  bruk_ukedager smallint[] check (bruk_ukedager is null or (cardinality(bruk_ukedager) > 0 and bruk_ukedager <@ '{1,2,3,4,5,6,7}'::smallint[])),
  bruk_fra time, bruk_til time,
  maks_antall integer check (maks_antall is null or maks_antall between 1 and 100000),
  -- Hva premien er verdt for klubben. Bare til statistikken, vises ikke i appen.
  verdi_ore integer check (verdi_ore between 0 and 10000000),
  opprettet timestamptz not null default now(),
  unique (id, tenant_id),
  check (type <> 'annet' or antall = 1),
  -- Ballmaskinen kjenner bare koden, så en begrensning på tid ville ikke virket.
  check ((type = 'baller') = (produkt_id is not null) and (type <> 'baller' or (antall <= 20 and bruk_ukedager is null and bruk_fra is null and bruk_til is null)))
);

create table if not exists public.golf_maal_quiz (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  navn text not null check (length(btrim(navn)) between 1 and 80),
  -- [{ tekst, svar: [..], riktig: 0, forklaring }]. `riktig` sendes aldri til appen.
  sporsmal jsonb not null check (jsonb_typeof(sporsmal) = 'array' and jsonb_array_length(sporsmal) between 1 and 30),
  krav integer not null check (krav >= 1),
  opprettet timestamptz not null default now(),
  unique (id, tenant_id),
  check (krav <= jsonb_array_length(sporsmal))
);

create table if not exists public.golf_maal_pakker (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  type text not null check (type in ('start', 'maaned', 'sesong')),
  navn text not null check (length(btrim(navn)) between 1 and 80),
  beskrivelse text not null default '' check (length(beskrivelse) <= 300),
  -- Merket man får når hele pakken er fullført, f.eks. «Januar 2027».
  merke text check (merke is null or length(btrim(merke)) between 1 and 40),
  -- Hele dager i norsk tid, begge med. Startmål har ingen frist.
  fra date, til date,
  status text not null default 'utkast' check (status in ('utkast', 'publisert', 'pause', 'avsluttet')),
  delkrav integer check (delkrav is null or delkrav between 1 and 20),
  delpremie_id uuid, hovedpremie_id uuid,
  opprettet timestamptz not null default now(),
  unique (id, tenant_id),
  foreign key (delpremie_id, tenant_id) references public.golf_maal_premier (id, tenant_id),
  foreign key (hovedpremie_id, tenant_id) references public.golf_maal_premier (id, tenant_id),
  check ((delkrav is null) = (delpremie_id is null)),
  check (case when type = 'start' then fra is null and til is null else fra is not null and til is not null and til >= fra end)
);
create index if not exists golf_maal_pakker_tenant_idx on public.golf_maal_pakker (tenant_id, status);

create table if not exists public.golf_maal (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  pakke_id uuid not null,
  sortering integer not null default 0,
  navn text not null check (length(btrim(navn)) between 1 and 80),
  beskrivelse text not null default '' check (length(beskrivelse) <= 300),
  ikon text not null default '' check (length(ikon) <= 30),
  -- runde (GolfBox) er klargjort, men kan ikke publiseres.
  type text not null check (type in ('baller', 'simulator', 'golfbil', 'protime', 'kurs', 'kurs_protime', 'butikk', 'innsjekk', 'quiz', 'pakker', 'runde')),
  antall integer not null default 1 check (antall between 1 and 366),
  telles text not null default 'ganger' check (telles in ('ganger', 'dager')),
  ukedager smallint[] check (ukedager is null or (cardinality(ukedager) > 0 and ukedager <@ '{1,2,3,4,5,6,7}'::smallint[])),
  -- «Før kl. 10» er til_kl = 10:00: fra og med, til (ikke med).
  fra_kl time, til_kl time,
  quiz_id uuid,
  -- Egen premie for akkurat dette målet (sesongmålene).
  premie_id uuid,
  foreign key (pakke_id, tenant_id) references public.golf_maal_pakker (id, tenant_id) on delete cascade,
  foreign key (quiz_id, tenant_id) references public.golf_maal_quiz (id, tenant_id),
  foreign key (premie_id, tenant_id) references public.golf_maal_premier (id, tenant_id),
  check ((type = 'quiz') = (quiz_id is not null) and (type <> 'quiz' or antall = 1)),
  check (fra_kl is null or til_kl is null or fra_kl < til_kl)
);
create index if not exists golf_maal_pakke_idx on public.golf_maal (pakke_id, sortering);

/* ------------------------------------------------------------------ medlemmene */

-- Den som selv har slått på «Bli med på mål». Tar personen bort klubben, eller slettes kontoen, forsvinner raden, og alt
-- i loggen med den. Bare dem klubben har bekreftet, teller (golf_maal_synk).
create table if not exists public.golf_maal_deltakere (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  konto_id uuid not null,
  -- Ingenting fra før dette teller.
  fra timestamptz not null default now(),
  unique (konto_id, tenant_id),
  foreign key (konto_id, tenant_id) references public.clubkey_medlemskap (konto_id, tenant_id) on delete cascade
);
create index if not exists golf_maal_deltakere_tenant_idx on public.golf_maal_deltakere (tenant_id);

-- Loggen. Én rad per booking, kjøp, innsjekk, quiz og fullført månedspakke. `kilde` er unik, så ingenting teller to ganger.
create table if not exists public.golf_maal_hendelser (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  deltaker_id uuid not null references public.golf_maal_deltakere(id) on delete cascade,
  kilde text not null,
  type text not null check (type in ('baller', 'simulator', 'golfbil', 'protime', 'kurs', 'butikk', 'innsjekk', 'quiz', 'pakker', 'runde')),
  quiz_id uuid,
  tid timestamptz not null,
  -- venter: booket, men ikke gjennomført (eller ikke betalt) ennå.
  status text not null check (status in ('venter', 'fullfort', 'annullert')),
  endret timestamptz not null default now(),
  unique (tenant_id, kilde)
);
create index if not exists golf_maal_hendelser_deltaker_idx on public.golf_maal_hendelser (deltaker_id, type, status);

-- Utdelte premier. `grunnlag` sier hva den er for, så den samme aldri deles ut to ganger, heller ikke om man melder seg av
-- og på igjen. Vilkårene er kopiert fra da den ble delt ut. Utløpt = utloper er passert.
create table if not exists public.golf_maal_tildelt (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  konto_id uuid references public.clubkey_kontoer(id) on delete set null,
  deltaker_id uuid references public.golf_maal_deltakere(id) on delete set null,
  grunnlag text not null,
  nr integer not null default 1,
  pakke_id uuid references public.golf_maal_pakker(id) on delete set null,
  premie_id uuid references public.golf_maal_premier(id) on delete set null,
  navn text not null, type text not null, antall integer not null,
  bruk_ukedager smallint[], bruk_fra time, bruk_til time,
  -- Minutter som er igjen (simulator, protime). 1 for det andre til den er brukt.
  rest integer not null check (rest >= 0),
  status text not null default 'tilgjengelig' check (status in ('tilgjengelig', 'brukt', 'sperret')),
  kode_id uuid references public.betalingsterminal_koder(id) on delete set null,
  qr text unique,
  tildelt timestamptz not null default now(),
  utloper timestamptz not null,
  brukt_tid timestamptz,
  brukt_av uuid,
  unique (konto_id, grunnlag, nr)
);
create index if not exists golf_maal_tildelt_tenant_idx on public.golf_maal_tildelt (tenant_id, status);
create index if not exists golf_maal_tildelt_kode_idx on public.golf_maal_tildelt (kode_id);
create index if not exists golf_maal_tildelt_premie_idx on public.golf_maal_tildelt (premie_id);

-- Bookinger som er betalt med en premie. De teller aldri mot nye mål. (Trekket fra booking bygges i steg 4.)
create table if not exists public.golf_maal_bruk (
  bestilling_id uuid not null references public.clubkey_bestillinger(id) on delete cascade,
  tildelt_id uuid not null references public.golf_maal_tildelt(id) on delete cascade,
  minutter integer not null check (minutter > 0),
  tid timestamptz not null default now(),
  primary key (bestilling_id, tildelt_id)
);
create index if not exists golf_maal_bruk_tildelt_idx on public.golf_maal_bruk (tildelt_id);

-- Skjermen i klubbhuset som viser innsjekk-koden. Kobles til med engangskode, som bestillingsskjermene.
create table if not exists public.golf_innsjekk_skjermer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  navn text not null check (length(btrim(navn)) between 1 and 60),
  kode text unique,
  kode_utloper timestamptz,
  nokkel_hash text unique,
  hemmelighet text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  sist_sett timestamptz,
  opprettet timestamptz not null default now()
);
create index if not exists golf_innsjekk_skjermer_tenant_idx on public.golf_innsjekk_skjermer (tenant_id);

-- Finner uttaket til en ballkode raskt, også når maskinen har solgt mye.
create index if not exists betalingsterminal_salg_kode_idx on public.betalingsterminal_salg (kode_id) where kode_id is not null;

do $$ declare t text; begin
  foreach t in array array['golf_maal_premier', 'golf_maal_quiz', 'golf_maal_pakker', 'golf_maal', 'golf_maal_deltakere', 'golf_maal_hendelser', 'golf_maal_tildelt', 'golf_maal_bruk', 'golf_innsjekk_skjermer'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

/* ------------------------------------------------------------------ en publisert pakke kan bare bli snillere */

create or replace function public.golf_maal_trangere(p_gammel smallint[], p_ny smallint[], g_fra time, n_fra time, g_til time, n_til time)
returns boolean language sql immutable set search_path = '' as $$
  select (p_ny is not null and not coalesce(p_gammel, '{1,2,3,4,5,6,7}'::smallint[]) <@ p_ny)
      or coalesce(n_fra, '00:00') > coalesce(g_fra, '00:00') or coalesce(n_til, '24:00') < coalesce(g_til, '24:00');
$$;

create or replace function public.golf_maal_vern_pakke()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_dag date := public.golf_maal_dag(now());
begin
  if tg_op = 'DELETE' then
    if old.status <> 'utkast' and exists (select 1 from public.tenants where id = old.tenant_id) then
      raise exception 'En pakke som er publisert, kan ikke slettes. Avslutt den i stedet.' using errcode = '22023'; end if;
    return old;
  end if;
  if new.tenant_id <> old.tenant_id then raise exception 'ugyldig' using errcode = '22023'; end if;
  if old.status = 'utkast' then return new; end if;
  if new.status = 'utkast' then
    if old.type = 'start' or old.fra <= v_dag then raise exception 'Pakken er startet og kan ikke tas tilbake til utkast.' using errcode = '22023'; end if;
  elsif old.status = 'avsluttet' and new.status <> 'avsluttet' then raise exception 'Pakken er avsluttet.' using errcode = '22023'; end if;
  if new.type <> old.type or new.fra > old.fra
     or (new.til < old.til and not (new.status = 'avsluttet' and new.til >= least(old.til, v_dag))) or (old.status = 'avsluttet' and new.til is distinct from old.til)
     or (old.delpremie_id is not null and (new.delpremie_id is distinct from old.delpremie_id or new.delkrav > old.delkrav))
     or (old.hovedpremie_id is not null and new.hovedpremie_id is distinct from old.hovedpremie_id) then
    raise exception 'Pakken er publisert. Kravene kan ikke bli vanskeligere, og premiene kan ikke bli dårligere.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists golf_maal_vern_pakke_trg on public.golf_maal_pakker;
create trigger golf_maal_vern_pakke_trg before update or delete on public.golf_maal_pakker for each row execute function public.golf_maal_vern_pakke();

create or replace function public.golf_maal_vern_maal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_status text; v_pakke uuid := case when tg_op = 'INSERT' then new.pakke_id else old.pakke_id end;
begin
  select status into v_status from public.golf_maal_pakker where id = v_pakke;
  if tg_op = 'UPDATE' and new.pakke_id <> old.pakke_id then raise exception 'Et mål kan ikke flyttes til en annen pakke.' using errcode = '22023'; end if;
  if coalesce(v_status, 'utkast') <> 'utkast' and (tg_op in ('INSERT', 'DELETE') or new.type <> old.type or new.antall > old.antall
     or (new.telles = 'dager' and old.telles = 'ganger') or new.quiz_id is distinct from old.quiz_id
     or (old.premie_id is not null and new.premie_id is distinct from old.premie_id)
     or public.golf_maal_trangere(old.ukedager, new.ukedager, old.fra_kl, new.fra_kl, old.til_kl, new.til_kl)) then
    raise exception 'Pakken er publisert. Kravene kan ikke bli vanskeligere, og premiene kan ikke bli dårligere.' using errcode = '22023';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists golf_maal_vern_maal_trg on public.golf_maal;
create trigger golf_maal_vern_maal_trg before insert or update or delete on public.golf_maal for each row execute function public.golf_maal_vern_maal();

create or replace function public.golf_maal_premie_i_bruk(p_premie uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.golf_maal_pakker p where p.status <> 'utkast' and (p.status <> 'avsluttet' or p.type <> 'start')
    -- En uke etter slutt, fordi de siste bookingene kan bli gjennomført og gi premie da.
    and (p.til is null or p.til >= public.golf_maal_dag(now()) - 7)
    and (p.delpremie_id = p_premie or p.hovedpremie_id = p_premie or exists (select 1 from public.golf_maal m where m.pakke_id = p.id and m.premie_id = p_premie)));
$$;
create or replace function public.golf_maal_vern_premie()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.golf_maal_premie_i_bruk(old.id) and (new.tenant_id <> old.tenant_id or new.type <> old.type or new.antall < old.antall
     or new.produkt_id is distinct from old.produkt_id or new.gyldig_dager < old.gyldig_dager
     or new.maks_antall < coalesce(old.maks_antall, 2147483647)
     or public.golf_maal_trangere(old.bruk_ukedager, new.bruk_ukedager, old.bruk_fra, new.bruk_fra, old.bruk_til, new.bruk_til)) then
    raise exception 'Premien er i bruk i en publisert pakke og kan ikke bli dårligere.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists golf_maal_vern_premie_trg on public.golf_maal_premier;
create trigger golf_maal_vern_premie_trg before update on public.golf_maal_premier for each row execute function public.golf_maal_vern_premie();

create or replace function public.golf_maal_vern_quiz()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.krav > old.krav or jsonb_array_length(new.sporsmal) <> jsonb_array_length(old.sporsmal)) and exists (
       select 1 from public.golf_maal m join public.golf_maal_pakker p on p.id = m.pakke_id where m.quiz_id = old.id and p.status in ('publisert', 'pause')) then
    raise exception 'Quizen er i bruk i en publisert pakke og kan ikke bli vanskeligere.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists golf_maal_vern_quiz_trg on public.golf_maal_quiz;
create trigger golf_maal_vern_quiz_trg before update on public.golf_maal_quiz for each row execute function public.golf_maal_vern_quiz();

-- Hvilke mål klubben kan bruke NÅ: bare det systemet faktisk kan bekrefte.
create or replace function public.golf_maal_tjenester(p_tenant uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with x as (select t.id, t.module_overrides o,
      public.golf_modul_paa(t.id, 'sim') and exists (select 1 from public.golf_modul_poster r where r.tenant_id = t.id and r.modul = 'sim' and r.type = 'ressurs' and r.status = 'aktiv' and r.data ->> 'slag' = 'simulator') sim,
      public.golf_modul_paa(t.id, 'sim') and exists (select 1 from public.golf_modul_poster r where r.tenant_id = t.id and r.modul = 'sim' and r.type = 'ressurs' and r.status = 'aktiv' and r.data ->> 'slag' = 'instruktor') pro
    from public.tenants t where t.id = p_tenant)
  select jsonb_build_object(
    -- Uten en terminal ved ballmaskinen får vi aldri vite at bøtta er løst ut.
    'baller', public.betalingsterminal_paa(id) and exists (select 1 from public.betalingsterminaler b where b.tenant_id = x.id),
    'simulator', sim, 'protime', pro, 'kurs', coalesce((o ->> 'golf_courses') = 'true', false),
    'kurs_protime', pro or coalesce((o ->> 'golf_courses') = 'true', false),
    'golfbil', coalesce((o ->> 'golf_buggies') = 'true', false),
    'butikk', exists (select 1 from public.golf_butikk b where b.tenant_id = x.id),
    'innsjekk', exists (select 1 from public.golf_innsjekk_skjermer s where s.tenant_id = x.id and s.nokkel_hash is not null),
    'quiz', true, 'pakker', true, 'runde', false) from x;
$$;

/* ------------------------------------------------------------------ fra booking til hendelse */

create or replace function public.golf_maal_tall(p text)
returns numeric language sql immutable set search_path = '' as $$ select case when p ~ '^\d{1,7}(\.\d{1,2})?$' then p::numeric end $$;

create or replace function public.golf_maal_biler(p_tenant uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(g ->> 'id', coalesce(g ->> 'status', '')), '{}'::jsonb) from public.tenants t,
    jsonb_array_elements(case when jsonb_typeof(t.booking_rules -> 'buggies' -> 'bookings') = 'array' then t.booking_rules -> 'buggies' -> 'bookings' else '[]'::jsonb end) g
   where t.id = p_tenant and g ->> 'id' is not null;
$$;

-- Hva én booking eller ett kjøp er verdt for målene akkurat nå. Leser bare. Ingen rad = teller ikke (f.eks. ikke betalt kjøp).
-- p_biler: klubbens golfbilbookinger, { id: status } (golf_maal_biler), lest én gang per gjennomgang fordi listen kan være lang.
-- status «borte»: klubben har slettet den. Er den alt gjennomført, står den.
create or replace function public.golf_maal_kilde(b public.clubkey_bestillinger, p_biler jsonb, p_naa timestamptz, out o_type text, out o_tid timestamptz, out o_status text)
returns setof record language plpgsql stable security definer set search_path = '' as $$
declare v_betalt boolean; v_refundert boolean; v_gratis boolean; v_slutt timestamptz; r record; k record; v_dag date;
  -- Som uuid, så oppslagene bruker indeksen.
  v_ref uuid := case when b.ref ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then b.ref::uuid end;
begin
  v_betalt := exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = b.id and p.status = 'betalt');
  v_refundert := not v_betalt and exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = b.id and p.status in ('refunderes', 'refundert'));

  if b.type = 'tid' then
    select s.status, s.betaling_status bs, coalesce(s.starter, b.starter) fra, coalesce(s.slutter, b.slutter) til, p.data ->> 'slag' slag,
           coalesce(s.belop_ore, b.belop_ore, public.golf_maal_tall(p.data ->> 'pris') * 100, 0) = 0 gratis into r
      from public.golf_modul_paameldinger s left join public.golf_modul_poster p on p.id = s.post_id where s.id = v_ref and s.tenant_id = b.tenant_id;
    if not found then o_status := 'borte'; return next; return; end if;
    o_type := case when r.slag = 'instruktor' then 'protime' else 'simulator' end;
    o_tid := r.fra; v_slutt := r.til; v_gratis := r.gratis;
    v_refundert := v_refundert or (r.bs = 'refundert' and not v_betalt) or r.status = 'avmeldt';
    v_betalt := v_betalt or r.bs = 'betalt';

  elsif b.type = 'golfbil' then
    if not coalesce(p_biler, '{}') ? b.ref then o_status := 'borte'; return next; return; end if;
    o_type := 'golfbil'; o_tid := b.starter; v_slutt := b.slutter; v_gratis := b.belop_ore = 0;
    v_refundert := v_refundert or p_biler ->> b.ref = 'cancelled';
    -- Betales den hos klubben, er utleveringen i portalen beviset.
    v_betalt := v_betalt or exists (select 1 from public.golf_bil_utlevering u where u.tenant_id = b.tenant_id and u.booking_id = b.ref);

  elsif b.type = 'kurs' then
    select s.betaling_status bs into r from public.course_signups s where s.id = public.clubkey_kurspaamelding(b);
    if not found then o_status := 'borte'; return next; return; end if;
    -- Kurset er gjennomført dagen etter siste kursdag.
    select greatest(case when c ->> 'date_start' ~ '^\d{4}-\d{2}-\d{2}$' then c ->> 'date_start' end, case when c ->> 'date_end' ~ '^\d{4}-\d{2}-\d{2}$' then c ->> 'date_end' end)::date dag into k
      from public.tenants t, jsonb_array_elements(case when jsonb_typeof(t.booking_rules -> 'courses') = 'array' then t.booking_rules -> 'courses' else '[]'::jsonb end) c
     where t.id = b.tenant_id and c ->> 'id' = b.ref limit 1;
    v_dag := coalesce(k.dag, public.golf_maal_dag(b.starter));
    o_type := 'kurs'; o_tid := coalesce(v_dag::timestamp at time zone 'Europe/Oslo', b.created_at);
    v_slutt := (v_dag + 1)::timestamp at time zone 'Europe/Oslo'; v_gratis := b.belop_ore = 0;
    v_refundert := v_refundert or (r.bs is not distinct from 'refundert' and not v_betalt);
    v_betalt := v_betalt or r.bs is not distinct from 'betalt';

  elsif b.type = 'baller' then
    if b.ref like 'venter:%' then return; end if; -- ikke betalt
    o_type := 'baller'; o_tid := b.created_at;
    if v_refundert then o_status := 'annullert'; return next; return; end if;
    -- Løst ut når maskinen har meldt at den leverte.
    select s.created_at tid into k from public.betalingsterminal_salg s where s.tenant_id = b.tenant_id and s.kode_id = v_ref and s.type = 'kode' and s.status = 'levert' order by s.created_at limit 1;
    if found then o_tid := k.tid; o_status := 'fullfort'; return next; return; end if;
    select c.brukt, c.utloper into r from public.betalingsterminal_koder c where c.id = v_ref and c.tenant_id = b.tenant_id;
    o_status := case when not found then 'borte' when r.brukt = 0 and r.utloper <= p_naa then 'annullert' else 'venter' end;
    return next; return;

  elsif b.type = 'butikk' then
    select o.status, o.betalt_hos_klubben, o.hentet_tid, o.hentes, o.belop_ore into r from public.golf_butikk_ordre o where o.id = v_ref and o.tenant_id = b.tenant_id;
    if not found then o_status := 'borte'; return next; return; end if;
    if r.status = 'venter' or r.belop_ore <= 0 then return; end if;
    o_type := 'butikk'; o_tid := coalesce(r.hentet_tid, r.hentes, b.created_at);
    if v_refundert or r.status = 'avbrutt' then o_status := 'annullert';
    elsif v_betalt then
      o_status := 'fullfort'; o_tid := coalesce((select p.betalt_tid from public.clubkey_betalinger p where p.bestilling_id = b.id and p.status = 'betalt' limit 1), o_tid);
    else o_status := case when r.betalt_hos_klubben then 'fullfort' else 'venter' end; end if;
    return next; return;
  else return; end if;

  -- Simulator, protime, golfbil og kurs: gjennomført = tiden er ute, den er betalt (eller gratis), og ikke avbestilt.
  if o_tid is null then return; end if;
  o_status := case when v_refundert then 'annullert' when v_slutt <= p_naa and (v_betalt or coalesce(v_gratis, false)) then 'fullfort' else 'venter' end;
  return next;
end $$;

/* ------------------------------------------------------------------ framgang og premier */

-- Det som teller mot ett mål, i rekkefølge. Med «dager» er det én rad per dag (den første den dagen).
create or replace function public.golf_maal_treff(p_maal uuid, p_deltaker uuid, p_med_ventende boolean default false)
returns setof timestamptz language sql stable security definer set search_path = '' as $$
  select min(h.tid) from public.golf_maal m join public.golf_maal_pakker p on p.id = m.pakke_id
    join public.golf_maal_hendelser h on h.deltaker_id = p_deltaker and h.tenant_id = m.tenant_id
     and (h.type = m.type or (m.type = 'kurs_protime' and h.type in ('kurs', 'protime')))
     and (h.status = 'fullfort' or (p_med_ventende and h.status = 'venter'))
    cross join lateral (select h.tid at time zone 'Europe/Oslo' t) l
   where m.id = p_maal and (m.quiz_id is null or h.quiz_id = m.quiz_id)
     and (p.fra is null or l.t::date >= p.fra) and (p.til is null or l.t::date <= p.til)
     and (m.ukedager is null or extract(isodow from l.t)::smallint = any (m.ukedager))
     and (m.fra_kl is null or l.t::time >= m.fra_kl) and (m.til_kl is null or l.t::time < m.til_kl)
   group by case when m.telles = 'dager' then l.t::date::text else h.id::text end
   order by 1;
$$;

-- Deler ut premien for et grunnlag. Trygg å kalle så mange ganger man vil. Kallet skjer alltid med klubbens lås (golf_maal_synk).
create or replace function public.golf_maal_gi(p_deltaker public.golf_maal_deltakere, p_pakke uuid, p_grunnlag text, p_premie uuid, p_naa timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.golf_maal_premier%rowtype; t public.golf_maal_tildelt%rowtype; v_nr integer; v_kode uuid; v_forsok integer; v_utloper timestamptz;
begin
  select * into v from public.golf_maal_premier where id = p_premie and tenant_id = p_deltaker.tenant_id;
  if not found then return; end if;
  -- Startpremien er én gang per person, også om klubben avslutter startmålene og lager nye.
  if p_grunnlag like 'pakke:%' and exists (select 1 from public.golf_maal_pakker n where n.id = p_pakke and n.type = 'start') and exists (
       select 1 from public.golf_maal_tildelt x join public.golf_maal_pakker g on g.id = x.pakke_id
        where x.konto_id = p_deltaker.konto_id and x.tenant_id = p_deltaker.tenant_id and g.type = 'start' and g.id <> p_pakke and x.status <> 'sperret'
          and split_part(x.grunnlag, ':', 3) = split_part(p_grunnlag, ':', 3)) then return; end if;
  -- Gyldig ut hele den siste dagen.
  v_utloper := (public.golf_maal_dag(p_naa) + v.gyldig_dager + 1)::timestamp at time zone 'Europe/Oslo';
  for v_nr in 1 .. case when v.type = 'baller' then v.antall else 1 end loop
    t := null;
    select * into t from public.golf_maal_tildelt where konto_id = p_deltaker.konto_id and grunnlag = p_grunnlag and nr = v_nr for update;
    -- Har alt fått den. En som ble sperret, gis tilbake når kravet er nådd igjen.
    if t.id is not null and (t.status <> 'sperret' or t.deltaker_id is distinct from p_deltaker.id) then continue; end if;
    if v_nr = 1 and v.maks_antall is not null and
       (select count(*) from public.golf_maal_tildelt x where x.premie_id = v.id and x.nr = 1 and x.status <> 'sperret') >= v.maks_antall then return; end if;
    v_kode := null;
    if v.type = 'baller' then
      v_forsok := 0;
      loop
        v_forsok := v_forsok + 1;
        begin
          insert into public.betalingsterminal_koder (tenant_id, kode, produkt_id, maks_bruk, utloper, notat)
          values (v.tenant_id, public.betalingsterminal_tilfeldig(6, true), v.produkt_id, 1, v_utloper, 'Clubkey (premie)') returning id into v_kode;
          exit;
        exception when unique_violation then if v_forsok >= 20 then raise; end if;
        end;
      end loop;
    end if;
    if t.id is not null then
      update public.golf_maal_tildelt set status = 'tilgjengelig', kode_id = v_kode, utloper = v_utloper where id = t.id;
    else
      insert into public.golf_maal_tildelt (tenant_id, konto_id, deltaker_id, grunnlag, nr, pakke_id, premie_id, navn, type, antall, bruk_ukedager, bruk_fra, bruk_til, rest, kode_id, qr, tildelt, utloper)
      values (v.tenant_id, p_deltaker.konto_id, p_deltaker.id, p_grunnlag, v_nr, p_pakke, v.id, v.navn, v.type, case when v.type = 'baller' then 1 else v.antall end,
        v.bruk_ukedager, v.bruk_fra, v.bruk_til, case when v.type = 'baller' then 1 else v.antall end, v_kode,
        case when v.type in ('protime', 'annet') then replace(gen_random_uuid()::text, '-', '') end, p_naa, v_utloper);
    end if;
  end loop;
end $$;

-- Kravet er ikke lenger nådd (avbestilt eller refundert). Bare ubrukte premier sperres.
create or replace function public.golf_maal_ta(p_deltaker uuid, p_grunnlag text, p_naa timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare t record;
begin
  for t in select id, kode_id from public.golf_maal_tildelt where deltaker_id = p_deltaker and grunnlag = p_grunnlag and status = 'tilgjengelig' for update loop
    if t.kode_id is not null then
      -- Er koden brukt på maskinen i mellomtiden, er premien brukt.
      update public.betalingsterminal_koder set utloper = least(utloper, p_naa) where id = t.kode_id and brukt = 0;
      if not found then continue; end if;
    end if;
    update public.golf_maal_tildelt set status = 'sperret' where id = t.id;
  end loop;
end $$;

-- Regner ut alle pakkene for én deltaker og gir eller sperrer premier. Månedspakkene først: de teller i sesongmålene.
create or replace function public.golf_maal_regn(p_deltaker public.golf_maal_deltakere, p_naa timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.golf_maal_pakker%rowtype; m public.golf_maal%rowtype; v_ferdig integer; v_alle integer; v_sist timestamptz; v_tid timestamptz; v_gir boolean;
begin
  for p in select * from public.golf_maal_pakker where tenant_id = p_deltaker.tenant_id and status <> 'utkast'
             and (til is null or til >= public.golf_maal_dag(p_naa) - 400) order by type = 'sesong', id loop
    v_ferdig := 0; v_alle := 0; v_sist := null;
    -- Ved pause deles ingenting ut. En avsluttet måned eller sesong har en sluttdato, og gir det man rakk. Startmål har ingen, så de stopper helt.
    v_gir := p.status = 'publisert' or (p.status = 'avsluttet' and p.type <> 'start');
    for m in select * from public.golf_maal where pakke_id = p.id order by id loop
      v_alle := v_alle + 1;
      v_tid := (select t from public.golf_maal_treff(m.id, p_deltaker.id) t order by 1 offset m.antall - 1 limit 1);
      if v_tid is not null then
        v_ferdig := v_ferdig + 1; v_sist := greatest(v_sist, v_tid);
        if m.premie_id is not null and v_gir then perform public.golf_maal_gi(p_deltaker, p.id, 'maal:' || m.id, m.premie_id, p_naa); end if;
      elsif m.premie_id is not null then perform public.golf_maal_ta(p_deltaker.id, 'maal:' || m.id, p_naa); end if;
    end loop;
    if v_alle = 0 then continue; end if;

    if v_ferdig < p.delkrav then perform public.golf_maal_ta(p_deltaker.id, 'pakke:' || p.id || ':del', p_naa);
    elsif p.delkrav is not null and v_gir then perform public.golf_maal_gi(p_deltaker, p.id, 'pakke:' || p.id || ':del', p.delpremie_id, p_naa); end if;

    if v_ferdig < v_alle then
      perform public.golf_maal_ta(p_deltaker.id, 'pakke:' || p.id || ':hoved', p_naa);
      update public.golf_maal_hendelser set status = 'annullert', endret = p_naa where tenant_id = p.tenant_id and kilde = 'pakke:' || p.id || ':' || p_deltaker.id and status <> 'annullert';
    elsif v_gir then
      if p.hovedpremie_id is not null then perform public.golf_maal_gi(p_deltaker, p.id, 'pakke:' || p.id || ':hoved', p.hovedpremie_id, p_naa); end if;
      if p.type = 'maaned' then
        insert into public.golf_maal_hendelser as h (tenant_id, deltaker_id, kilde, type, tid, status, endret)
        values (p.tenant_id, p_deltaker.id, 'pakke:' || p.id || ':' || p_deltaker.id, 'pakker', v_sist, 'fullfort', p_naa)
        on conflict (tenant_id, kilde) do update set tid = excluded.tid, status = 'fullfort', endret = excluded.endret where h.status <> 'fullfort' or h.tid <> excluded.tid;
      end if;
    end if;
  end loop;
end $$;

-- Henter bookinger og kjøp inn i loggen, og regner på nytt for dem der noe er endret. p_konto tom = alle i klubben.
create or replace function public.golf_maal_synk(p_tenant uuid, p_konto uuid default null, p_naa timestamptz default now(), p_alle boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.golf_maal_deltakere%rowtype; b public.clubkey_bestillinger%rowtype; r record; v_kilde text; v_endret boolean; v_biler jsonb;
begin
  if not public.golf_maal_paa(p_tenant) then return; end if;
  -- Én om gangen per klubb: to samtidige kall kan verken dele ut dobbelt eller gi ut flere enn maks_antall.
  perform pg_advisory_xact_lock(hashtextextended('golf_maal:' || p_tenant, 0));
  update public.golf_maal_tildelt t set status = 'brukt', rest = 0,
         brukt_tid = coalesce((select max(s.created_at) from public.betalingsterminal_salg s where s.kode_id = k.id), p_naa)
    from public.betalingsterminal_koder k where t.tenant_id = p_tenant and t.status = 'tilgjengelig' and k.id = t.kode_id and k.brukt >= k.maks_bruk;

  v_biler := public.golf_maal_biler(p_tenant);
  for d in select x.* from public.golf_maal_deltakere x join public.clubkey_medlemskap m on m.konto_id = x.konto_id and m.tenant_id = x.tenant_id and m.status = 'bekreftet'
            where x.tenant_id = p_tenant and (p_konto is null or x.konto_id = p_konto) order by x.id loop
    v_endret := p_alle or p_konto is not null;
    for b in select b1.* from public.clubkey_konto_bestillinger k join public.clubkey_bestillinger b1 on b1.id = k.bestilling_id
              where k.konto_id = d.konto_id and b1.tenant_id = p_tenant and b1.type in ('tid', 'golfbil', 'kurs', 'baller', 'butikk') and b1.created_at > p_naa - interval '400 days'
                -- Det som er betalt med en premie, teller aldri.
                and not exists (select 1 from public.golf_maal_bruk g where g.bestilling_id = b1.id)
                -- Det som ble gjennomført for lenge siden, ses bare over om natten og når personen selv åpner appen.
                and (p_alle or p_konto is not null or not exists (select 1 from public.golf_maal_hendelser h
                  where h.tenant_id = p_tenant and h.kilde = 'bestilling:' || b1.id and h.status = 'fullfort' and h.tid < p_naa - interval '30 days')) loop
      v_kilde := 'bestilling:' || b.id;
      select * into r from public.golf_maal_kilde(b, v_biler, p_naa);
      if r.o_status is null then continue; end if;
      if r.o_status in ('annullert', 'borte') then
        update public.golf_maal_hendelser set status = 'annullert', endret = p_naa
         where tenant_id = p_tenant and kilde = v_kilde and (status = 'venter' or (status = 'fullfort' and r.o_status = 'annullert'));
      -- Det som skjedde før personen ble med, teller ikke og lagres ikke. Ballene teller fra de er løst ut.
      elsif r.o_tid < d.fra and not (b.type = 'baller' and r.o_status = 'venter') then
        delete from public.golf_maal_hendelser where tenant_id = p_tenant and kilde = v_kilde;
      else
        insert into public.golf_maal_hendelser as h (tenant_id, deltaker_id, kilde, type, tid, status, endret)
        values (p_tenant, d.id, v_kilde, r.o_type, r.o_tid, r.o_status, p_naa)
        on conflict (tenant_id, kilde) do update set type = excluded.type, tid = excluded.tid, status = excluded.status, endret = excluded.endret
         where h.deltaker_id = excluded.deltaker_id and (h.type, h.tid, h.status) is distinct from (excluded.type, excluded.tid, excluded.status);
      end if;
      v_endret := v_endret or found;
    end loop;
    if v_endret then perform public.golf_maal_regn(d, p_naa); end if;
  end loop;
end $$;

-- Hver femte minutt: alle klubber som har mål. En feil hos én klubb stopper ikke de andre.
create or replace function public.golf_maal_jobb()
returns void language plpgsql security definer set search_path = '' as $$
declare v_t uuid; v_natt boolean := (now() at time zone 'Europe/Oslo')::time between '04:00' and '04:05';
begin
  for v_t in select distinct tenant_id from public.golf_maal_deltakere order by 1 loop
    begin perform public.golf_maal_synk(v_t, null, now(), v_natt); exception when others then raise warning 'golf_maal_synk %: %', v_t, sqlerrm; end;
  end loop;
  -- Gamle premiekoder ryddes, så klubbens egne koder ikke møter grensen på 500. Premien står i loggen.
  delete from public.betalingsterminal_koder k using public.golf_maal_tildelt t
   where t.kode_id = k.id and (t.status <> 'tilgjengelig' or t.utloper < now()) and greatest(t.brukt_tid, k.utloper) < now() - interval '30 days';
end $$;

/* ------------------------------------------------------------------ status på en pakke (portalen kaller den i steg 2) */

create or replace function public.golf_maal_sett_status(p_tenant uuid, p_pakke uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.golf_maal_pakker%rowtype; v_dag date := public.golf_maal_dag(now()); v_tj jsonb; v_feil text; v_antall integer;
begin
  if not public.golf_maal_paa(p_tenant) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('golf_maal:' || p_tenant, 0));
  select * into p from public.golf_maal_pakker where id = p_pakke and tenant_id = p_tenant for update;
  if not found then raise exception 'Fant ikke pakken.' using errcode = '22023'; end if;
  if p.status = p_status then return; end if;
  if p_status = 'publisert' and p.status = 'utkast' then
    select count(*) into v_antall from public.golf_maal where pakke_id = p.id;
    if v_antall = 0 then raise exception 'Legg til minst ett mål.' using errcode = '22023'; end if;
    if p.til < v_dag then raise exception 'Sluttdatoen er passert.' using errcode = '22023'; end if;
    if p.delkrav >= v_antall then raise exception 'Delpremien må kreve færre mål enn hele pakken.' using errcode = '22023'; end if;
    if p.type = 'start' and exists (select 1 from public.golf_maal_pakker x where x.tenant_id = p_tenant and x.type = 'start' and x.status in ('publisert', 'pause')) then
      raise exception 'Klubben har allerede en pakke med startmål.' using errcode = '22023'; end if;
    v_tj := public.golf_maal_tjenester(p_tenant);
    select string_agg(m.navn, ', ' order by m.sortering) into v_feil from public.golf_maal m
     where m.pakke_id = p.id and ((v_tj ->> m.type) is distinct from 'true' or (m.type = 'pakker' and p.type <> 'sesong'));
    if v_feil is not null then raise exception 'Klubben kan ikke bekrefte dette ennå: %', v_feil using errcode = '22023'; end if;
  elsif not (p_status = 'pause' and p.status = 'publisert') and not (p_status = 'publisert' and p.status = 'pause')
    and not (p_status = 'avsluttet' and p.status in ('publisert', 'pause')) and not (p_status = 'utkast' and p.status = 'publisert') then
    raise exception 'Ugyldig status.' using errcode = '22023';
  end if;
  -- Avslutter man før tiden, teller det som er gjort til og med i dag.
  update public.golf_maal_pakker set status = p_status, til = case when p_status = 'avsluttet' and type <> 'start' then greatest(least(til, v_dag), fra) else til end where id = p.id;
  perform public.golf_maal_synk(p_tenant, null, now(), true);
end $$;

/* ------------------------------------------------------------------ innsjekk i klubbhuset */

-- Koden i QR-en: ny hvert 30. sekund, og godtas i høyst halvannet minutt.
create or replace function public.golf_innsjekk_kode(p_hemmelighet text, p_naa timestamptz, p_tilbake integer default 0)
returns text language sql immutable set search_path = '' as $$
  select left(encode(sha256(convert_to(p_hemmelighet || ':' || (floor(extract(epoch from p_naa) / 30)::bigint - p_tilbake), 'UTF8')), 'hex'), 20);
$$;

create or replace function public.public_innsjekk_koble(p_kode text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_nokkel text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'); v_id uuid;
begin
  if public.flomgrense_treff('clubkey-innsjekk:' || public.klient_ip(), 10, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Vent ti minutter.');
  end if;
  update public.golf_innsjekk_skjermer set nokkel_hash = encode(sha256(convert_to(v_nokkel, 'UTF8')), 'hex'), kode = null, kode_utloper = null, sist_sett = now()
   where kode = upper(regexp_replace(coalesce(p_kode, ''), '[^A-Za-z0-9]', '', 'g')) and kode_utloper > now() and public.golf_maal_paa(tenant_id) returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Koden er feil eller utløpt. Lag en ny i kundeportalen.'); end if;
  return jsonb_build_object('ok', true, 'nokkel', v_nokkel);
end $$;

create or replace function public.public_innsjekk_skjerm(p_nokkel text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.golf_innsjekk_skjermer%rowtype; v_t record;
begin
  update public.golf_innsjekk_skjermer set sist_sett = now()
   where nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex') and public.golf_maal_paa(tenant_id) returning * into s;
  if s.id is null then return jsonb_build_object('ok', false, 'ukjent', true); end if;
  select slug, name into v_t from public.tenants where id = s.tenant_id;
  return jsonb_build_object('ok', true, 'klubb', v_t.name, 'slug', v_t.slug, 'kode', public.golf_innsjekk_kode(s.hemmelighet, now()),
    'sekunder', 30 - floor(extract(epoch from now()))::bigint % 30);
end $$;

/* ------------------------------------------------------------------ innløsing av premier med QR (betjeningen, portalen kaller den i steg 4) */

create or replace function public.golf_maal_kan_brukes(t public.golf_maal_tildelt, p_naa timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select t.status = 'tilgjengelig' and t.utloper > p_naa
     and (t.bruk_ukedager is null or extract(isodow from p_naa at time zone 'Europe/Oslo')::smallint = any (t.bruk_ukedager))
     and (t.bruk_fra is null or (p_naa at time zone 'Europe/Oslo')::time >= t.bruk_fra) and (t.bruk_til is null or (p_naa at time zone 'Europe/Oslo')::time < t.bruk_til);
$$;
create or replace function public.golf_maal_innlos(p_tenant uuid, p_qr text, p_av uuid, p_naa timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.golf_maal_tildelt%rowtype;
begin
  select * into t from public.golf_maal_tildelt where tenant_id = p_tenant and qr = p_qr for update;
  if not found then return jsonb_build_object('ok', false, 'feil', 'ukjent'); end if;
  if t.status <> 'tilgjengelig' then return jsonb_build_object('ok', false, 'feil', t.status, 'navn', t.navn, 'brukt', t.brukt_tid); end if;
  if t.utloper <= p_naa then return jsonb_build_object('ok', false, 'feil', 'utlopt', 'navn', t.navn); end if;
  if not public.golf_maal_kan_brukes(t, p_naa) then return jsonb_build_object('ok', false, 'feil', 'ikke_naa', 'navn', t.navn); end if;
  update public.golf_maal_tildelt set status = 'brukt', rest = 0, brukt_tid = p_naa, brukt_av = p_av where id = t.id;
  return jsonb_build_object('ok', true, 'navn', t.navn, 'type', t.type, 'antall', t.rest);
end $$;

/* ------------------------------------------------------------------ medlemmet (gjennom clubkey-konto, som kjenner økten) */

-- Alt appen viser: pakkene som er i gang, med framgang, og personens egne premier.
create or replace function public.golf_maal_min(p_konto uuid, p_tenant uuid, p_naa timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.golf_maal_deltakere%rowtype; v_dag date := public.golf_maal_dag(p_naa); v_medlem boolean;
begin
  v_medlem := exists (select 1 from public.clubkey_medlemskap where konto_id = p_konto and tenant_id = p_tenant and status = 'bekreftet');
  if v_medlem then
    select * into d from public.golf_maal_deltakere where konto_id = p_konto and tenant_id = p_tenant;
    if d.id is not null then perform public.golf_maal_synk(p_tenant, p_konto, p_naa); end if;
  end if;
  return jsonb_build_object('ok', true, 'medlem', v_medlem, 'med', d.id is not null,
    'pakker', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'type', p.type, 'navn', p.navn, 'beskrivelse', p.beskrivelse, 'merke', p.merke, 'fra', p.fra, 'til', p.til,
        'delkrav', p.delkrav, 'delpremie', (select x.navn from public.golf_maal_premier x where x.id = p.delpremie_id), 'hovedpremie', (select x.navn from public.golf_maal_premier x where x.id = p.hovedpremie_id),
        'maal', (select jsonb_agg(jsonb_build_object('id', m.id, 'navn', m.navn, 'beskrivelse', m.beskrivelse, 'ikon', m.ikon, 'type', m.type, 'antall', m.antall, 'telles', m.telles, 'quiz', m.quiz_id,
              'premie', (select x.navn from public.golf_maal_premier x where x.id = m.premie_id), 'gjort', least(n.ferdig, m.antall),
              'status', case when n.ferdig >= m.antall then 'fullfort' when n.alle > n.ferdig then 'venter' when n.ferdig > 0 then 'i_gang' else 'ikke_startet' end) order by m.sortering, m.id)
            from public.golf_maal m cross join lateral (select (select count(*) from public.golf_maal_treff(m.id, d.id)) ferdig, (select count(*) from public.golf_maal_treff(m.id, d.id, true)) alle) n where m.pakke_id = p.id))
        order by p.type = 'sesong', p.type, p.til, p.id)
      from public.golf_maal_pakker p where p.tenant_id = p_tenant and p.status = 'publisert' and (p.fra is null or p.fra <= v_dag) and (p.til is null or p.til >= v_dag)), '[]'::jsonb),
    'merker', coalesce((select jsonb_agg(p.merke order by h.tid) from public.golf_maal_pakker p join public.golf_maal_hendelser h on h.deltaker_id = d.id and h.kilde = 'pakke:' || p.id || ':' || d.id and h.status = 'fullfort' where p.merke is not null), '[]'::jsonb),
    'premier', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'navn', t.navn, 'type', t.type, 'antall', t.antall, 'rest', t.rest, 'tildelt', t.tildelt, 'utloper', t.utloper, 'brukt', t.brukt_tid,
        'ukedager', t.bruk_ukedager, 'fra_kl', t.bruk_fra, 'til_kl', t.bruk_til,
        'status', case when t.status = 'tilgjengelig' and t.utloper <= p_naa then 'utlopt' else t.status end,
        -- Bare det som faktisk kan brukes, får en kode.
        'kode', case when t.status = 'tilgjengelig' and t.utloper > p_naa then coalesce((select k.kode from public.betalingsterminal_koder k where k.id = t.kode_id), t.qr) end) order by t.utloper, t.id)
      from public.golf_maal_tildelt t where t.konto_id = p_konto and t.tenant_id = p_tenant and (t.status = 'tilgjengelig' or t.tildelt > p_naa - interval '400 days')), '[]'::jsonb));
end $$;

create or replace function public.golf_maal_innsjekk(p_konto uuid, p_tenant uuid, p_kode text, p_naa timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.golf_maal_deltakere%rowtype; v_ny boolean;
begin
  if public.flomgrense_treff('golf-innsjekk:' || p_konto, 20, interval '10 minutes') then return jsonb_build_object('ok', false, 'feil', 'vent'); end if;
  select x.* into d from public.golf_maal_deltakere x join public.clubkey_medlemskap m on m.konto_id = x.konto_id and m.tenant_id = x.tenant_id and m.status = 'bekreftet' where x.konto_id = p_konto and x.tenant_id = p_tenant;
  if d.id is null then return jsonb_build_object('ok', false, 'feil', 'ikke_med'); end if;
  if not exists (select 1 from public.golf_innsjekk_skjermer s, generate_series(0, 2) n where s.tenant_id = p_tenant and s.nokkel_hash is not null and public.golf_innsjekk_kode(s.hemmelighet, p_naa, n) = p_kode) then
    return jsonb_build_object('ok', false, 'feil', 'gammel'); end if;
  insert into public.golf_maal_hendelser (tenant_id, deltaker_id, kilde, type, tid, status, endret)
  values (p_tenant, d.id, 'innsjekk:' || d.id || ':' || public.golf_maal_dag(p_naa), 'innsjekk', p_naa, 'fullfort', p_naa) on conflict (tenant_id, kilde) do nothing;
  v_ny := found;
  if v_ny then perform public.golf_maal_synk(p_tenant, p_konto, p_naa); end if;
  return jsonb_build_object('ok', true, 'ny', v_ny);
end $$;

-- Den samme quizen kan brukes i flere pakker, så den kan tas igjen en annen dag. Målet krever uansett bare én.
-- Serveren retter. Ved for få riktige får man bare vite hvor mange, og kan prøve igjen.
create or replace function public.golf_maal_quiz_svar(p_konto uuid, p_tenant uuid, p_quiz uuid, p_svar jsonb, p_naa timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.golf_maal_deltakere%rowtype; q public.golf_maal_quiz%rowtype; v_riktige integer;
begin
  if public.flomgrense_treff('golf-quiz:' || p_konto, 10, interval '1 hour') then return jsonb_build_object('ok', false, 'feil', 'vent'); end if;
  select x.* into d from public.golf_maal_deltakere x join public.clubkey_medlemskap m on m.konto_id = x.konto_id and m.tenant_id = x.tenant_id and m.status = 'bekreftet' where x.konto_id = p_konto and x.tenant_id = p_tenant;
  if d.id is null then return jsonb_build_object('ok', false, 'feil', 'ikke_med'); end if;
  select z.* into q from public.golf_maal_quiz z where z.id = p_quiz and z.tenant_id = p_tenant and exists (select 1 from public.golf_maal m join public.golf_maal_pakker p on p.id = m.pakke_id
    where m.quiz_id = z.id and p.status = 'publisert' and (p.fra is null or p.fra <= public.golf_maal_dag(p_naa)) and (p.til is null or p.til >= public.golf_maal_dag(p_naa)));
  if q.id is null or jsonb_typeof(p_svar) is distinct from 'array' or jsonb_array_length(p_svar) <> jsonb_array_length(q.sporsmal) then return jsonb_build_object('ok', false, 'feil', 'ugyldig'); end if;
  select count(*) into v_riktige from jsonb_array_elements(q.sporsmal) with ordinality s(x, i) where s.x -> 'riktig' = p_svar -> (i::integer - 1);
  if v_riktige >= q.krav then
    insert into public.golf_maal_hendelser (tenant_id, deltaker_id, kilde, type, quiz_id, tid, status, endret)
    values (p_tenant, d.id, 'quiz:' || q.id || ':' || d.id || ':' || public.golf_maal_dag(p_naa), 'quiz', q.id, p_naa, 'fullfort', p_naa) on conflict (tenant_id, kilde) do nothing;
    perform public.golf_maal_synk(p_tenant, p_konto, p_naa);
  end if;
  return jsonb_build_object('ok', true, 'riktige', v_riktige, 'krav', q.krav, 'bestatt', v_riktige >= q.krav,
    'fasit', case when v_riktige >= q.krav then (select jsonb_agg(jsonb_build_object('riktig', s.x -> 'riktig', 'forklaring', s.x -> 'forklaring') order by s.i) from jsonb_array_elements(q.sporsmal) with ordinality s(x, i)) end);
end $$;

-- Ett kall fra serverfunksjonen. Personen finnes alltid fra økten, aldri fra det appen sier. Null = ugyldig økt.
create or replace function public.clubkey_maal(p_token_hash text, p_slug text, p_handling text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash); v_t uuid := public.clubkey_klubb_id(p_slug);
begin
  if v_konto is null then return null; end if;
  if v_t is null or not public.golf_maal_paa(v_t) then return jsonb_build_object('ok', true, 'aktiv', false); end if;
  if p_handling = 'innsjekk' then return public.golf_maal_innsjekk(v_konto, v_t, p ->> 'kode');
  elsif p_handling = 'svar' then return public.golf_maal_quiz_svar(v_konto, v_t, case when p ->> 'quiz' ~ '^[0-9a-f-]{36}$' then (p ->> 'quiz')::uuid end, p -> 'svar');
  elsif p_handling = 'quiz' then
    return coalesce((select jsonb_build_object('ok', true, 'navn', q.navn, 'krav', q.krav, 'sporsmal', (select jsonb_agg(jsonb_build_object('tekst', s.x -> 'tekst', 'svar', s.x -> 'svar') order by s.i) from jsonb_array_elements(q.sporsmal) with ordinality s(x, i)))
      from public.golf_maal_quiz q where q.id::text = p ->> 'quiz' and q.tenant_id = v_t and exists (select 1 from public.golf_maal m join public.golf_maal_pakker k on k.id = m.pakke_id where m.quiz_id = q.id and k.status = 'publisert')), jsonb_build_object('ok', false, 'feil', 'ugyldig'));
  elsif p_handling = 'bli_med' then
    insert into public.golf_maal_deltakere (tenant_id, konto_id) select m.tenant_id, m.konto_id from public.clubkey_medlemskap m where m.konto_id = v_konto and m.tenant_id = v_t and m.status = 'bekreftet' on conflict (konto_id, tenant_id) do nothing;
  -- Framgangen slettes med deltakeren. Premier man alt har fått, beholdes til de går ut.
  elsif p_handling = 'meld_av' then
    perform pg_advisory_xact_lock(hashtextextended('golf_maal:' || v_t, 0));
    delete from public.golf_maal_deltakere where konto_id = v_konto and tenant_id = v_t;
  elsif p_handling is distinct from 'hent' then return jsonb_build_object('ok', false, 'feil', 'ugyldig'); end if;
  return public.golf_maal_min(v_konto, v_t) || jsonb_build_object('aktiv', true);
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'golf\_maal\_%' or p.proname like 'golf\_innsjekk\_%' or p.proname in ('clubkey_maal', 'public_innsjekk_koble', 'public_innsjekk_skjerm')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.clubkey_maal(text, text, text, jsonb) to service_role;
grant execute on function public.public_innsjekk_koble(text), public.public_innsjekk_skjerm(text) to anon, authenticated;

commit;

do $do$ begin
  if to_regclass('cron.job') is null then return; end if;
  perform cron.schedule('golf-maal', '2-59/5 * * * *', 'select public.golf_maal_jobb()');
end $do$;
