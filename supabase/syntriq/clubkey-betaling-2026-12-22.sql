-- Betaling i Clubkey med Stripe Connect. Bygger på clubkey-2026-12-21.sql.
--
-- Klubben har sin EGEN Stripe-konto. Betalingen skjer rett på klubbens konto (direct charge), så pengene er aldri
-- innom Syntriq. Serverfunksjonen supabase/functions/clubkey-betaling snakker med Stripe; reglene står her.
--
-- BARE TILLEGG for portalen: to nye tabeller, og nye versjoner av tre clubkey-funksjoner. Ingen av portalens egne
-- tabeller eller funksjoner endres. Alt er av til klubben har golf_clubkey OG en klar rad i stripe_tilkoblinger.
--
-- Sikringer: testpenger gjelder bare demokunder og ekte penger bare ekte klubber (clubkey_stripe_live). Beløpet
-- hentes alltid herfra, aldri fra telefonen. En booking kan ha bare én levende betaling (unik indeks).

-- Klubbens Stripe-konto. Ikke noe Clubkey-spesifikt: nettsiden kan bruke den samme koblingen.
create table if not exists public.stripe_tilkoblinger (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  live boolean not null,
  konto text not null check (konto ~ '^acct_[A-Za-z0-9]+$'),
  -- Stripe har godkjent kontoen for betaling.
  klar boolean not null default false,
  -- Klubbens egen bryter (Innstillinger → Betaling i kundeportalen).
  paa boolean not null default true,
  endret_av uuid,
  endret_tid timestamptz,
  created_at timestamptz not null default now(),
  primary key (tenant_id, live)
);
alter table public.stripe_tilkoblinger enable row level security;
revoke all on public.stripe_tilkoblinger from public, anon, authenticated;

create table if not exists public.clubkey_betalinger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  bestilling_id uuid not null references public.clubkey_bestillinger(id) on delete cascade,
  konto text not null,
  live boolean not null,
  belop_ore integer not null check (belop_ore > 0),
  status text not null default 'venter' check (status in ('venter', 'betalt', 'avbrutt', 'refunderes', 'refundert')),
  okt text unique,
  betalingsref text,
  created_at timestamptz not null default now(),
  betalt_tid timestamptz,
  refundert_tid timestamptz
);
create unique index if not exists clubkey_betalinger_en_levende on public.clubkey_betalinger (bestilling_id)
  where status in ('venter', 'betalt', 'refunderes');
create index if not exists clubkey_betalinger_tenant_idx on public.clubkey_betalinger (tenant_id, created_at desc);
create index if not exists clubkey_betalinger_ref_idx on public.clubkey_betalinger (betalingsref);
alter table public.clubkey_betalinger enable row level security;
revoke all on public.clubkey_betalinger from public, anon, authenticated;

