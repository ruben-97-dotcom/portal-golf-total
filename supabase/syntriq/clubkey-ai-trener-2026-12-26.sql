-- AI-treneren i Clubkey: én analyse, eller abonnement hver måned. Kjøres etter clubkey-butikk, clubkey-gebyr og clubkey-betaling.
--
-- Her står hva som er kjøpt og brukt, aldri hva som er analysert: ingen bilder, svar, tips eller navn. Tilgangen er nøkkelen
-- telefonen fikk ved kjøpet, som for bookinger. Analysen lages av portalen (portal-syntriq: api/_lib/ai-trener-handler.js),
-- og betalingen går gjennom clubkey-betaling, til klubbens egen Stripe-konto.
--
-- BARE TILLEGG for portalen: fire nye tabeller, nye funksjoner, én jobb og typen «ai» i clubkey_bestillinger. Alt er av til
-- klubben har golf_clubkey OG har åpnet AI-treneren. Stenger klubben, stopper nye kjøp, men det som er betalt, kan brukes.
-- Kan kjøres flere ganger.

alter table public.clubkey_bestillinger drop constraint if exists clubkey_bestillinger_type_check;
alter table public.clubkey_bestillinger add constraint clubkey_bestillinger_type_check check (type in ('tid', 'golfbil', 'kurs', 'baller', 'butikk', 'ai'));

