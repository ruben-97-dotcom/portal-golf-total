-- Test av clubkey-gebyr i en TOM lokal database (aldri mot portalen). To klubber, a og b, begge demokunder med Clubkey og Stripe.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
create function pg_temp.nektes(navn text, q text, kode text) returns void language plpgsql as $$
begin begin execute q; exception when others then if sqlstate = kode then raise notice 'ok: %', navn; return; end if; raise exception 'FEIL: % (%)', navn, sqlerrm; end; raise exception 'FEIL: % gikk gjennom', navn; end $$;
create function pg_temp.som(p uuid) returns void language sql as $$ select set_config('request.uid', coalesce(p::text, ''), false) $$;
select id a from tenants where slug='golf-test' \gset
insert into tenants(slug,name,business,stage,module_overrides,booking_rules) select 'klubb-b','Klubb B','golf','demo',module_overrides,booking_rules from tenants where slug='golf-test' returning id b \gset
insert into tenants(slug,name,business,stage,module_overrides) values('uten','Uten','golf','production','{}') returning id u \gset
insert into stripe_tilkoblinger(tenant_id,live,konto,klar) values(:'a',false,'acct_A',true),(:'b',false,'acct_B',true) on conflict do nothing;
\set super '99999999-0000-4000-8000-000000000001'
\set vanlig '99999999-0000-4000-8000-000000000002'
insert into auth.users(id,email) values(:'super','x@syntriq.no'),(:'vanlig','v@klubb.no') on conflict do nothing;
create or replace function is_syntriq_super(uid uuid) returns boolean language sql stable as $$ select coalesce(uid = '99999999-0000-4000-8000-000000000001', false) $$;
create or replace function tenant_can(p_tenant_id uuid, p_modul text, p_krav text) returns boolean language sql stable as $$ select coalesce(auth.uid() = '99999999-0000-4000-8000-000000000002' and p_tenant_id = (select id from public.tenants where slug='klubb-b'), false) $$;

select pg_temp.som(null);
select pg_temp.sjekk('uten sats er gebyret 0', clubkey_gebyr_regn(:'a', 25000) = 0);
select pg_temp.nektes('utlogget kan ikke sette', format('select admin_clubkey_gebyr_sett(%L,1,0)', :'a'), '42501');
select pg_temp.som(:'vanlig');
select pg_temp.nektes('klubben kan ikke sette sin egen sats', format('select admin_clubkey_gebyr_sett(%L,0,0)', :'b'), '42501');
select pg_temp.nektes('klubben ser ikke oversikten', 'select admin_clubkey_gebyr()', '42501');
select pg_temp.som(:'super');
select admin_clubkey_gebyr_sett(:'a', 1.5, 100);
select admin_clubkey_gebyr_sett(:'a', 1.5, 100);
select pg_temp.sjekk('samme sats føres én gang', (select count(*) from clubkey_gebyr where tenant_id=:'a') = 1);
select pg_temp.sjekk('prosent og fast beløp', clubkey_gebyr_regn(:'a', 25000) = 475);
select pg_temp.sjekk('høyst halvparten av små beløp', clubkey_gebyr_regn(:'a', 150) = 75);
select pg_temp.sjekk('b er urørt', clubkey_gebyr_regn(:'b', 25000) = 0);
select pg_temp.nektes('over 10 % avvises', format('select admin_clubkey_gebyr_sett(%L,10.5,0)', :'a'), '22023');
select pg_temp.nektes('negativt avvises', format('select admin_clubkey_gebyr_sett(%L,1,-1)', :'a'), '22023');
select pg_temp.nektes('for mange desimaler avvises', format('select admin_clubkey_gebyr_sett(%L,1.255,0)', :'a'), '22023');
select pg_temp.nektes('klubb uten Clubkey avvises', format('select admin_clubkey_gebyr_sett(%L,1,0)', :'u'), '22023');

insert into clubkey_bestillinger(tenant_id,type,ref,tittel,belop_ore,nokkel_hash) values(:'a','kurs','x1','Test',25000,encode(sha256('n1'),'hex')) returning id o1 \gset
insert into clubkey_bestillinger(tenant_id,type,ref,tittel,belop_ore,nokkel_hash) values(:'b','kurs','x2','Test',25000,encode(sha256('n2'),'hex')) returning id o2 \gset
select clubkey_betaling_start('golf-test',:'o1','n1',false) p1 \gset
select clubkey_betaling_start('klubb-b',:'o2','n2',false) p2 \gset
select pg_temp.sjekk('gebyret følger betalingen til a, ikke b', (:'p1'::jsonb->>'gebyr_ore')='475' and (:'p2'::jsonb->>'gebyr_ore')='0' and (:'p1'::jsonb->>'belop_ore')='25000');
select admin_clubkey_gebyr_sett(:'a', 5, 0);
select pg_temp.sjekk('ny sats gjelder ikke bakover', clubkey_betaling_hent((:'p1'::jsonb->>'betaling_id')::uuid)->>'gebyr_ore'='475');
update clubkey_betalinger set status='betalt', betalt_tid=now(), betalingsref='pi1' where bestilling_id in (:'o1',:'o2');
select pg_temp.sjekk('omsetning og gebyr denne måneden', (select (k->'maaneder'->0->>'gebyr_ore')||'/'||(k->'maaneder'->0->>'omsetning_ore')||'/'||(k->>'prosent') from jsonb_array_elements(admin_clubkey_gebyr()) k where k->>'id'=:'a')='475/25000/5.00');
select pg_temp.sjekk('historikken viser begge satsene', (select jsonb_array_length(k->'historikk') from jsonb_array_elements(admin_clubkey_gebyr()) k where k->>'id'=:'a')=2);
select pg_temp.sjekk('klubb uten Clubkey er ikke i listen', not exists(select 1 from jsonb_array_elements(admin_clubkey_gebyr()) k where k->>'id'=:'u'));
update clubkey_betalinger set status='refundert', refundert_tid=now() where bestilling_id=:'o1';
select pg_temp.sjekk('refundert gir 0 i gebyr', clubkey_gebyr_maaneder(:'a')->0->>'gebyr_ore'='0');
select pg_temp.som(:'vanlig');
select pg_temp.sjekk('b ser sin egen sats', golf_gebyr(:'b')->>'prosent'='0' and golf_gebyr(:'b')->'maaneder'->0->>'omsetning_ore'='25000');
select pg_temp.nektes('b ser ikke satsen til a', format('select golf_gebyr(%L)', :'a'), '42501');
select pg_temp.sjekk('tabellen er stengt', not has_table_privilege('authenticated','clubkey_gebyr','select') and not has_table_privilege('anon','clubkey_gebyr','select'));
select pg_temp.sjekk('utloggede når ingenting', not has_function_privilege('anon','admin_clubkey_gebyr()','execute') and not has_function_privilege('anon','golf_gebyr(uuid)','execute') and not has_function_privilege('authenticated','clubkey_betaling_start(text,uuid,text,boolean)','execute') and not has_function_privilege('authenticated','clubkey_gebyr_regn(uuid,integer)','execute'));
