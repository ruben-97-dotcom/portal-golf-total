-- AI-treneren selges av Clubkey, ikke av klubben. Kjøres etter clubkey-ai-trener og golf-ai-trener (portal-syntriq).
--
-- Clubkey blir sin egen kunde i portalen («clubkey»). Kjøpene, abonnementene, salgsboken og Stripe-kontoen hører til den, uansett hvilken
-- klubb medlemmet er i, og appen spør bare den. Pris, åpning og veiledning settes av Syntriq i admin-portalen (Økonomi → AI-trener).
-- Klubbene mister funksjonene golf_ai_hent og golf_ai_lagre, og rører ellers ingenting av sitt.
-- Kunden er i «demo» (bare testpenger) til Syntriq selv setter den i drift. Kan kjøres flere ganger.
begin;
create temp table foer on commit drop as select id, md5(to_jsonb(t)::text) h from public.tenants t;

insert into public.tenants (slug, name, business, plan, initial, color, status, stage, module_overrides)
select 'clubkey', 'Clubkey', 'golf', 'starter', 'C', '#0f3a2b', 'healthy', 'demo', '{"portal":true,"golf_clubkey":true}'::jsonb
 where not exists (select 1 from public.tenants where slug = 'clubkey');
insert into public.golf_mva (tenant_id, satser, registrert) select id, '{"aitrener":25}', true from public.tenants where slug = 'clubkey' on conflict (tenant_id) do nothing;

-- Ingen klubb selger AI-treneren selv.
delete from public.clubkey_ai a using public.tenants t where t.id = a.tenant_id and t.slug <> 'clubkey';
insert into public.clubkey_ai (tenant_id) select id from public.tenants where slug = 'clubkey' on conflict (tenant_id) do nothing;
drop function if exists public.golf_ai_hent(uuid);
drop function if exists public.golf_ai_lagre(uuid, jsonb);

-- Admin-portalen. Viser aldri hvem som har brukt den, eller hva de fikk til svar.
create or replace function public.admin_clubkey_ai()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid; v public.clubkey_ai%rowtype;
begin
  if not public.is_syntriq_super(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_id from public.tenants where slug = 'clubkey';
  select * into v from public.clubkey_ai where tenant_id = v_id;
  return jsonb_build_object('id', v_id, 'apen', v.apen, 'pris_ore', v.pris_ore, 'abo_pris_ore', v.abo_pris_ore, 'abo_antall', v.abo_antall, 'maks_dag', v.maks_dag, 'veiledning', v.veiledning,
    'test', not public.clubkey_stripe_live(v_id), 'stripe', public.clubkey_stripe_konto(v_id) is not null,
    'abonnementer', (select count(*) from public.clubkey_ai_abo where tenant_id = v_id and status in ('aktiv', 'sagt_opp')),
    'bruk', coalesce((select jsonb_object_agg(slag, n) from (select slag, count(*) n from public.clubkey_ai_bruk where tenant_id = v_id and status = 'ferdig' and created_at > now() - interval '30 days' group by 1) x), '{}'),
    'tokens', (select jsonb_build_object('inn', coalesce(sum(tokens_inn), 0), 'ut', coalesce(sum(tokens_ut), 0)) from public.clubkey_ai_bruk where tenant_id = v_id and created_at > now() - interval '30 days'),
    'maaneder', public.clubkey_gebyr_maaneder(v_id));
end $$;

create or replace function public.admin_clubkey_ai_sett(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_syntriq_super(auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
  -- Grensene står på tabellen, og et felt som mangler, stopper lagringen.
  update public.clubkey_ai a set apen = (p ->> 'apen')::boolean, pris_ore = (p ->> 'pris_ore')::integer, abo_pris_ore = (p ->> 'abo_pris_ore')::integer,
    abo_antall = (p ->> 'abo_antall')::integer, maks_dag = (p ->> 'maks_dag')::integer, veiledning = btrim(p ->> 'veiledning'), endret_av = auth.uid(), endret_tid = now()
    from public.tenants t where t.id = a.tenant_id and t.slug = 'clubkey';
end $$;
revoke all on function public.admin_clubkey_ai(), public.admin_clubkey_ai_sett(jsonb) from public, anon, authenticated;
grant execute on function public.admin_clubkey_ai(), public.admin_clubkey_ai_sett(jsonb) to authenticated;

do $$ begin
  if exists (select 1 from foer f left join public.tenants t on t.id = f.id where t.id is null or md5(to_jsonb(t)::text) <> f.h) then
    raise exception 'en annen kunde ble endret';
  end if;
end $$;
commit;
