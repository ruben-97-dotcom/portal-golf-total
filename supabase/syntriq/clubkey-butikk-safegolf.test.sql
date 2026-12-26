-- Test av butikken i SafeGolf i en TOM lokal database med to klubber (aldri mot portalen).
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only 1
\pset format unaligned
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
insert into tenants(slug,name,business,stage,module_overrides,booking_rules) select 'klubb-b','Klubb B','golf','demo',module_overrides,booking_rules from tenants where slug='golf-test';
select id a from tenants where slug='golf-test' \gset
select id b from tenants where slug='klubb-b' \gset
insert into auth.users values ('00000000-0000-4000-8000-00000000000a','admin@a.no'),('00000000-0000-4000-8000-00000000000b','admin@b.no');
insert into tenant_members(tenant_id,user_id,role) values (:'a','00000000-0000-4000-8000-00000000000a','owner'),(:'b','00000000-0000-4000-8000-00000000000b','owner');
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema pg_temp to public;
select 'grant usage on schema '||nspname||' to public' from pg_namespace where oid=pg_my_temp_schema() \gexec
set role authenticated; set request.uid='00000000-0000-4000-8000-00000000000a';
select golf_vare_lagre(:'a','{"navn":"Pølse","pris_ore":5000,"gruppe":"mat","steder":["clubkey","safegolf"],"anledninger":["runden"]}') polse \gset
select golf_vare_lagre(:'a','{"navn":"Caps","pris_ore":20000,"gruppe":"klaer","steder":["clubkey"],"anledninger":["naa","runden"]}') caps \gset
select golf_butikk_innstillinger(:'a','{"apen":true}');
set request.uid='00000000-0000-4000-8000-00000000000b';
select golf_vare_lagre(:'b','{"navn":"Vaffel","pris_ore":3000,"gruppe":"mat","steder":["safegolf"],"anledninger":["naa"]}') vaffel \gset
select golf_butikk_innstillinger(:'b','{"apen":true}');
reset role;
create function pg_temp.kjop(slug text, vare uuid, ore int, sted text, nar text default 'naa', t timestamptz default null) returns jsonb language sql as $$ select public_clubkey_butikk_bestill(slug,jsonb_build_array(jsonb_build_object('id',vare,'antall',1)),ore,nar,t,'Test','40000000','a@b.no',sted) $$;
grant execute on all functions in schema pg_temp to public;
set role anon;
select pg_temp.sjekk('SafeGolf viser bare det klubben har krysset av for SafeGolf', (select jsonb_agg(v->>'navn')='["Pølse"]' from jsonb_array_elements(public_clubkey_butikk('golf-test','safegolf')->'varer') v));
select pg_temp.sjekk('den vanlige butikken er som før', (select count(*)=2 from jsonb_array_elements(public_clubkey_butikk('golf-test')->'varer') v));
select pg_temp.kjop('golf-test',:'polse',5000,'safegolf') k \gset
select pg_temp.sjekk('kan bestilles midt i runden', :'k'::jsonb->>'ok'='true');
select pg_temp.sjekk('kommer i den samme boblen', (public_clubkey_mine('golf-test',jsonb_build_array(jsonb_build_object('id',:'k'::jsonb->>'id','nokkel',:'k'::jsonb->>'nokkel')))->'bestillinger'->0->'ordre'->>'status')='ny');
select pg_temp.sjekk('med klokkeslett', pg_temp.kjop('golf-test',:'polse',5000,'safegolf','naa',now()+interval '1 hour')->>'ok'='true');
select pg_temp.sjekk('i appen gjelder fortsatt når den kan bestilles til', pg_temp.kjop('golf-test',:'polse',5000,'clubkey')->>'ok'='false');
select pg_temp.sjekk('det som ikke er valgt for SafeGolf, kan ikke kjøpes der', pg_temp.kjop('golf-test',:'caps',20000,'safegolf')->>'ok'='false');
select pg_temp.sjekk('bare til nå', pg_temp.kjop('golf-test',:'polse',5000,'safegolf','runden',now()+interval '1 day')->>'ok'='false');
select pg_temp.sjekk('feil pris stoppes', pg_temp.kjop('golf-test',:'polse',100,'safegolf')->>'ok'='false');
select pg_temp.sjekk('ukjent sted stoppes', pg_temp.kjop('golf-test',:'polse',5000,'annet')->>'ok'='false' and pg_temp.kjop('golf-test',:'polse',5000,null)->>'ok'='false');
select pg_temp.sjekk('klubb A selger ikke varene til klubb B', pg_temp.kjop('golf-test',:'vaffel',3000,'safegolf')->>'ok'='false' and pg_temp.kjop('klubb-b',:'polse',5000,'safegolf')->>'ok'='false');
select pg_temp.sjekk('klubb B selger sine egne', pg_temp.kjop('klubb-b',:'vaffel',3000,'safegolf')->>'ok'='true');
reset role;
select pg_temp.sjekk('bestillingene ligger hos riktig klubb, merket SafeGolf', (select count(*)=2 from golf_butikk_ordre where tenant_id=:'a' and sted='safegolf') and (select count(*)=1 from golf_butikk_ordre where tenant_id=:'b' and sted='safegolf'));
