-- Test av hentetiden i butikken i en TOM lokal database med to klubber (aldri mot portalen).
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
select golf_vare_lagre(:'a','{"navn":"Burger","pris_ore":15000,"gruppe":"mat","steder":["clubkey"],"anledninger":["naa","runden"],"lagetid_min":20}') burger \gset
select golf_vare_lagre(:'a','{"navn":"Cola","pris_ore":4000,"gruppe":"drikke","steder":["clubkey"],"anledninger":["naa","runden"]}') cola \gset
select golf_vare_lagre(:'a','{"navn":"Lunsj","pris_ore":9000,"gruppe":"mat","steder":["clubkey"],"anledninger":["runden"],"lagetid_min":30}') lunsj \gset
select golf_vare_lagre(:'a',jsonb_build_object('type','meny','navn','Meny','pris_ore',17000,'steder','["clubkey"]'::jsonb,'anledninger','["naa"]'::jsonb,'lagetid_min',99,'innhold',jsonb_build_array(jsonb_build_object('id',:'burger','antall',1),jsonb_build_object('id',:'cola','antall',1)))) meny \gset
select golf_butikk_innstillinger(:'a','{"apen":true}');
select golf_vare_lagre(:'a',jsonb_build_object('id',:'burger','navn','Burger','pris_ore',15000,'gruppe','mat','steder','["clubkey"]'::jsonb,'anledninger','["naa","runden"]'::jsonb));
reset role;
select pg_temp.sjekk('en eldre kundeportal nuller ikke tiden', (select lagetid_min=20 from golf_varer where id=:'burger'));
create function pg_temp.kjop(vare uuid, ore int, nar text, t timestamptz) returns jsonb language sql as $$ select public_clubkey_butikk_bestill('golf-test',jsonb_build_array(jsonb_build_object('id',vare,'antall',1)),ore,nar,t,'Test','40000000','a@b.no') $$;
create function pg_temp.o(k jsonb) returns jsonb language sql as $$ select public_clubkey_mine('golf-test',jsonb_build_array(k))->'bestillinger'->0->'ordre' $$;
create function pg_temp.endre(k jsonb, t timestamptz, slug text default 'golf-test') returns boolean language sql as $$ select (public_clubkey_butikk_hentetid(slug,(k->>'id')::uuid,k->>'nokkel',t)->>'ok')::boolean $$;
grant execute on all functions in schema pg_temp to public;
set role anon;
select pg_temp.sjekk('menyen tar like lang tid som burgeren', (select (v->>'lagetid')::int=20 from jsonb_array_elements(public_clubkey_butikk('golf-test')->'varer') v where v->>'navn'='Meny'));
select pg_temp.kjop(:'burger',15000,'naa',null) k \gset
select pg_temp.sjekk('så fort den er klar: anslått om 20 minutter', abs(extract(epoch from (pg_temp.o(:'k')->>'klar_ca')::timestamptz-now())-1200)<5 and pg_temp.o(:'k')->>'kan_endre'='true');
select pg_temp.kjop(:'burger',15000,'naa',now()+interval '10 minutes') nei \gset
select pg_temp.sjekk('for tidlig stoppes med tidligste klokkeslett', :'nei'::jsonb->>'ok'='false' and :'nei'::jsonb->>'error' ~ 'ca. 20 minutter.*kl. \d\d:\d[05] eller');
select pg_temp.sjekk('for tidlig stoppes også før runden', pg_temp.kjop(:'burger',15000,'runden',now()+interval '10 minutes')->>'ok'='false');
select pg_temp.sjekk('menyen stoppes av det som er i den', pg_temp.kjop(:'meny',17000,'naa',now()+interval '10 minutes')->>'ok'='false');
select pg_temp.sjekk('cola er klar med en gang', pg_temp.kjop(:'cola',4000,'naa',now()+interval '3 minutes')->>'ok'='true');
select pg_temp.sjekk('nå, men i morgen kveld', pg_temp.kjop(:'cola',4000,'naa',now()+interval '20 hours')->>'ok'='false');
select pg_temp.kjop(:'burger',15000,'naa',now()+interval '40 minutes') m \gset
select pg_temp.sjekk('klokkeslett samme dag', pg_temp.o(:'m')->>'hentes' is not null and pg_temp.o(:'m')->'klar_ca'='null');
select pg_temp.sjekk('flytte til senere', pg_temp.endre(:'m',now()+interval '90 minutes'));
select pg_temp.sjekk('den nye tiden står der', abs(extract(epoch from (pg_temp.o(:'m')->>'hentes')::timestamptz-now())-5400)<5);
select pg_temp.sjekk('flytte til for tidlig', not pg_temp.endre(:'m',now()+interval '5 minutes'));
select pg_temp.sjekk('flytte bakover i tid', not pg_temp.endre(:'m',now()-interval '1 hour'));
select pg_temp.sjekk('feil nøkkel', not pg_temp.endre(jsonb_set(:'m','{nokkel}','"feil"'),null));
select pg_temp.sjekk('uten nøkkel', not pg_temp.endre(:'m'::jsonb-'nokkel',null));
select pg_temp.sjekk('riktig nøkkel, men gjennom klubb B', not pg_temp.endre(:'m',null,'klubb-b'));
select pg_temp.sjekk('fortsatt samme tid etter alt det', abs(extract(epoch from (pg_temp.o(:'m')->>'hentes')::timestamptz-now())-5400)<5);
select pg_temp.sjekk('til så fort den er klar', pg_temp.endre(:'m',null));
select pg_temp.sjekk('uten klokkeslett, med nytt anslag', pg_temp.o(:'m')->'hentes'='null' and pg_temp.o(:'m')->>'klar_ca' is not null);
select pg_temp.kjop(:'lunsj',9000,'runden',now()+interval '3 hours') l \gset
select pg_temp.sjekk('lunsj til runden kan ikke bli «så fort»', not pg_temp.endre(:'l',null) and pg_temp.o(:'l')->>'kan_naa'='false' and pg_temp.endre(:'l',now()+interval '4 hours'));
reset role; select ref o from clubkey_bestillinger where id=(:'m'::jsonb->>'id')::uuid \gset
update golf_butikk_linjer set plukket_tid=now() where ordre_id=:'o'; set role anon;
select pg_temp.sjekk('ikke etter at kjøkkenet har begynt', not pg_temp.endre(:'m',now()+interval '3 hours') and pg_temp.o(:'m')->>'kan_endre'='false');
reset role;
insert into golf_butikk_ordre(tenant_id,nr,status,sted,anledning,navn,telefon,epost,belop_ore,created_at,lagetid_min) values (:'a',900,'venter','clubkey','naa','T','1','e',1,now()-interval '9 minutes',20);
select pg_temp.sjekk('tiden løper ikke før det er betalt', (select fra_tid is null from golf_butikk_ordre where nr=900));
update golf_butikk_ordre set status='ny' where nr=900;
select pg_temp.sjekk('og løper fra betalingen', (select fra_tid=now() or fra_tid>created_at+interval '8 minutes' from golf_butikk_ordre where nr=900));
select pg_temp.sjekk('anon når bare den offentlige', has_function_privilege('anon','public_clubkey_butikk_hentetid(text,uuid,text,timestamptz)','execute') and not has_function_privilege('anon','golf_butikk_kan_endre(golf_butikk_ordre)','execute') and not has_function_privilege('anon','golf_butikk_for_tidlig(timestamptz,integer)','execute') and not has_function_privilege('authenticated','golf_butikk_kan_naa(golf_butikk_ordre)','execute'));
