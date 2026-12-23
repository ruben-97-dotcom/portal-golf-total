-- Gebyret til Syntriq per betaling i Clubkey. Bygger på clubkey-betaling-2026-12-22.sql og portalens golf-okonomi-*.sql.
--
-- Én sats per klubb: en prosent, et fast beløp eller begge deler. 0 til Syntriq setter noe annet i admin-portalen
-- (admin_clubkey_gebyr_sett). Klubben ser satsen, men kan ikke endre den (golf_gebyr). Gebyret regnes ut når betalingen
-- starter og låses på den, så en ny sats aldri gjelder bakover. Stripe trekker det fra klubbens beløp (application_fee_amount),
-- kunden betaler det samme som før. Blir betalingen refundert, får klubben hele gebyret tilbake.
--
-- Stripe sitt eget gebyr hentes fra Stripe for hver betaling (clubkey_gebyr_mangler, hvert kvarter), så regnskapet får det eksakte beløpet.
--
-- BARE TILLEGG: én ny tabell, tre nye kolonner, nye funksjoner, én jobb, og nye versjoner av clubkey_betaling_start og _hent.
-- Kan kjøres flere ganger.

-- Historikken er satsen: den siste raden gjelder. Rader endres aldri.
create table if not exists public.clubkey_gebyr (
  id bigint generated always as identity primary key,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  prosent numeric(4,2) not null check (prosent between 0 and 10),
  fast_ore integer not null check (fast_ore between 0 and 2000),
  satt_tid timestamptz not null default now(),
  satt_av uuid
);
create index if not exists clubkey_gebyr_siste on public.clubkey_gebyr (tenant_id, id desc);
alter table public.clubkey_gebyr enable row level security;
revoke all on public.clubkey_gebyr from public, anon, authenticated;

alter table public.clubkey_betalinger add column if not exists gebyr_ore integer not null default 0 check (gebyr_ore >= 0 and (gebyr_ore = 0 or gebyr_ore < belop_ore));
alter table public.clubkey_betalinger add column if not exists stripe_gebyr_ore integer check (stripe_gebyr_ore >= 0);   -- tom = ikke hentet ennå
alter table public.clubkey_betalinger add column if not exists stripe_gebyr_sjekket timestamptz;

-- Betalingene der Stripe-gebyret mangler. Hver betaling gis ut høyst hvert tiende minutt, så kallet ikke kan misbrukes.
create or replace function public.clubkey_gebyr_mangler(p_live boolean)
returns jsonb language sql security definer set search_path = '' as $$
  with v as (select id from public.clubkey_betalinger where betalt_tid is not null and betalingsref is not null and stripe_gebyr_ore is null and live = p_live
               and (stripe_gebyr_sjekket is null or stripe_gebyr_sjekket < now() - interval '10 minutes') order by stripe_gebyr_sjekket nulls first, betalt_tid limit 20 for update skip locked),
  u as (update public.clubkey_betalinger b set stripe_gebyr_sjekket = now() from v where b.id = v.id returning b.id, b.konto, b.betalingsref)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'konto', konto, 'betalingsref', betalingsref)), '[]'::jsonb) from u;
$$;
create or replace function public.clubkey_stripe_gebyr(p_id uuid, p_ore integer)
returns void language sql security definer set search_path = '' as $$
  update public.clubkey_betalinger set stripe_gebyr_ore = p_ore where id = p_id and stripe_gebyr_ore is null and betalt_tid is not null;
$$;

-- Aldri mer enn halvparten av kjøpet, så et fast gebyr ikke spiser opp små beløp. Stripe krever også mindre enn hele beløpet.
create or replace function public.clubkey_gebyr_regn(p_tenant uuid, p_belop_ore integer)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select least(round(p_belop_ore * g.prosent / 100)::integer + g.fast_ore, p_belop_ore / 2)
                     from public.clubkey_gebyr g where g.tenant_id = p_tenant order by g.id desc limit 1), 0);
$$;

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
  insert into public.clubkey_betalinger (tenant_id, bestilling_id, konto, live, belop_ore, gebyr_ore)
  values (v_id, v_b.id, v_konto, p_live, v_b.belop_ore, public.clubkey_gebyr_regn(v_id, v_b.belop_ore)) returning * into v_p;
  return jsonb_build_object('ok', true, 'ny', true) || public.clubkey_betaling_hent(v_p.id);
end $$;

create or replace function public.clubkey_betaling_hent(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('betaling_id', p.id, 'bestilling_id', p.bestilling_id, 'status', p.status, 'konto', p.konto, 'live', p.live,
           'belop_ore', p.belop_ore, 'gebyr_ore', p.gebyr_ore, 'okt', p.okt, 'betalingsref', p.betalingsref, 'opprettet', extract(epoch from p.created_at)::bigint,
           'tittel', b.tittel, 'klubb', t.name)
    from public.clubkey_betalinger p
    join public.clubkey_bestillinger b on b.id = p.bestilling_id
    join public.tenants t on t.id = p.tenant_id
   where p.id = p_id;
$$;

-- Omsetning og gebyr per måned (norsk tid). En refusjon trekkes fra i måneden den ble gjort, som i salgsboken.
create or replace function public.clubkey_gebyr_maaneder(p_tenant uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('maaned', m, 'antall', antall, 'omsetning_ore', oms, 'gebyr_ore', geb) order by m desc), '[]'::jsonb) from (
    select to_char(x.tid at time zone 'Europe/Oslo', 'YYYY-MM') as m, count(*) filter (where x.f = 1) as antall, sum(x.f * p.belop_ore) as oms, sum(x.f * p.gebyr_ore) as geb
      from public.clubkey_betalinger p cross join lateral (values (p.betalt_tid, 1), (p.refundert_tid, -1)) x(tid, f)
     where p.tenant_id = p_tenant and p.betalt_tid is not null and x.tid is not null and p.live = public.clubkey_stripe_live(p_tenant)
     group by 1) s;
