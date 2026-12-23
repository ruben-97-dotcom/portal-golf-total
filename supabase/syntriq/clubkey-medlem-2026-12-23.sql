-- Medlemskap i Clubkey: personen sier hen er medlem, og KLUBBEN bekrefter det. Bare bekreftede medlemmer får medlemspris.
--
-- Kjøres ETTER clubkey-konto-2026-12-22.sql (kjøres den på nytt, må denne også det: profilen og klubbvalget byttes ut her).
-- Klubbens side av saken (medlemslisten og svarene) står i db/golf-medlemmer-2026-12-23.sql i portal-syntriq.
--
-- En klubb ser bare dem som selv har valgt akkurat den klubben, og bare navn og e-post. Kontoens id gis aldri ut, så to
-- klubber kan ikke finne ut at de har samme person. Tar man bort klubben eller sletter kontoen, er forespørselen borte.
-- SafeGolf-posisjoner har INGENTING med denne filen å gjøre, og skal aldri få det. Kan kjøres flere ganger.

begin;

create table if not exists public.clubkey_medlemskap (
  id uuid primary key default gen_random_uuid(),
  konto_id uuid not null references public.clubkey_kontoer(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  status text not null default 'venter' check (status in ('venter', 'bekreftet', 'avslatt')),
  opprettet timestamptz not null default now(),
  avgjort timestamptz,
  avgjort_av uuid,
  unique (konto_id, tenant_id)
);
create index if not exists clubkey_medlemskap_tenant_idx on public.clubkey_medlemskap (tenant_id, status);
alter table public.clubkey_medlemskap enable row level security;
revoke all on public.clubkey_medlemskap from public, anon, authenticated;

create or replace function public.clubkey_konto_profil(p_konto uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('navn', k.navn, 'epost', k.epost, 'klubber', k.klubber,
    'leverandor', (select i.leverandor from public.clubkey_konto_identiteter i where i.konto_id = k.id limit 1),
    'medlemskap', coalesce((select jsonb_agg(jsonb_build_object('klubb', t.slug, 'status', m.status) order by t.slug)
      from public.clubkey_medlemskap m join public.tenants t on t.id = m.tenant_id
     where m.konto_id = k.id and public.clubkey_klubb_id(t.slug) is not null), '[]'::jsonb))
    from public.clubkey_kontoer k where k.id = p_konto;
$$;

-- p_klubber er navnene i Clubkey, p_portal de samme klubbene med portalens navn (bare dem som er koblet til).
-- Hver koblet klubb får en forespørsel. Et svar klubben alt har gitt, røres ikke.
drop function if exists public.clubkey_konto_klubber(text, text[]);
create or replace function public.clubkey_konto_klubber(p_token_hash text, p_klubber text[], p_portal text[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash); v_portal text[] := coalesce(p_portal, '{}');
begin
  if v_konto is null then return null; end if;
  if p_klubber is null or cardinality(p_klubber) > 20 or cardinality(v_portal) > 20
     or exists (select 1 from unnest(p_klubber || v_portal) k where k is null or k !~ '^[a-z0-9-]{1,60}$') then
    raise exception 'ugyldige klubber';
  end if;
  update public.clubkey_kontoer set klubber = array(select distinct k from unnest(p_klubber) k order by k) where id = v_konto;
  if p_portal is not null then
    delete from public.clubkey_medlemskap m using public.tenants t where m.konto_id = v_konto and t.id = m.tenant_id and t.slug <> all (v_portal);
    insert into public.clubkey_medlemskap (konto_id, tenant_id)
    select v_konto, x.id from (select distinct public.clubkey_klubb_id(k) id from unnest(v_portal) k) x where x.id is not null
    on conflict (konto_id, tenant_id) do nothing;
  end if;
  return public.clubkey_konto_profil(v_konto);
end $$;

-- Er den som eier økten, bekreftet medlem i akkurat denne klubben? Avgjør medlemsprisen i butikken.
create or replace function public.clubkey_konto_medlem(p_token_hash text, p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clubkey_konto_okter o join public.clubkey_medlemskap m on m.konto_id = o.konto_id
    where o.token_hash = p_token_hash and o.sist_brukt > now() - interval '180 days' and m.tenant_id = p_tenant and m.status = 'bekreftet');
$$;

do $$
declare f text;
begin
  foreach f in array array['clubkey_konto_profil(uuid)', 'clubkey_konto_klubber(text, text[], text[])', 'clubkey_konto_medlem(text, uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

commit;
