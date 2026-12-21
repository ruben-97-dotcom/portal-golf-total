-- Clubkey-appen mot Syntriq-portalen (Supabase-prosjektet «Syntriq»).
--
-- BARE TILLEGG: ingen eksisterende tabell, funksjon, trigger eller rad endres. Alt er av til klubben har
-- module_overrides.golf_clubkey = true, og hver funksjon sjekker det FØR noe annet (clubkey_klubb_id).
-- Klubber uten bryteren (Haugaland, Nordvegen …) kan derfor verken leses eller skrives herfra.
--
-- Bookingene går gjennom de samme funksjonene som nettsidene bruker (public_golf_paamelding, public_book_buggy,
-- public_course_signup), så de havner på de samme sidene i portalen og kan ikke dobbeltbookes mot nettsiden.
-- clubkey_bestillinger er bare koblingen fra telefonen til bookingen: ingen navn, e-post eller telefon her.
-- SafeGolf-posisjoner har INGENTING med denne filen å gjøre, og skal aldri få det.

create table if not exists public.clubkey_bestillinger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nokkel_hash text not null,
  type text not null check (type in ('tid', 'golfbil', 'kurs', 'baller')),
  ref text not null,
  tittel text not null default '',
  starter timestamptz,
  slutter timestamptz,
  belop_ore integer check (belop_ore is null or belop_ore >= 0),
  created_at timestamptz not null default now()
);
create index if not exists clubkey_bestillinger_tenant_idx on public.clubkey_bestillinger (tenant_id, created_at desc);
alter table public.clubkey_bestillinger enable row level security;
revoke all on public.clubkey_bestillinger from public, anon, authenticated;

-- Klubbens id når Clubkey er slått på for den, ellers null.
create or replace function public.clubkey_klubb_id(p_slug text)
returns uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.tenants t
   where t.slug = p_slug and t.business = 'golf' and (t.module_overrides ->> 'golf_clubkey') = 'true';
$$;

-- Lagrer koblingen og gir telefonen en hemmelig nøkkel. Bare hashen ligger i databasen.
create or replace function public.clubkey_kvittering(p_tenant uuid, p_type text, p_ref text, p_tittel text,
  p_starter timestamptz, p_slutter timestamptz, p_belop_ore integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_nokkel text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.clubkey_bestillinger (tenant_id, nokkel_hash, type, ref, tittel, starter, slutter, belop_ore)
  values (p_tenant, encode(sha256(convert_to(v_nokkel, 'UTF8')), 'hex'), p_type, p_ref, left(coalesce(p_tittel, ''), 200),
          p_starter, p_slutter, p_belop_ore)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'nokkel', v_nokkel, 'type', p_type, 'tittel', p_tittel,
                            'starter', p_starter, 'slutter', p_slutter, 'belop_ore', p_belop_ore);
end $$;

-- Hva klubben tilbyr i appen.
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
    'testbetaling', v_t.stage = 'demo');
end $$;