$$;

-- Kundeportalen: klubben ser sin egen sats og hva den har betalt. Samme tilgang som Økonomi.
create or replace function public.golf_gebyr(p_tenant_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.golf_okonomi_sjekk(p_tenant_id);
  return coalesce((select jsonb_build_object('prosent', g.prosent, 'fast_ore', g.fast_ore, 'siden', g.satt_tid) from public.clubkey_gebyr g
                    where g.tenant_id = p_tenant_id order by g.id desc limit 1), jsonb_build_object('prosent', 0, 'fast_ore', 0, 'siden', null))
    || jsonb_build_object('maaneder', public.clubkey_gebyr_maaneder(p_tenant_id));
end $$;

-- Admin-portalen, bare Syntriq (med totrinnsinnlogging, se is_syntriq_super).
create or replace function public.admin_clubkey_gebyr()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_syntriq_super(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'navn', t.name, 'slug', t.slug, 'test', not public.clubkey_stripe_live(t.id),
      'modul', public.golf_modul_paa(t.id, 'clubkey'), 'stripe', public.clubkey_stripe_konto(t.id) is not null,
      'prosent', coalesce(g.prosent, 0), 'fast_ore', coalesce(g.fast_ore, 0), 'maaneder', public.clubkey_gebyr_maaneder(t.id),
      'historikk', coalesce((select jsonb_agg(jsonb_build_object('prosent', h.prosent, 'fast_ore', h.fast_ore, 'tid', h.satt_tid,
          'av', (select u.email from auth.users u where u.id = h.satt_av)) order by h.id desc) from public.clubkey_gebyr h where h.tenant_id = t.id), '[]'::jsonb)) order by t.name)
    from public.tenants t
    left join lateral (select * from public.clubkey_gebyr x where x.tenant_id = t.id order by x.id desc limit 1) g on true
   where public.golf_modul_paa(t.id, 'clubkey') or g.id is not null or exists (select 1 from public.clubkey_betalinger p where p.tenant_id = t.id)), '[]'::jsonb);
end $$;

create or replace function public.admin_clubkey_gebyr_sett(p_tenant_id uuid, p_prosent numeric, p_fast_ore integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_sist public.clubkey_gebyr%rowtype;
begin
  if not public.is_syntriq_super(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_prosent is null or p_fast_ore is null or p_prosent not between 0 and 10 or p_fast_ore not between 0 and 2000 or p_prosent <> round(p_prosent, 2) then
    raise exception 'Prosenten må være mellom 0 og 10, og det faste beløpet mellom 0 og 20 kr.' using errcode = '22023';
  end if;
  if not public.golf_modul_paa(p_tenant_id, 'clubkey') then raise exception 'Slå på Clubkey-appen for klubben først.' using errcode = '22023'; end if;
  -- Én om gangen per klubb, så to som lagrer samtidig ikke fører den samme satsen to ganger.
  perform pg_advisory_xact_lock(hashtextextended('clubkey_gebyr:' || p_tenant_id, 0));
  select * into v_sist from public.clubkey_gebyr where tenant_id = p_tenant_id order by id desc limit 1;
  if coalesce(v_sist.prosent, 0) = p_prosent and coalesce(v_sist.fast_ore, 0) = p_fast_ore then return; end if;
  insert into public.clubkey_gebyr (tenant_id, prosent, fast_ore, satt_av) values (p_tenant_id, p_prosent, p_fast_ore, auth.uid());
end $$;

revoke all on function public.clubkey_gebyr_mangler(boolean), public.clubkey_stripe_gebyr(uuid, integer), public.clubkey_gebyr_regn(uuid, integer), public.clubkey_gebyr_maaneder(uuid), public.golf_gebyr(uuid),
  public.admin_clubkey_gebyr(), public.admin_clubkey_gebyr_sett(uuid, numeric, integer),
  public.clubkey_betaling_start(text, uuid, text, boolean), public.clubkey_betaling_hent(uuid) from public, anon, authenticated;
grant execute on function public.clubkey_gebyr_mangler(boolean), public.clubkey_stripe_gebyr(uuid, integer), public.clubkey_betaling_start(text, uuid, text, boolean), public.clubkey_betaling_hent(uuid) to service_role;
grant execute on function public.golf_gebyr(uuid), public.admin_clubkey_gebyr(), public.admin_clubkey_gebyr_sett(uuid, numeric, integer) to authenticated;

-- Ber serverfunksjonen hente gebyrene, bare når noen mangler. Kallet trenger ingen hemmelighet: det gir ingenting tilbake og velger ingenting selv.
do $do$
begin
  if to_regclass('cron.job') is null then return; end if;
  perform cron.schedule('clubkey-stripe-gebyr', '*/15 * * * *', $cmd$
    select net.http_post(url := 'https://mwbhevrybjlhzgsyrrwy.supabase.co/functions/v1/clubkey-betaling', body := '{"action":"gebyrer"}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 55000)
     where exists (select 1 from public.clubkey_betalinger where betalt_tid is not null and betalingsref is not null and stripe_gebyr_ore is null);
  $cmd$);
end $do$;