create table if not exists public.clubkey_ai (
  tenant_id    uuid primary key references public.tenants(id) on delete cascade,
  apen         boolean not null default false,
  pris_ore     integer not null default 4900 check (pris_ore between 500 and 100000),        -- én analyse
  abo_pris_ore integer not null default 14900 check (abo_pris_ore between 500 and 200000),   -- per måned. Gjelder bare nye abonnementer.
  abo_antall   integer not null default 10 check (abo_antall between 1 and 100),             -- analyser per måned
  maks_dag     integer not null default 100 check (maks_dag between 1 and 1000),             -- for hele klubben, mot misbruk
  -- Slik underviser proen i klubben. Brukes av AI-treneren, vises ikke i appen.
  veiledning   text not null default '' check (length(veiledning) <= 6000),
  endret_av    uuid,
  endret_tid   timestamptz
);
create table if not exists public.clubkey_ai_abo (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  bestilling_id uuid not null unique references public.clubkey_bestillinger(id) on delete cascade,
  konto         text not null,
  live          boolean not null,
  belop_ore     integer not null check (belop_ore > 0),
  antall        integer not null check (antall > 0),
  gebyr_prosent numeric(5,2) not null default 0 check (gebyr_prosent between 0 and 50),
  okt           text unique,
  stripe_abo    text unique,
  status        text not null default 'venter' check (status in ('venter', 'aktiv', 'sagt_opp', 'feilet', 'avsluttet', 'avbrutt')),
  created_at    timestamptz not null default now(),
  sjekket       timestamptz
);
create index if not exists clubkey_ai_abo_tenant_idx on public.clubkey_ai_abo (tenant_id);
-- Hver betalte måned er en vanlig betaling, så den kommer i salgsboken, regnskapet og gebyret som alt annet.
create table if not exists public.clubkey_ai_perioder (
  betaling_id uuid primary key references public.clubkey_betalinger(id) on delete cascade,
  abo_id      uuid not null references public.clubkey_ai_abo(id) on delete cascade,
  fra         timestamptz not null,
  til         timestamptz not null check (til > fra)
);
create index if not exists clubkey_ai_perioder_abo_idx on public.clubkey_ai_perioder (abo_id, til desc);
create table if not exists public.clubkey_ai_bruk (
  id            uuid primary key,                 -- lages av telefonen, så et nytt forsøk ikke koster en analyse til
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  bestilling_id uuid not null references public.clubkey_bestillinger(id) on delete cascade,
  periode       uuid references public.clubkey_ai_perioder(betaling_id) on delete cascade,
  slag          text not null check (slag in ('jern', 'driver', 'wedge', 'chip', 'bunker', 'putt')),
  status        text not null default 'pagar' check (status in ('pagar', 'ferdig', 'feilet')),
  forsok        integer not null default 1,
  tokens_inn    integer not null default 0,
  tokens_ut     integer not null default 0,
  startet       timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index if not exists clubkey_ai_bruk_bestilling_idx on public.clubkey_ai_bruk (bestilling_id);
create index if not exists clubkey_ai_bruk_tenant_idx on public.clubkey_ai_bruk (tenant_id, created_at desc);

do $$ declare t text; begin
  foreach t in array array['clubkey_ai', 'clubkey_ai_abo', 'clubkey_ai_perioder', 'clubkey_ai_bruk'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Kjøpene som nøklene på telefonen hører til, i denne klubben.
create or replace function public.clubkey_ai_mine(p_tenant uuid, p_nokler jsonb)
returns setof public.clubkey_bestillinger language sql stable security definer set search_path = '' as $$
  select b.* from public.clubkey_bestillinger b
   where b.tenant_id = p_tenant and b.type = 'ai' and exists (select 1 from jsonb_array_elements(p_nokler) n
     where n ->> 'id' = b.id::text and b.nokkel_hash = encode(sha256(convert_to(coalesce(n ->> 'nokkel', ''), 'UTF8')), 'hex'));
$$;

-- Det som er betalt og ikke brukt. En analyse som ikke ble noe av, teller ikke. «pagar» i mer enn fem minutter er en som døde.
create or replace function public.clubkey_ai_rett(p_tenant uuid, p_nokler jsonb)
returns table (bestilling_id uuid, periode uuid, igjen integer, til timestamptz) language sql stable security definer set search_path = '' as $$
  with mine as (select * from public.clubkey_ai_mine(p_tenant, p_nokler)),
  brukt as (select u.bestilling_id, u.periode, count(*)::integer as n from public.clubkey_ai_bruk u
             where u.bestilling_id in (select id from mine) and (u.status = 'ferdig' or (u.status = 'pagar' and u.startet > now() - interval '5 minutes')) group by 1, 2),
  rett as (
    select m.id, null::uuid as periode, 1 as antall, null::timestamptz as til from mine m
     where (m.ref = 'venter:ai-en' and exists (select 1 from public.clubkey_betalinger p where p.bestilling_id = m.id and p.status = 'betalt'))
        or (m.ref = 'venter:ai-test' and not public.clubkey_stripe_live(p_tenant))
    union all
    select m.id, d.betaling_id, a.antall, d.til from mine m join public.clubkey_ai_abo a on a.bestilling_id = m.id
      join public.clubkey_ai_perioder d on d.abo_id = a.id join public.clubkey_betalinger p on p.id = d.betaling_id
     where d.til > now() and p.status = 'betalt')
  select r.id, r.periode, r.antall - coalesce(b.n, 0), r.til from rett r left join brukt b on b.bestilling_id = r.id and b.periode is not distinct from r.periode
   where r.antall > coalesce(b.n, 0);
$$;

-- Appen: priser, hva man har igjen, og abonnementet. Veiledningen fra proen sendes aldri ut.
create or replace function public.public_clubkey_ai(p_slug text, p_nokler jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v public.clubkey_ai%rowtype; v_konto boolean;
begin
  if v_id is null or jsonb_typeof(p_nokler) is distinct from 'array' or jsonb_array_length(p_nokler) > 100 then return jsonb_build_object('ok', false); end if;
  select * into v from public.clubkey_ai where tenant_id = v_id;
  v_konto := public.clubkey_stripe_konto(v_id) is not null;
  return jsonb_build_object('ok', true,
    'apen', coalesce(v.apen, false) and (v_konto or not public.clubkey_stripe_live(v_id)),
    'test', not v_konto and not public.clubkey_stripe_live(v_id),
    'pris_ore', v.pris_ore, 'abo_pris_ore', v.abo_pris_ore, 'abo_antall', v.abo_antall,
    'igjen', coalesce((select sum(r.igjen) from public.clubkey_ai_rett(v_id, p_nokler) r), 0),
    'abo', (select jsonb_build_object('id', m.id, 'status', a.status, 'pris_ore', a.belop_ore, 'antall', a.antall,
              'til', (select max(d.til) from public.clubkey_ai_perioder d where d.abo_id = a.id))
              from public.clubkey_ai_mine(v_id, p_nokler) m join public.clubkey_ai_abo a on a.bestilling_id = m.id
             where a.status in ('aktiv', 'sagt_opp', 'feilet') order by a.created_at desc limit 1));
end $$;

-- Demokunder uten Stripe: et kjøp uten penger, så testkunden kan prøves.
create or replace function public.public_clubkey_ai_testkjop(p_slug text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug);
begin
  if v_id is null or public.clubkey_stripe_live(v_id) or public.clubkey_stripe_konto(v_id) is not null or not exists (select 1 from public.clubkey_ai where tenant_id = v_id and apen) then
    return jsonb_build_object('ok', false, 'error', 'AI-treneren er ikke åpen');
  end if;
  if public.flomgrense_treff('clubkey-ai-test:' || v_id, 20, interval '1 hour') then return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Prøv igjen senere.'); end if;
  return public.clubkey_kvittering(v_id, 'ai', 'venter:ai-test', 'AI-trener, én analyse (test)', null, null, null);
end $$;

-- Serverfunksjonen: ett kjøp. Prisen er klubbens, og må være den kunden så.
create or replace function public.clubkey_ai_kjop(p_slug text, p_belop_ore integer, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v public.clubkey_ai%rowtype;
begin
  select * into v from public.clubkey_ai where tenant_id = v_id and apen;
  if not found or public.clubkey_stripe_konto(v_id) is null then return jsonb_build_object('ok', false, 'error', 'AI-treneren er ikke åpen'); end if;
  if p_belop_ore is distinct from v.pris_ore then return jsonb_build_object('ok', false, 'error', 'Prisen er endret. Last siden på nytt.'); end if;
  if public.flomgrense_treff('clubkey-ai-kjop:' || v_id || ':' || coalesce(p_ip, ''), 20, interval '1 hour') then return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Prøv igjen senere.'); end if;
  return public.clubkey_kvittering(v_id, 'ai', 'venter:ai-en', 'AI-trener, én analyse', null, null, v.pris_ore);
end $$;

create or replace function public.clubkey_ai_abo_hent(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('abo_id', a.id, 'konto', a.konto, 'belop_ore', a.belop_ore, 'antall', a.antall, 'gebyr_prosent', a.gebyr_prosent, 'okt', a.okt,
           'stripe_abo', a.stripe_abo, 'status', a.status, 'opprettet', extract(epoch from a.created_at)::bigint, 'klubb', t.name,
           'fort', coalesce((select jsonb_agg(p.betalingsref) from public.clubkey_ai_perioder d join public.clubkey_betalinger p on p.id = d.betaling_id where d.abo_id = a.id), '[]'))
    from public.clubkey_ai_abo a join public.tenants t on t.id = a.tenant_id where a.id = p_id;
$$;

create or replace function public.clubkey_ai_abo_start(p_slug text, p_nokler jsonb, p_belop_ore integer, p_live boolean, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v public.clubkey_ai%rowtype; v_konto text; v_b jsonb; v_abo uuid;
begin
  select * into v from public.clubkey_ai where tenant_id = v_id and apen;
  if not found or jsonb_typeof(p_nokler) is distinct from 'array' or jsonb_array_length(p_nokler) > 100 then return jsonb_build_object('ok', false, 'error', 'AI-treneren er ikke åpen'); end if;
  v_konto := public.clubkey_stripe_konto(v_id);
  if v_konto is null or p_live is distinct from public.clubkey_stripe_live(v_id) then return jsonb_build_object('ok', false, 'error', 'Klubben tar ikke betalt i appen ennå'); end if;
  if p_belop_ore is distinct from v.abo_pris_ore then return jsonb_build_object('ok', false, 'error', 'Prisen er endret. Last siden på nytt.'); end if;
  if exists (select 1 from public.clubkey_ai_mine(v_id, p_nokler) m join public.clubkey_ai_abo a on a.bestilling_id = m.id where a.status in ('aktiv', 'sagt_opp', 'feilet')) then
    return jsonb_build_object('ok', false, 'error', 'Du har allerede et abonnement');
  end if;
  if public.flomgrense_treff('clubkey-ai-kjop:' || v_id || ':' || coalesce(p_ip, ''), 20, interval '1 hour') then return jsonb_build_object('ok', false, 'error', 'For mange forsøk. Prøv igjen senere.'); end if;
  v_b := public.clubkey_kvittering(v_id, 'ai', 'venter:ai-abo', 'AI-trener, abonnement', null, null, null);
  insert into public.clubkey_ai_abo (tenant_id, bestilling_id, konto, live, belop_ore, antall, gebyr_prosent)
  values (v_id, (v_b ->> 'id')::uuid, v_konto, p_live, v.abo_pris_ore, v.abo_antall, round(public.clubkey_gebyr_regn(v_id, v.abo_pris_ore) * 100.0 / v.abo_pris_ore, 2)) returning id into v_abo;
  return v_b || public.clubkey_ai_abo_hent(v_abo);
end $$;

create or replace function public.clubkey_ai_abo_okt(p_id uuid, p_okt text)
returns void language sql security definer set search_path = '' as $$
  update public.clubkey_ai_abo set okt = p_okt where id = p_id and okt is null and status = 'venter';
$$;

-- Det Stripe sier om abonnementet. Et som er slutt, begynner aldri igjen.
create or replace function public.clubkey_ai_abo_status(p_id uuid, p_stripe_abo text, p_status text)
returns void language sql security definer set search_path = '' as $$
  update public.clubkey_ai_abo set stripe_abo = coalesce(stripe_abo, p_stripe_abo), status = p_status, sjekket = now()
   where id = p_id and status not in ('avsluttet', 'avbrutt') and (stripe_abo is null or p_stripe_abo is null or stripe_abo = p_stripe_abo);
$$;

-- En betalt måned. Trygg å kalle flere ganger med den samme betalingen.
create or replace function public.clubkey_ai_abo_betalt(p_id uuid, p_belop_ore integer, p_betalingsref text, p_gebyr_ore integer, p_fra timestamptz, p_til timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v_a public.clubkey_ai_abo%rowtype; v_b uuid; v_p uuid;
begin
  select * into v_a from public.clubkey_ai_abo where id = p_id for update;
  if not found or coalesce(p_betalingsref, '') = '' or coalesce(p_belop_ore, 0) <= 0 then raise exception 'ugyldig betaling' using errcode = '22023'; end if;
  if exists (select 1 from public.clubkey_betalinger where konto = v_a.konto and betalingsref = p_betalingsref) then return; end if;
  v_b := (public.clubkey_kvittering(v_a.tenant_id, 'ai', 'venter:ai-periode', 'AI-trener, abonnement', p_fra, p_til, p_belop_ore) ->> 'id')::uuid;
  insert into public.clubkey_betalinger (tenant_id, bestilling_id, konto, live, belop_ore, gebyr_ore, status, betalingsref, betalt_tid)
  values (v_a.tenant_id, v_b, v_a.konto, v_a.live, p_belop_ore, coalesce(p_gebyr_ore, 0), 'betalt', p_betalingsref, now()) returning id into v_p;
  insert into public.clubkey_ai_perioder (betaling_id, abo_id, fra, til) values (v_p, p_id, p_fra, p_til);
end $$;

-- Gjelder betalingen en måned i et abonnement? Da gir vi gebyret tilbake når klubben refunderer.
create or replace function public.clubkey_ai_er_maaned(p_konto text, p_betalingsref text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clubkey_betalinger p join public.clubkey_ai_perioder d on d.betaling_id = p.id where p.konto = p_konto and p.betalingsref = p_betalingsref);
$$;

-- Abonnementene på telefonen, så de kan sjekkes når man åpner siden, og ett av dem når det skal sies opp.
create or replace function public.clubkey_ai_abo_mine(p_slug text, p_nokler jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.clubkey_ai_abo_hent(a.id)), '[]') from public.clubkey_klubb_id(p_slug) k(id), public.clubkey_ai_mine(k.id, p_nokler) m
    join public.clubkey_ai_abo a on a.bestilling_id = m.id where a.status not in ('avsluttet', 'avbrutt');
$$;

-- Jobben: nye måneder og oppsigelser, også når kunden aldri åpner appen. Hvert abonnement sjekkes når måneden er ute, ellers én gang i døgnet.
create or replace function public.clubkey_ai_abo_forfalt(p_live boolean)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select a.id from public.clubkey_ai_abo a
   where (p_live is null or a.live = p_live) and a.okt is not null and coalesce(a.sjekket, '-infinity') < now() - interval '14 minutes'
     and ((a.status = 'venter' and a.created_at < now() - interval '30 minutes')
       or (a.status in ('aktiv', 'sagt_opp', 'feilet') and (a.sjekket < now() - interval '1 day'
           or (select max(d.til) from public.clubkey_ai_perioder d where d.abo_id = a.id) between now() - interval '2 days' and now())));
$$;
create or replace function public.clubkey_ai_abo_sjekk(p_live boolean)
returns jsonb language sql security definer set search_path = '' as $$
  with v as (select id from public.clubkey_ai_abo where id in (select public.clubkey_ai_abo_forfalt(p_live)) order by sjekket nulls first limit 20 for update skip locked),
  u as (update public.clubkey_ai_abo a set sjekket = now() from v where a.id = v.id returning a.id)
  select coalesce(jsonb_agg(public.clubkey_ai_abo_hent(id)), '[]') from u;
$$;

-- Portalen: setter av en analyse før AI-en spørres, så to samtidige aldri bruker den samme.
create or replace function public.clubkey_ai_reserver(p_slug text, p_nokler jsonb, p_id uuid, p_slag text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.clubkey_klubb_id(p_slug); v public.clubkey_ai%rowtype; u public.clubkey_ai_bruk%rowtype; r record; v_svar jsonb;
begin
  if v_id is null or p_id is null or jsonb_typeof(p_nokler) is distinct from 'array' or jsonb_array_length(p_nokler) > 100 then return jsonb_build_object('ok', false, 'feil', 'ugyldig'); end if;
  perform pg_advisory_xact_lock(hashtextextended('clubkey_ai:' || v_id, 0));
  select * into v from public.clubkey_ai where tenant_id = v_id;
  if not found then return jsonb_build_object('ok', false, 'feil', 'ingen'); end if;
  v_svar := jsonb_build_object('ok', true, 'klubb_id', v_id, 'klubb', (select name from public.tenants where id = v_id), 'veiledning', v.veiledning);
  if (select coalesce(sum(forsok), 0) from public.clubkey_ai_bruk where tenant_id = v_id and created_at > now() - interval '1 day') >= v.maks_dag then
    return jsonb_build_object('ok', false, 'feil', 'fullt');
  end if;

  -- Samme analyse en gang til, fordi svaret aldri kom frem til telefonen.
  select * into u from public.clubkey_ai_bruk where id = p_id;
  if found then
    if u.tenant_id <> v_id or u.bestilling_id not in (select id from public.clubkey_ai_mine(v_id, p_nokler)) then return jsonb_build_object('ok', false, 'feil', 'ugyldig'); end if;
    if u.status = 'pagar' and u.startet > now() - interval '70 seconds' then return jsonb_build_object('ok', false, 'feil', 'pagar'); end if;
    if u.forsok >= 3 or u.created_at < now() - interval '1 hour' then return jsonb_build_object('ok', false, 'feil', 'forsok'); end if;
    -- Ble den ikke noe av, kan retten være brukt på en annen i mellomtiden.
    if u.status = 'feilet' and not exists (select 1 from public.clubkey_ai_rett(v_id, p_nokler) x where x.bestilling_id = u.bestilling_id and x.periode is not distinct from u.periode) then
      return jsonb_build_object('ok', false, 'feil', 'ingen');
    end if;
    update public.clubkey_ai_bruk set status = 'pagar', forsok = forsok + 1, startet = now() where id = p_id;
    return v_svar;
  end if;

  -- Abonnementet først: det går ut, det gjør ikke en enkelt analyse.
  select * into r from public.clubkey_ai_rett(v_id, p_nokler) order by til nulls last limit 1;
  if not found then return jsonb_build_object('ok', false, 'feil', 'ingen'); end if;
  if (select count(*) from public.clubkey_ai_bruk where bestilling_id = r.bestilling_id and status = 'feilet' and created_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'feil', 'forsok');
  end if;
  insert into public.clubkey_ai_bruk (id, tenant_id, bestilling_id, periode, slag) values (p_id, v_id, r.bestilling_id, r.periode, p_slag);
  return v_svar;
end $$;

-- p_ok false: bildene kunne ikke vurderes, eller AI-en svarte ikke. Da er analysen ikke brukt.
create or replace function public.clubkey_ai_ferdig(p_id uuid, p_ok boolean, p_inn integer, p_ut integer)
returns void language sql security definer set search_path = '' as $$
  update public.clubkey_ai_bruk set status = case when p_ok then 'ferdig' else 'feilet' end, tokens_inn = tokens_inn + coalesce(p_inn, 0), tokens_ut = tokens_ut + coalesce(p_ut, 0)
   where id = p_id and status = 'pagar';
$$;

do $$ declare f text; begin
  foreach f in array array['clubkey_ai_mine(uuid, jsonb)', 'clubkey_ai_rett(uuid, jsonb)', 'clubkey_ai_kjop(text, integer, text)', 'clubkey_ai_abo_hent(uuid)',
    'clubkey_ai_abo_start(text, jsonb, integer, boolean, text)', 'clubkey_ai_abo_okt(uuid, text)', 'clubkey_ai_abo_status(uuid, text, text)',
    'clubkey_ai_abo_betalt(uuid, integer, text, integer, timestamptz, timestamptz)', 'clubkey_ai_er_maaned(text, text)', 'clubkey_ai_abo_mine(text, jsonb)', 'clubkey_ai_abo_forfalt(boolean)', 'clubkey_ai_abo_sjekk(boolean)',
    'clubkey_ai_reserver(text, jsonb, uuid, text)', 'clubkey_ai_ferdig(uuid, boolean, integer, integer)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
  revoke all on function public.public_clubkey_ai(text, jsonb), public.public_clubkey_ai_testkjop(text) from public;
  grant execute on function public.public_clubkey_ai(text, jsonb), public.public_clubkey_ai_testkjop(text) to anon, authenticated;
end $$;

-- Ber serverfunksjonen spørre Stripe om abonnementene, bare når noen skal sjekkes. Kallet gir ingenting tilbake.
do $do$
begin
  if to_regclass('cron.job') is null then return; end if;
  perform cron.schedule('clubkey-ai-abonnement', '7,22,37,52 * * * *', $cmd$
    select net.http_post(url := 'https://mwbhevrybjlhzgsyrrwy.supabase.co/functions/v1/clubkey-betaling', body := '{"action":"abonnementer"}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 55000)
     where exists (select 1 from public.clubkey_ai_abo_forfalt(null));
  $cmd$);
end $do$;