-- Simulator og protime.
create or replace function public.public_clubkey_book_tid(p_slug text, p_post_id uuid, p_navn text, p_epost text,
  p_telefon text, p_starter timestamptz, p_slutter timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_svar jsonb; v_p record; v_min integer; v_til integer; v_apner integer; v_stenger integer;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  select tittel, modul, data into v_p from public.golf_modul_poster where id = p_post_id and tenant_id = v_id and type = 'ressurs';
  if v_p.modul is distinct from 'sim' then return jsonb_build_object('ok', false, 'error', 'Ukjent tilbud'); end if;
  -- Innenfor åpningstiden og på rutenettet klubben har satt.
  v_min := (extract(epoch from (p_starter at time zone 'Europe/Oslo')::time) / 60)::integer;
  v_til := v_min + (extract(epoch from (p_slutter - p_starter)) / 60)::integer;
  v_apner := coalesce(public.buggy_minutter(v_p.data ->> 'apner'), 0);
  v_stenger := coalesce(nullif(public.buggy_minutter(v_p.data ->> 'stenger'), 0), 1440);
  if v_min is null or v_til is null or v_min < v_apner or v_til > v_stenger
     or (v_min - v_apner) % greatest(coalesce(nullif(v_p.data ->> 'slot_min', '')::integer, 60), 1) <> 0 then
    return jsonb_build_object('ok', false, 'error', 'Tidspunktet kan ikke bookes');
  end if;
  v_svar := public.public_golf_paamelding(p_slug, p_post_id, p_navn, p_epost, p_telefon, 'Booket i Clubkey-appen', p_starter, p_slutter);
  if (v_svar ->> 'ok') is distinct from 'true' then return v_svar; end if;
  return public.clubkey_kvittering(v_id, 'tid', v_svar ->> 'id', v_p.tittel, p_starter, p_slutter,
           (select belop_ore from public.golf_modul_paameldinger where id = (v_svar ->> 'id')::uuid))
         || jsonb_build_object('betaling', v_svar -> 'betaling');
end $$;

-- Golfbil.
create or replace function public.public_clubkey_book_golfbil(p_slug text, p_dato text, p_start text, p_navn text, p_telefon text, p_epost text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_svar jsonb; v_ref text; v_pris numeric;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  if not exists (select 1 from public.tenants t where t.id = v_id and (t.module_overrides ->> 'golf_buggies') = 'true') then
    return jsonb_build_object('ok', false, 'error', 'Golfbil kan ikke bestilles i appen');
  end if;
  v_svar := public.public_book_buggy(p_slug, p_dato, p_start, p_navn, p_telefon, p_epost);
  if (v_svar ->> 'ok') is distinct from 'true' then return v_svar; end if;
  -- Finnes bookingen fra før, får man ALDRI nøkkelen til den (da kunne andre avbestilt med telefonnummeret).
  if (v_svar ->> 'duplicate') = 'true' then
    return jsonb_build_object('ok', false, 'error', 'Du har allerede en golfbil på dette tidspunktet');
  end if;
  select b ->> 'id' into v_ref
    from public.tenants t, jsonb_array_elements(t.booking_rules -> 'buggies' -> 'bookings') with ordinality e(b, i)
   where t.id = v_id and b ->> 'date' = p_dato and b ->> 'start' = v_svar ->> 'start'
     and b ->> 'cartNo' = v_svar ->> 'cartNo' and coalesce(b ->> 'status', 'confirmed') <> 'cancelled'
   order by i desc limit 1;
  select nullif(t.booking_rules -> 'buggies' -> 'settings' ->> 'price', '')::numeric into v_pris from public.tenants t where t.id = v_id;
  return public.clubkey_kvittering(v_id, 'golfbil', v_ref, 'Golfbil ' || (v_svar ->> 'cartNo'),
           (p_dato::date + make_interval(mins => public.buggy_minutter(v_svar ->> 'start'))) at time zone 'Europe/Oslo',
           (p_dato::date + make_interval(mins => public.buggy_minutter(v_svar ->> 'end'))) at time zone 'Europe/Oslo',
           round(coalesce(v_pris, 0) * 100)::integer);
end $$;

-- Kurs (VTG og andre).
create or replace function public.public_clubkey_book_kurs(p_slug text, p_kurs_id text, p_navn text, p_telefon text, p_epost text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_svar jsonb; v_k jsonb;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  if not exists (select 1 from public.tenants t where t.id = v_id and (t.module_overrides ->> 'golf_courses') = 'true') then
    return jsonb_build_object('ok', false, 'error', 'Kurs kan ikke bestilles i appen');
  end if;
  v_svar := public.public_course_signup(p_slug, p_kurs_id, p_navn, p_telefon, p_epost, null, null);
  if (v_svar ->> 'ok') is distinct from 'true' then return v_svar; end if;
  v_k := v_svar -> 'course';
  return public.clubkey_kvittering(v_id, 'kurs', p_kurs_id, v_k ->> 'title',
           case when (v_k ->> 'date_start') ~ '^\d{4}-\d{2}-\d{2}$' then ((v_k ->> 'date_start')::date)::timestamp at time zone 'Europe/Oslo' end,
           null, case when jsonb_typeof(v_k -> 'price') = 'number' then round((v_k ->> 'price')::numeric * 100)::integer end);
end $$;

-- Ballmaskinen: produktene klubben har satt opp under Betalingsterminal.
create or replace function public.public_clubkey_baller(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug);
begin
  if v_id is null or not public.betalingsterminal_paa(v_id) then return jsonb_build_object('ok', true, 'aktiv', false, 'produkter', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'aktiv', true, 'produkter', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'navn', p.navn, 'antall_baller', p.antall_baller, 'pris_ore', p.pris_ore)
                     order by p.sortering, p.antall_baller)
      from public.betalingsterminal_produkter p where p.tenant_id = v_id and p.aktiv), '[]'::jsonb));
end $$;

