-- Test av at AI-treneren hører til Clubkey og ikke klubbene. I en TOM lokal database, etter clubkey-ai-egen-2026-12-26.sql (kjørt to ganger).
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
create function pg_temp.feiler(navn text, q text) returns void language plpgsql as $$
begin execute q; raise exception 'FEIL: % slapp gjennom', navn; exception when others then if sqlerrm like 'FEIL:%' then raise; end if; raise notice 'ok: % stoppet', navn; end $$;
insert into tenants(slug,name,business,stage,module_overrides) values ('klubb-b','Klubb B','golf','demo','{"golf_clubkey":true}');
select id ck from tenants where slug='clubkey' \gset
\set lagre 'select admin_clubkey_ai_sett(''{"apen":true,"pris_ore":4900,"abo_pris_ore":14900,"abo_antall":10,"maks_dag":100,"veiledning":" Hemmelig "}'')'

select pg_temp.sjekk('én Clubkey, i demo og stengt', (select count(*)=1 and bool_and(stage='demo') from tenants where slug='clubkey') and public_clubkey_ai('clubkey','[]')->>'apen'='false');
select pg_temp.sjekk('klubbene har mistet funksjonene', not exists (select 1 from pg_proc where proname in ('golf_ai_hent','golf_ai_lagre')));
select pg_temp.sjekk('ingen klubb selger den', not exists (select 1 from clubkey_ai where tenant_id<>:'ck'));
select pg_temp.feiler('åpning uten innlogging', :'lagre');
select pg_temp.feiler('lesing uten innlogging', 'select admin_clubkey_ai()');
select pg_temp.sjekk('anon har ingen tilgang', not has_function_privilege('anon','admin_clubkey_ai()','execute') and not has_function_privilege('anon','admin_clubkey_ai_sett(jsonb)','execute'));

create or replace function is_syntriq_super(uid uuid) returns boolean language sql stable as $$ select true $$;
select pg_temp.feiler('for lav pris', replace(:'lagre','4900','1'));
select pg_temp.feiler('felt som mangler', 'select admin_clubkey_ai_sett(''{"apen":true}'')');
:lagre \gset x
select pg_temp.sjekk('lagret, og veiledningen vises bare for Syntriq', admin_clubkey_ai()->>'veiledning'='Hemmelig' and public_clubkey_ai('clubkey','[]')->>'apen'='true' and public_clubkey_ai('clubkey','[]')::text not like '%Hemmelig%');
select pg_temp.sjekk('klubbene er fortsatt stengt', public_clubkey_ai('golf-test','[]')->>'apen'='false' and public_clubkey_ai('klubb-b','[]')->>'apen'='false');

insert into stripe_tilkoblinger(tenant_id,live,konto,klar) values (:'ck',false,'acct_CK',true);
select clubkey_ai_kjop('clubkey',4900,'1') k \gset
select clubkey_betaling_start('clubkey',(:'k'::jsonb->>'id')::uuid,:'k'::jsonb->>'nokkel',false) p \gset
select pg_temp.sjekk('pengene går til Clubkey', :'p'::jsonb->>'konto'='acct_CK');
select clubkey_betaling_okt((:'p'::jsonb->>'betaling_id')::uuid,'cs_1') \gset x
select clubkey_betaling_betalt((:'p'::jsonb->>'betaling_id')::uuid,4900,'pi_1') \gset x
select pg_temp.sjekk('kjøpet gjelder hos Clubkey', public_clubkey_ai('clubkey',jsonb_build_array(:'k'::jsonb))->>'igjen'='1' and clubkey_ai_reserver('clubkey',jsonb_build_array(:'k'::jsonb),gen_random_uuid(),'jern')->>'ok'='true');
select pg_temp.sjekk('ikke i salget til noen klubb', (select count(*)=1 and bool_and(tenant_id=:'ck' and kategori='aitrener') from golf_salg));
select pg_temp.sjekk('Syntriq ser salget, ikke hvem', admin_clubkey_ai()#>>'{maaneder,0,omsetning_ore}'='4900' and admin_clubkey_ai()::text not like '%'||(:'k'::jsonb->>'id')||'%');
