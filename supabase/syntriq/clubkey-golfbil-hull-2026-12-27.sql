-- Golfbil i Clubkey-appen: 9 eller 18 hull. Kjøres etter clubkey-2026-12-21.
--
-- 18 hull er klubbens vanlige leie (rentalHours og price). 9 hull finnes bare når klubben har satt både leietid og pris for det
-- (rentalHours9 og price9 i innstillingene for golfbil, fra kundeportalen). Uten det er alt som før, også i appen.
--
-- Legger bare til. public_book_buggy, public_get_buggy_availability og innstillingene er ikke endret, og alt her avviser klubber
-- uten golf_clubkey. Bookingene legges i den samme listen med start og slutt, så nettsiden og portalen ser når bilen er opptatt.

create or replace function public.clubkey_golfbil_valg(p_s jsonb)
returns table (hull integer, minutter integer, pris numeric) language sql immutable set search_path = '' as $$
  select 18, greatest(30, round(coalesce((p_s ->> 'rentalHours')::numeric, 5) * 60)::integer), coalesce((p_s ->> 'price')::numeric, 0)
  union all
  select 9, greatest(30, round((p_s ->> 'rentalHours9')::numeric * 60)::integer), (p_s ->> 'price9')::numeric
   where (p_s ->> 'rentalHours9')::numeric > 0 and (p_s ->> 'price9')::numeric >= 0;
$$;

-- Når det åpner og stenger, og hvor tett man kan starte. De samme reglene som public_book_buggy.
create or replace function public.clubkey_golfbil_dag(p_s jsonb, p_min integer, out apner integer, out stenger integer, out steg integer, out lade integer)
language plpgsql immutable set search_path = '' as $$
begin
  if coalesce((p_s ->> 'allDay')::boolean, false) then
    apner := 0; stenger := 1440;
  else
    apner := coalesce(public.buggy_minutter(p_s ->> 'open'), 480);
    stenger := coalesce(public.buggy_minutter(p_s ->> 'close'), 1200);
    if stenger = 0 then stenger := 1440; end if;
  end if;
  steg := case when (p_s ->> 'slotMinutes') ~ '^[0-9]{1,4}$' then (p_s ->> 'slotMinutes')::integer else p_min end;
  if steg < 5 or steg > p_min then steg := p_min; end if;
  lade := greatest(0, round(coalesce((p_s ->> 'chargeHours')::numeric, 0) * 60)::integer);
end $$;

-- Bilene som er ledige fra p_fra til p_til den dagen.
create or replace function public.clubkey_golfbil_ledige(p_b jsonb, p_dato text, p_fra integer, p_til integer, p_lade integer)
returns integer[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(bil order by bil), '{}') from unnest(public.buggy_aktive_biler(coalesce(p_b -> 'settings', '{}'::jsonb))) bil
   where not exists (select 1 from jsonb_array_elements(coalesce(p_b -> 'bookings', '[]'::jsonb)) b
                      where b ->> 'date' = p_dato and coalesce(b ->> 'status', 'confirmed') <> 'cancelled' and b ->> 'cartNo' = bil::text
                        and public.buggy_minutter(b ->> 'start') < p_til + p_lade and p_fra < public.buggy_minutter(b ->> 'end') + p_lade);
$$;

create or replace function public.clubkey_kl(p_min integer)
returns text language sql immutable set search_path = '' as $$ select lpad((p_min / 60)::text, 2, '0') || ':' || lpad((p_min % 60)::text, 2, '0') $$;

