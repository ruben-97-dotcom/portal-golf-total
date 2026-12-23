-- Test av tilbakemeldingen i en TOM lokal database med to klubber (aldri mot portalen).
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
select golf_vare_lagre(:'a','{"navn":"Burger","pris_ore":15000,"gruppe":"mat","steder":["clubkey"],"anledninger":["naa"]}') burger \gset
select golf_butikk_innstillinger(:'a','{"apen":true,"hentested":"I kafeen"}');
reset role; set role anon;
select public_clubkey_butikk_bestill('golf-test',jsonb_build_array(jsonb_build_object('id',:'burger','antall',2)),30000,'naa',null,'Test','40000000','a@b.no') k \gset
create function pg_temp.svar(k jsonb, s int default null, t text default null, slug text default 'golf-test') returns boolean language sql as $$ select (public_clubkey_butikk_tilbakemelding(slug,(k->>'id')::uuid,k->>'nokkel',s,t)->>'ok')::boolean $$;
create function pg_temp.o(k jsonb) returns jsonb language sql as $$ select public_clubkey_mine('golf-test',jsonb_build_array(k))->'bestillinger'->0->'ordre' $$;
select pg_temp.sjekk('kunden ser hva som er bestilt', pg_temp.o(:'k')->'linjer'='[{"navn":"Burger","antall":2,"meny":null}]' and pg_temp.o(:'k')->>'startet'='false' and pg_temp.o(:'k')->>'lukket'='false');
select pg_temp.sjekk('ikke svar før den er hentet', not pg_temp.svar(:'k',5));
reset role; select ref o from clubkey_bestillinger where id=(:'k'::jsonb->>'id')::uuid \gset
update golf_butikk_linjer set plukket_tid=now() where ordre_id=:'o';
select pg_temp.sjekk('kunden ser at den gjøres klar', pg_temp.o(:'k')->>'startet'='true');
select golf_butikk_sett_status(:'a',:'o','klar'); select golf_butikk_sett_status(:'a',:'o','hentet');
set role anon;
select pg_temp.sjekk('feil nøkkel', not pg_temp.svar(jsonb_set(:'k','{nokkel}','"feil"'),1));
select pg_temp.sjekk('uten nøkkel', not pg_temp.svar(:'k'::jsonb-'nokkel',1));
select pg_temp.sjekk('riktig nøkkel, men gjennom klubb B', not pg_temp.svar(:'k',1,null,'klubb-b'));
select pg_temp.sjekk('seks stjerner', not pg_temp.svar(:'k',6));
select pg_temp.sjekk('null stjerner', not pg_temp.svar(:'k',0));
select pg_temp.sjekk('for lang kommentar', not pg_temp.svar(:'k',5,repeat('x',501)));
select pg_temp.sjekk('fortsatt åpen etter alt det', pg_temp.o(:'k')->>'lukket'='false');
select pg_temp.sjekk('bare lukket', pg_temp.svar(:'k'));
select pg_temp.sjekk('lukket uten stjerner', pg_temp.o(:'k')->>'lukket'='true' and pg_temp.o(:'k')->'stjerner'='null');
select pg_temp.sjekk('kan svare etterpå', pg_temp.svar(:'k',4,'  God burger  '));
select pg_temp.sjekk('nytt svar endrer ikke det første', pg_temp.svar(:'k',1,'Nei') and pg_temp.o(:'k')->>'stjerner'='4');
do $$ begin perform stjerner from public.golf_butikk_ordre; raise exception 'FEIL: anon leser tabellen'; exception when insufficient_privilege then raise notice 'ok: anon leser ikke tabellen'; end $$;
do $$ begin perform public.golf_butikk_kvittering(gen_random_uuid()); raise exception 'FEIL: anon kaller kvitteringen'; exception when insufficient_privilege then raise notice 'ok: anon kaller ikke kvitteringen'; end $$;
reset role; set role authenticated;
select pg_temp.sjekk('klubben ser svaret på bestillingen', golf_butikk_hent(:'a')->'ordre'->0->>'stjerner'='4' and golf_butikk_hent(:'a')->'ordre'->0->>'kommentar'='God burger');
set request.uid='00000000-0000-4000-8000-00000000000b';
do $$ begin perform public.golf_butikk_hent((select id from public.tenants where slug='golf-test')); raise exception 'FEIL: B leser A'; exception when insufficient_privilege then raise notice 'ok: B leser ikke svarene til A'; end $$;
select pg_temp.sjekk('B ser ingen svar', golf_butikk_hent(:'b')->'ordre'='[]');
reset role;
update golf_butikk_ordre set created_at=now()-interval '91 days' where id=:'o'; select golf_butikk_rydd(:'a');
select pg_temp.sjekk('kommentaren slettes med navnet, stjernene blir', navn='' and kommentar is null and stjerner=4) from golf_butikk_ordre where id=:'o';
update golf_butikk_ordre set hentet_tid=now()-interval '31 days', stjerner=null where id=:'o';
select pg_temp.sjekk('for sent etter 30 dager', not pg_temp.svar(:'k',5));