-- Kjøp baller i appen → engangskode til terminalen på ballmaskinen. Uten betalingsløsning er dette BARE lov hos
-- demokunder. For ekte klubber skal koden lages av serveren når Vipps har bekreftet betalingen.
create or replace function public.public_clubkey_testkjop_baller(p_slug text, p_produkt_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_p record; v_kode text; v_kode_id uuid; v_forsok integer := 0;
begin
  if v_id is null or not public.betalingsterminal_paa(v_id) then return jsonb_build_object('ok', false, 'error', 'Ballmaskinen er ikke koblet til'); end if;
  if not exists (select 1 from public.tenants t where t.id = v_id and t.stage = 'demo') then
    return jsonb_build_object('ok', false, 'error', 'Betaling i appen er ikke satt opp for klubben');
  end if;
  if public.flomgrense_treff('clubkey-baller:' || v_id || ':' || public.klient_ip(), 20, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Prøv igjen senere.');
  end if;
  select navn, pris_ore, antall_baller into v_p from public.betalingsterminal_produkter where id = p_produkt_id and tenant_id = v_id and aktiv;
  if not found then return jsonb_build_object('ok', false, 'error', 'Ukjent produkt'); end if;
  if (select count(*) from public.betalingsterminal_koder where tenant_id = v_id) >= 500 then
    return jsonb_build_object('ok', false, 'error', 'Klubben har for mange åpne koder');
  end if;
  loop
    v_forsok := v_forsok + 1;
    v_kode := public.betalingsterminal_tilfeldig(6, true);
    begin
      insert into public.betalingsterminal_koder (tenant_id, kode, produkt_id, maks_bruk, utloper, notat)
      values (v_id, v_kode, p_produkt_id, 1, now() + interval '30 days', 'Clubkey (testkjøp)') returning id into v_kode_id;
      exit;
    exception when unique_violation then
      if v_forsok >= 8 then return jsonb_build_object('ok', false, 'error', 'Prøv igjen'); end if;
    end;
  end loop;
  return public.clubkey_kvittering(v_id, 'baller', v_kode_id::text, v_p.navn, null, null, v_p.pris_ore)
         || jsonb_build_object('kode', v_kode, 'antall_baller', v_p.antall_baller);
end $$;

-- Status på bookingene telefonen har nøkkelen til. Leser fra portalens egne tabeller, så det klubben endrer vises.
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
             'status', case b.type
               when 'tid' then coalesce((select case when s.status = 'avmeldt' then 'avbestilt' else 'bekreftet' end
                                           from public.golf_modul_paameldinger s where s.id::text = b.ref), 'avbestilt')
               when 'golfbil' then coalesce((select case when g ->> 'status' = 'cancelled' then 'avbestilt' else 'bekreftet' end
                                               from public.tenants t, jsonb_array_elements(t.booking_rules -> 'buggies' -> 'bookings') g
                                              where t.id = b.tenant_id and g ->> 'id' = b.ref limit 1), 'avbestilt')
               when 'baller' then coalesce((select case when k.brukt >= k.maks_bruk then 'brukt' else 'bekreftet' end
                                              from public.betalingsterminal_koder k where k.id::text = b.ref), 'brukt')
               else 'bekreftet' end,
             'kode', case when b.type = 'baller' then (select k.kode from public.betalingsterminal_koder k where k.id::text = b.ref) end)
             order by b.starter nulls last, b.created_at)
      from public.clubkey_bestillinger b
      join jsonb_array_elements(p_nokler) n on n ->> 'id' = b.id::text
       and b.nokkel_hash = encode(sha256(convert_to(coalesce(n ->> 'nokkel', ''), 'UTF8')), 'hex')
     where b.tenant_id = v_id), '[]'::jsonb));
end $$;

-- Avbestill simulator, protime eller golfbil før start. Nøkkelen fra telefonen kreves.
create or replace function public.public_clubkey_avbestill(p_slug text, p_id uuid, p_nokkel text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v_b public.clubkey_bestillinger%rowtype; v_bet text;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  select * into v_b from public.clubkey_bestillinger
   where id = p_id and tenant_id = v_id and nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex');
  if not found then return jsonb_build_object('ok', false, 'error', 'Fant ikke bookingen'); end if;
  if v_b.type not in ('tid', 'golfbil') then return jsonb_build_object('ok', false, 'error', 'Kontakt klubben for å avbestille'); end if;
  if v_b.starter <= now() then return jsonb_build_object('ok', false, 'error', 'Tiden har startet'); end if;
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

revoke all on function public.clubkey_klubb_id(text) from public, anon, authenticated;
revoke all on function public.clubkey_kvittering(uuid, text, text, text, timestamptz, timestamptz, integer) from public, anon, authenticated;
revoke all on function public.public_clubkey_klubb(text) from public;
revoke all on function public.public_clubkey_book_tid(text, uuid, text, text, text, timestamptz, timestamptz) from public;
revoke all on function public.public_clubkey_book_golfbil(text, text, text, text, text, text) from public;
revoke all on function public.public_clubkey_book_kurs(text, text, text, text, text) from public;
revoke all on function public.public_clubkey_baller(text) from public;
revoke all on function public.public_clubkey_testkjop_baller(text, uuid) from public;
revoke all on function public.public_clubkey_mine(text, jsonb) from public;
revoke all on function public.public_clubkey_avbestill(text, uuid, text) from public;
grant execute on function
  public.public_clubkey_klubb(text),
  public.public_clubkey_book_tid(text, uuid, text, text, text, timestamptz, timestamptz),
  public.public_clubkey_book_golfbil(text, text, text, text, text, text),
  public.public_clubkey_book_kurs(text, text, text, text, text),
  public.public_clubkey_baller(text),
  public.public_clubkey_testkjop_baller(text, uuid),
  public.public_clubkey_mine(text, jsonb),
  public.public_clubkey_avbestill(text, uuid, text)
to anon, authenticated;