-- Golfbilen til klubben når den kan bookes i appen, ellers null.
create or replace function public.clubkey_golfbil_oppsett(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select t.booking_rules -> 'buggies' from public.tenants t
   where t.id = public.clubkey_klubb_id(p_slug) and (t.module_overrides ->> 'golf_buggies') = 'true'
     and (t.booking_rules -> 'buggies' -> 'settings' ->> 'websiteEnabled') = 'true';
$$;

-- Hva man kan velge, og når. Aldri hvem som har booket.
create or replace function public.public_clubkey_golfbil(p_slug text, p_dato text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_b jsonb := public.clubkey_golfbil_oppsett(p_slug); v record; d record; v_slots jsonb; v_valg jsonb := '[]'::jsonb;
begin
  if v_b is null or p_dato is null or p_dato !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('enabled', false, 'valg', '[]'::jsonb); end if;
  for v in select * from public.clubkey_golfbil_valg(v_b -> 'settings') loop
    select * into d from public.clubkey_golfbil_dag(v_b -> 'settings', v.minutter);
    select coalesce(jsonb_agg(jsonb_build_object('start', public.clubkey_kl(m), 'end', public.clubkey_kl(m + v.minutter),
             'free', cardinality(public.clubkey_golfbil_ledige(v_b, p_dato, m, m + v.minutter, d.lade))) order by m), '[]'::jsonb)
      into v_slots from generate_series(d.apner, d.stenger - v.minutter, d.steg) m;
    v_valg := v_valg || jsonb_build_object('hull', v.hull, 'minutter', v.minutter, 'pris', v.pris, 'slots', v_slots);
  end loop;
  return jsonb_build_object('enabled', true, 'valg', v_valg);
end $$;

create or replace function public.public_clubkey_book_golfbil_hull(p_slug text, p_dato text, p_start text, p_hull integer, p_navn text, p_telefon text, p_epost text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.clubkey_klubb_id(p_slug); v_b jsonb; v_s jsonb; v record; d record; v_bil integer; v_ref text; v_antall integer;
  v_navn text := btrim(coalesce(p_navn, '')); v_tlf text := btrim(coalesce(p_telefon, '')); v_epost text := lower(btrim(coalesce(p_epost, '')));
  v_dag date; v_fra integer := public.buggy_minutter(p_start); v_til integer; v_ip text; v_flere boolean; v_idag date := (now() at time zone 'Europe/Oslo')::date;
begin
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'Clubkey er ikke slått på for klubben'); end if;
  if length(v_navn) not between 2 and 120 then return jsonb_build_object('ok', false, 'error', 'Skriv inn navnet ditt'); end if;
  if length(v_tlf) > 40 then return jsonb_build_object('ok', false, 'error', 'Ugyldig telefonnummer'); end if;
  if v_epost <> '' and (length(v_epost) > 200 or v_epost !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    return jsonb_build_object('ok', false, 'error', 'Ugyldig e-postadresse'); end if;
  if v_tlf = '' and v_epost = '' then return jsonb_build_object('ok', false, 'error', 'Oppgi telefon eller e-post'); end if;
  begin v_dag := p_dato::date; exception when others then v_dag := null; end;
  if v_dag is null or p_dato !~ '^\d{4}-\d{2}-\d{2}$' or v_dag < v_idag or v_dag > v_idag + 365 then
    return jsonb_build_object('ok', false, 'error', 'Datoen kan ikke bestilles'); end if;
  if v_fra is null then return jsonb_build_object('ok', false, 'error', 'Ugyldig tid'); end if;

  -- Den samme grensen, og den samme telleren, som bookingen fra nettsiden.
  begin v_ip := btrim(split_part(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ''), ',', 1)); exception when others then v_ip := ''; end;
  insert into public.public_rate_limits as rl (key, window_start, count) values ('buggy-booking:' || p_slug || ':' || coalesce(nullif(v_ip, ''), 'unknown'), now(), 1)
  on conflict (key) do update set count = case when rl.window_start < now() - interval '15 minutes' then 1 else rl.count + 1 end,
    window_start = case when rl.window_start < now() - interval '15 minutes' then now() else rl.window_start end
  returning rl.count into v_antall;
  if v_antall > 5 then return jsonb_build_object('ok', false, 'error', 'For mange bestillingsforsøk. Vent 15 minutter og prøv igjen.'); end if;

  -- Raden til klubben låses, så to ikke får den samme bilen.
  perform 1 from public.tenants where id = v_id for update;
  v_b := public.clubkey_golfbil_oppsett(p_slug);
  if v_b is null then return jsonb_build_object('ok', false, 'error', 'Golfbil kan ikke bestilles i appen'); end if;
  v_s := v_b -> 'settings';
  select * into v from public.clubkey_golfbil_valg(v_s) x where x.hull = p_hull;
  if not found then return jsonb_build_object('ok', false, 'error', 'Golfbil kan ikke bestilles for så mange hull her'); end if;
  select count(*) > 1 into v_flere from public.clubkey_golfbil_valg(v_s);
  select * into d from public.clubkey_golfbil_dag(v_s, v.minutter);
  v_til := v_fra + v.minutter;
  if v_fra < d.apner or v_til > d.stenger or (v_fra - d.apner) % d.steg <> 0 then return jsonb_build_object('ok', false, 'error', 'Tidspunktet kan ikke bestilles'); end if;
  if exists (select 1 from jsonb_array_elements(coalesce(v_b -> 'bookings', '[]'::jsonb)) b
              where b ->> 'date' = p_dato and b ->> 'start' = public.clubkey_kl(v_fra) and coalesce(b ->> 'status', 'confirmed') <> 'cancelled'
                and ((v_epost <> '' and lower(coalesce(b ->> 'email', '')) = v_epost) or (v_tlf <> '' and coalesce(b ->> 'phone', '') = v_tlf))) then
    return jsonb_build_object('ok', false, 'error', 'Du har allerede en golfbil på dette tidspunktet'); end if;
  v_bil := (public.clubkey_golfbil_ledige(v_b, p_dato, v_fra, v_til, d.lade))[1];
  if v_bil is null then return jsonb_build_object('ok', false, 'error', 'Ingen ledig bil på dette tidspunktet'); end if;

  v_ref := 'w' || replace(gen_random_uuid()::text, '-', '');
  update public.tenants set booking_rules = jsonb_set(booking_rules, '{buggies,bookings}', coalesce(booking_rules -> 'buggies' -> 'bookings', '[]'::jsonb)
    || (jsonb_build_object('id', v_ref, 'cartNo', v_bil, 'date', p_dato, 'start', public.clubkey_kl(v_fra), 'end', public.clubkey_kl(v_til),
          'name', v_navn, 'phone', v_tlf, 'email', v_epost, 'status', 'confirmed', 'source', 'web', 'ts', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
        -- Merknaden viser det i klubbens egen liste.
        || case when v_flere then jsonb_build_object('hull', p_hull, 'note', p_hull || ' hull') else '{}'::jsonb end), true)
   where id = v_id;
  return public.clubkey_kvittering(v_id, 'golfbil', v_ref, 'Golfbil ' || v_bil || case when v_flere then ', ' || p_hull || ' hull' else '' end,
           (v_dag + make_interval(mins => v_fra)) at time zone 'Europe/Oslo', (v_dag + make_interval(mins => v_til)) at time zone 'Europe/Oslo',
           round(v.pris * 100)::integer);
end $$;

revoke all on function public.clubkey_golfbil_valg(jsonb), public.clubkey_golfbil_dag(jsonb, integer), public.clubkey_golfbil_ledige(jsonb, text, integer, integer, integer),
  public.clubkey_kl(integer), public.clubkey_golfbil_oppsett(text), public.public_clubkey_golfbil(text, text),
  public.public_clubkey_book_golfbil_hull(text, text, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.public_clubkey_golfbil(text, text), public.public_clubkey_book_golfbil_hull(text, text, text, integer, text, text, text) to anon, authenticated;

-- Bare testkundene får 9 hull nå. Leietid og pris er eksempler. Andre klubber velger selv i kundeportalen.
update public.tenants set booking_rules = jsonb_set(booking_rules, '{buggies,settings}', booking_rules -> 'buggies' -> 'settings' || '{"rentalHours9":2.5,"price9":250}'::jsonb)
 where slug in ('golf-test', 'haugaland-test') and booking_rules -> 'buggies' -> 'settings' is not null and not (booking_rules -> 'buggies' -> 'settings' ? 'price9');