-- Demokunder bruker Stripe i testmodus, alle andre ekte penger. Aldri omvendt.
create or replace function public.clubkey_stripe_live(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select t.stage is distinct from 'demo' from public.tenants t where t.id = p_tenant;
$$;

create or replace function public.clubkey_stripe_konto(p_tenant uuid)
returns text language sql stable security definer set search_path = '' as $$
  select s.konto from public.stripe_tilkoblinger s
   where s.tenant_id = p_tenant and s.klar and s.paa and s.live = public.clubkey_stripe_live(p_tenant);
$$;

-- Webhooken melder fra når Stripe godkjenner eller sperrer en konto, eller klubben kobler oss fra i Stripe.
create or replace function public.clubkey_stripe_klar(p_konto text, p_klar boolean)
returns void language sql security definer set search_path = '' as $$
  update public.stripe_tilkoblinger set klar = p_klar where konto = p_konto and klar is distinct from p_klar;
$$;

-- bekreftet | avbestilt | brukt | venter (baller som ikke er betalt).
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
    else 'bekreftet' end;
$$;

-- Kurspåmeldingen til en bestilling. Begge radene er skrevet i samme transaksjon, så tidspunktet er helt likt.
create or replace function public.clubkey_kurspaamelding(b public.clubkey_bestillinger)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.id from public.course_signups s
   where b.type = 'kurs' and s.tenant_id = b.tenant_id and s.course_id = b.ref and s.created_at = b.created_at limit 1;
$$;

-- Har klubben (eller betalingen) ført den som betalt i portalen?
create or replace function public.clubkey_fort_betalt(b public.clubkey_bestillinger)
returns boolean language sql stable security definer set search_path = '' as $$
  select case b.type
    when 'tid' then exists (select 1 from public.golf_modul_paameldinger s where s.id::text = b.ref and s.betaling_status in ('betalt', 'refundert'))
    when 'kurs' then exists (select 1 from public.course_signups s where s.id = public.clubkey_kurspaamelding(b) and s.betaling_status in ('betalt', 'refundert'))
    else false end;
$$;

-- Fører status i portalens egne lister, så klubben ser hvem som har betalt.
create or replace function public.clubkey_for_betaling(b public.clubkey_bestillinger, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if b.type = 'tid' then
    update public.golf_modul_paameldinger set betaling_status = p_status, betaling_metode = 'clubkey',
           betalt_tid = case when p_status = 'betalt' then now() else betalt_tid end
     where id::text = b.ref and tenant_id = b.tenant_id;
  elsif b.type = 'kurs' then
    update public.course_signups set betaling_status = p_status, betaling_metode = 'clubkey', belop_ore = coalesce(belop_ore, b.belop_ore),
           betalt_tid = case when p_status = 'betalt' then now() else betalt_tid end
     where id = public.clubkey_kurspaamelding(b);
  end if;
end $$;

-- Baller: bestillingen lages først, koden først når betalingen er bekreftet.
create or replace function public.clubkey_baller_bestill(p_slug text, p_produkt_id uuid, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_p record;
begin
  if v_id is null or not public.betalingsterminal_paa(v_id) then return jsonb_build_object('ok', false, 'error', 'Ballmaskinen er ikke koblet til'); end if;
  if public.clubkey_stripe_konto(v_id) is null then return jsonb_build_object('ok', false, 'error', 'Klubben tar ikke betalt i appen ennå'); end if;
  if public.flomgrense_treff('clubkey-ballkjop:' || v_id || ':' || coalesce(p_ip, ''), 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Prøv igjen senere.');
  end if;
  select navn, pris_ore into v_p from public.betalingsterminal_produkter where id = p_produkt_id and tenant_id = v_id and aktiv;
  if not found then return jsonb_build_object('ok', false, 'error', 'Ukjent produkt'); end if;
  return public.clubkey_kvittering(v_id, 'baller', 'venter:' || p_produkt_id, v_p.navn, null, null, v_p.pris_ore);
end $$;

-- Starter en betaling, eller gir den som allerede venter. p_live er modusen til Stripe-nøkkelen på serveren.
create or replace function public.clubkey_betaling_start(p_slug text, p_bestilling uuid, p_nokkel text, p_live boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_konto text; v_b public.clubkey_bestillinger%rowtype; v_p public.clubkey_betalinger%rowtype;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  v_konto := public.clubkey_stripe_konto(v_id);
  if v_konto is null or p_live is distinct from public.clubkey_stripe_live(v_id) then
    return jsonb_build_object('ok', false, 'error', 'Klubben tar ikke betalt i appen ennå');
  end if;
  select * into v_b from public.clubkey_bestillinger
   where id = p_bestilling and tenant_id = v_id and nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex')
   for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Fant ikke bookingen'); end if;

  select * into v_p from public.clubkey_betalinger where bestilling_id = v_b.id and status in ('venter', 'betalt', 'refunderes');
  if found and v_p.status = 'venter' and v_p.okt is null then
    -- Stripe svarte aldri. Vent litt i tilfelle et annet kall holder på, og start så på nytt.
    if v_p.created_at > now() - interval '1 minute' then return jsonb_build_object('ok', false, 'error', 'Prøv igjen om et lite minutt'); end if;
    update public.clubkey_betalinger set status = 'avbrutt' where id = v_p.id;
  elsif found then
    return jsonb_build_object('ok', true, 'ny', false) || public.clubkey_betaling_hent(v_p.id);
  end if;

  if public.clubkey_booking_status(v_b) not in ('bekreftet', 'venter') then return jsonb_build_object('ok', false, 'error', 'Bookingen er avbestilt'); end if;
  if public.clubkey_fort_betalt(v_b) then return jsonb_build_object('ok', false, 'error', 'Bookingen er allerede gjort opp'); end if;
  if coalesce(v_b.belop_ore, 0) <= 0 then return jsonb_build_object('ok', false, 'error', 'Det er ingenting å betale'); end if;
  insert into public.clubkey_betalinger (tenant_id, bestilling_id, konto, live, belop_ore)
  values (v_id, v_b.id, v_konto, p_live, v_b.belop_ore) returning * into v_p;
  return jsonb_build_object('ok', true, 'ny', true) || public.clubkey_betaling_hent(v_p.id);
end $$;

create or replace function public.clubkey_betaling_hent(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('betaling_id', p.id, 'bestilling_id', p.bestilling_id, 'status', p.status, 'konto', p.konto, 'live', p.live,
           'belop_ore', p.belop_ore, 'okt', p.okt, 'betalingsref', p.betalingsref, 'opprettet', extract(epoch from p.created_at)::bigint,
           'tittel', b.tittel, 'klubb', t.name)
    from public.clubkey_betalinger p
    join public.clubkey_bestillinger b on b.id = p.bestilling_id
    join public.tenants t on t.id = p.tenant_id
   where p.id = p_id;
$$;

create or replace function public.clubkey_betaling_okt(p_id uuid, p_okt text)
returns void language sql security definer set search_path = '' as $$
  update public.clubkey_betalinger set okt = p_okt where id = p_id and status = 'venter' and okt is null;
$$;

create or replace function public.clubkey_betaling_avbrutt(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.clubkey_betalinger set status = 'avbrutt' where id = p_id and status = 'venter';
$$;

-- Stripe har bekreftet betalingen. Trygg å kalle flere ganger. «refunderes»: bookingen er borte eller gjort opp i
-- mellomtiden, så pengene skal tilbake.
create or replace function public.clubkey_betaling_betalt(p_id uuid, p_belop_ore integer, p_betalingsref text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_p public.clubkey_betalinger%rowtype; v_b public.clubkey_bestillinger%rowtype; v_kode_id uuid; v_forsok integer := 0; v_status text;
begin
  -- Samme låserekkefølge som ved start og avbestilling: bestillingen først.
  select b.* into v_b from public.clubkey_bestillinger b join public.clubkey_betalinger p on p.bestilling_id = b.id where p.id = p_id for update of b;
  select * into v_p from public.clubkey_betalinger where id = p_id for update;
  if not found then return null; end if;
  if v_p.status not in ('venter', 'avbrutt') then return v_p.status; end if;
  if p_belop_ore is distinct from v_p.belop_ore or coalesce(p_betalingsref, '') = '' then raise exception 'beløpet stemmer ikke'; end if;

  v_status := case when public.clubkey_booking_status(v_b) in ('bekreftet', 'venter') and not public.clubkey_fort_betalt(v_b)
    and not exists (select 1 from public.clubkey_betalinger x where x.bestilling_id = v_b.id and x.id <> p_id and x.status in ('betalt', 'refunderes'))
    then 'betalt' else 'refunderes' end;
  -- En eldre betaling som likevel gikk gjennom: den nyere som bare venter, må vike.
  update public.clubkey_betalinger set status = 'avbrutt' where bestilling_id = v_b.id and id <> p_id and status = 'venter';

  if v_status = 'betalt' and v_b.type = 'baller' then
    loop
      v_forsok := v_forsok + 1;
      begin
        insert into public.betalingsterminal_koder (tenant_id, kode, produkt_id, maks_bruk, utloper, notat)
        values (v_b.tenant_id, public.betalingsterminal_tilfeldig(6, true), split_part(v_b.ref, ':', 2)::uuid, 1, now() + interval '1 year', 'Clubkey') returning id into v_kode_id;
        exit;
      exception when unique_violation then if v_forsok >= 20 then raise; end if;
      end;
    end loop;
    update public.clubkey_bestillinger set ref = v_kode_id::text where id = v_b.id;
  elsif v_status = 'betalt' then
    perform public.clubkey_for_betaling(v_b, 'betalt');
  end if;
  update public.clubkey_betalinger set status = v_status, betalingsref = p_betalingsref, betalt_tid = now() where id = p_id;
  return v_status;
end $$;

-- Avbestill en betalt simulator, protime eller golfbil. Full refusjon til 24 timer før start.
create or replace function public.clubkey_betaling_avbestill(p_slug text, p_bestilling uuid, p_nokkel text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_b public.clubkey_bestillinger%rowtype; v_p public.clubkey_betalinger%rowtype; v_svar jsonb;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  select * into v_b from public.clubkey_bestillinger
   where id = p_bestilling and tenant_id = v_id and nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex') for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Fant ikke bookingen'); end if;
  select * into v_p from public.clubkey_betalinger where bestilling_id = v_b.id and status in ('betalt', 'refunderes') for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Fant ikke betalingen'); end if;
  if v_p.status = 'betalt' then
    if v_b.type not in ('tid', 'golfbil') or v_b.starter < now() + interval '24 hours' then
      return jsonb_build_object('ok', false, 'error', 'Fristen for refusjon er ute. Kontakt klubben.');
    end if;
    -- Ordinær avbestilling krever at bookingen ikke er betalt. Betalingen settes først til refusjon, alt i én transaksjon.
    update public.clubkey_betalinger set status = 'avbrutt' where id = v_p.id;
    if v_b.type = 'tid' then update public.golf_modul_paameldinger set betaling_status = 'ubetalt' where id::text = v_b.ref and tenant_id = v_id; end if;
    v_svar := public.public_clubkey_avbestill(p_slug, p_bestilling, p_nokkel);
    if (v_svar ->> 'ok') is distinct from 'true' then raise exception 'avbestilling feilet: %', v_svar ->> 'error'; end if;
    update public.clubkey_betalinger set status = 'refunderes' where id = v_p.id;
    perform public.clubkey_for_betaling(v_b, 'betalt');
  end if;
  return jsonb_build_object('ok', true, 'betaling_id', v_p.id);
end $$;

-- Stripe har godtatt refusjonen (eller klubben refunderte selv i Stripe).
create or replace function public.clubkey_betaling_refundert(p_konto text, p_betalingsref text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_p public.clubkey_betalinger%rowtype; v_b public.clubkey_bestillinger%rowtype;
begin
  select * into v_p from public.clubkey_betalinger where konto = p_konto and betalingsref = p_betalingsref and status in ('betalt', 'refunderes') for update;
  if not found then return; end if;
  update public.clubkey_betalinger set status = 'refundert', refundert_tid = now() where id = v_p.id;
  select * into v_b from public.clubkey_bestillinger where id = v_p.bestilling_id;
  -- Har klubben selv ført en annen betaling på bookingen, skal den stå.
  if v_b.type = 'baller' then
    update public.betalingsterminal_koder set maks_bruk = greatest(brukt, 1), utloper = now() where id::text = v_b.ref;
  elsif not exists (select 1 from public.clubkey_betalinger where bestilling_id = v_b.id and status = 'betalt') then
    if exists (select 1 from public.golf_modul_paameldinger where v_b.type = 'tid' and id::text = v_b.ref and betaling_metode = 'clubkey')
       or exists (select 1 from public.course_signups where id = public.clubkey_kurspaamelding(v_b) and betaling_metode = 'clubkey') then
      perform public.clubkey_for_betaling(v_b, 'refundert');
    end if;
  end if;
end $$;

-- Nye versjoner av tre clubkey-funksjoner: betaling med i svarene, og betalte bookinger avbestilles med refusjon.
create or replace function public.public_clubkey_klubb(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_t public.tenants%rowtype;
begin
  if v_id is null then return jsonb_build_object('ok', true, 'aktiv', false); end if;
  select * into v_t from public.tenants where id = v_id;
  return jsonb_build_object('ok', true, 'aktiv', true, 'navn', v_t.name,
    -- SafeGolf-funksjonene (sg_app_…) tar klubbens id. Bare når klubben har SafeGolf.
    'safegolf_klubb', case when (v_t.module_overrides ->> 'golf_safegolf') = 'true' then v_id end,
    'moduler', jsonb_build_object(
      'tid', public.golf_modul_paa(v_id, 'sim'),
      'golfbil', coalesce((v_t.module_overrides ->> 'golf_buggies') = 'true', false)
                 and coalesce((v_t.booking_rules -> 'buggies' -> 'settings' ->> 'websiteEnabled') = 'true', false),
      'kurs', coalesce((v_t.module_overrides ->> 'golf_courses') = 'true', false),
      'baller', public.betalingsterminal_paa(v_id)),
    -- Ballene selges uten ekte betaling bare hos demokunder (testkunden).
    'testbetaling', v_t.stage = 'demo' and public.clubkey_stripe_konto(v_id) is null,
    -- Klubben har koblet til Stripe, så man kan betale i appen.
    'betaling', public.clubkey_stripe_konto(v_id) is not null);
end $$;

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
               and public.clubkey_booking_status(b) = 'bekreftet' and not public.clubkey_fort_betalt(b)
               and not exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = b.id and p.status in ('betalt', 'refunderes', 'refundert')),
             'kode', case when b.type = 'baller' then (select k.kode from public.betalingsterminal_koder k where k.id::text = b.ref) end)
             order by b.starter nulls last, b.created_at)
      from public.clubkey_bestillinger b
      join jsonb_array_elements(p_nokler) n on n ->> 'id' = b.id::text
       and b.nokkel_hash = encode(sha256(convert_to(coalesce(n ->> 'nokkel', ''), 'UTF8')), 'hex')
     where b.tenant_id = v_id and b.ref not like 'venter:%'), '[]'::jsonb));
end $$;

create or replace function public.public_clubkey_avbestill(p_slug text, p_id uuid, p_nokkel text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_b public.clubkey_bestillinger%rowtype; v_bet text;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  select * into v_b from public.clubkey_bestillinger
   where id = p_id and tenant_id = v_id and nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex')
   for update; -- samme lås som når en betaling føres, så ingen betaler for noe som avbestilles i samme øyeblikk
  if not found then return jsonb_build_object('ok', false, 'error', 'Fant ikke bookingen'); end if;
  if v_b.type not in ('tid', 'golfbil') then return jsonb_build_object('ok', false, 'error', 'Kontakt klubben for å avbestille'); end if;
  if v_b.starter <= now() then return jsonb_build_object('ok', false, 'error', 'Tiden har startet'); end if;
  if exists (select 1 from public.clubkey_betalinger where bestilling_id = v_b.id and status in ('betalt', 'refunderes')) then
    return jsonb_build_object('ok', false, 'error', 'Bookingen er betalt og må avbestilles med refusjon');
  end if;
  if v_b.type = 'tid' then
    select betaling_status into v_bet from public.golf_modul_paameldinger where id::text = v_b.ref for update;
    if v_bet = 'betalt' then return jsonb_build_object('ok', false, 'error', 'Bookingen er betalt. Kontakt klubben for å få pengene tilbake'); end if;
    update public.golf_modul_paameldinger set status = 'avmeldt' where id::text = v_b.ref and tenant_id = v_id;
  else
    perform 1 from public.tenants where id = v_id for update;
    update public.tenants t set booking_rules = jsonb_set(t.booking_rules, '{buggies,bookings}',
      (select jsonb_agg(case when g ->> 'id' = v_b.ref then g || '{"status":"cancelled"}'::jsonb else g end order by i)
         from jsonb_array_elements(t.booking_rules -> 'buggies' -> 'bookings') with ordinality e(g, i)))
     where t.id = v_id and exists (select 1 from jsonb_array_elements(t.booking_rules -> 'buggies' -> 'bookings') x where x ->> 'id' = v_b.ref);
  end if;
  return jsonb_build_object('ok', true);
end $$;

do $$
declare f text;
begin
  -- Hjelpefunksjonene er aldri åpne for appen. Bare serverfunksjonen (service_role) kan kalle dem.
  foreach f in array array['clubkey_stripe_live(uuid)', 'clubkey_stripe_klar(text, boolean)', 'clubkey_stripe_konto(uuid)', 'clubkey_booking_status(public.clubkey_bestillinger)',
    'clubkey_kurspaamelding(public.clubkey_bestillinger)', 'clubkey_fort_betalt(public.clubkey_bestillinger)',
    'clubkey_for_betaling(public.clubkey_bestillinger, text)', 'clubkey_baller_bestill(text, uuid, text)',
    'clubkey_betaling_start(text, uuid, text, boolean)', 'clubkey_betaling_hent(uuid)', 'clubkey_betaling_okt(uuid, text)',
    'clubkey_betaling_avbrutt(uuid)', 'clubkey_betaling_betalt(uuid, integer, text)', 'clubkey_betaling_avbestill(text, uuid, text)',
    'clubkey_betaling_refundert(text, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;
