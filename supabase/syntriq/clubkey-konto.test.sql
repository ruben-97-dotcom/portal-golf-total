-- Test av clubkey-konto i en TOM lokal database (aldri mot portalen). To klubber og to personer.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
insert into tenants(slug,name,business,stage,module_overrides,booking_rules) select 'klubb-b','Klubb B','golf','demo',module_overrides,booking_rules from tenants where slug='golf-test';
select id a from tenants where slug='golf-test' \gset
select id b from tenants where slug='klubb-b' \gset
select md5(string_agg(t::text,'' order by slug)) foer from tenants t \gset
select clubkey_kvittering(:'a','baller','x','A1',null,null,100) a1 \gset
select clubkey_kvittering(:'b','baller','y','B1',null,null,100) b1 \gset
create function pg_temp.h(t text) returns text language sql as $$ select encode(sha256(convert_to(t,'UTF8')),'hex') $$;
create function pg_temp.inn(st text, lev text, sub text, tok text, navn text default 'Kari', apple text default null) returns jsonb language plpgsql as $$
begin
  perform clubkey_konto_start(st,lev,'n','utf-'||st,'https://x/golf-test/logg-inn','ip-'||st);
  perform clubkey_konto_tilbake(st,lev);
  perform clubkey_konto_godkjent(st,lev,sub,navn,'k@x.no',apple,'kode-'||st);
  return clubkey_konto_fullfor('kode-'||st,'utf-'||st,tok);
end $$;
create function pg_temp.ny(slug text, k jsonb) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('slug',slug,'id',k->>'id','nokkel_hash',pg_temp.h(k->>'nokkel'),'kryptert','K-'||(k->>'id'))) $$;

\echo --- Innlogging
select pg_temp.sjekk('kari logger inn', pg_temp.inn('s1','google','kari','t1')->>'navn'='Kari');
select pg_temp.sjekk('samme person får samme konto på ny telefon', pg_temp.inn('s2','google','kari','t2') is not null and (select count(*) from clubkey_kontoer)=1 and clubkey_konto_okt('t1')=clubkey_konto_okt('t2'));
select pg_temp.sjekk('ola får sin egen, også med samme e-post', pg_temp.inn('s3','apple','ola','t3','Ola','AT') is not null and clubkey_konto_okt('t3')<>clubkey_konto_okt('t1'));
select pg_temp.sjekk('samme id hos Apple og Google er to personer', pg_temp.inn('s4','apple','kari','t4','Annen') is not null and clubkey_konto_okt('t4')<>clubkey_konto_okt('t1'));
select pg_temp.sjekk('navnet fra Apple beholdes', pg_temp.inn('s5','apple','ola','t5','')->>'navn'='Ola');
select pg_temp.sjekk('koden virker bare én gang', clubkey_konto_fullfor('kode-s1','utf-s1','t9') is null);
select clubkey_konto_start('s6','google','n','rett','r','i') \gset
select pg_temp.sjekk('feil leverandør avvises', clubkey_konto_tilbake('s6','apple') is null);
select pg_temp.sjekk('kan ikke godkjennes før den er tilbake', not clubkey_konto_godkjent('s6','google','kari','','',null,'k6'));
select pg_temp.sjekk('state gjelder én gang', clubkey_konto_tilbake('s6','google') is not null and clubkey_konto_tilbake('s6','google') is null);
select pg_temp.sjekk('godkjent', clubkey_konto_godkjent('s6','google','kari','','',null,'k6'));
select pg_temp.sjekk('kan ikke godkjennes to ganger', not clubkey_konto_godkjent('s6','google','ola','','',null,'k7'));
select pg_temp.sjekk('en annen telefon kan ikke bruke koden', clubkey_konto_fullfor('k6','feil','t8') is null and clubkey_konto_okt('t8') is null);
select clubkey_konto_start('s7','google','n','u','r','i') \gset
update clubkey_konto_innlogginger set utloper=now()-interval '1 second' where state_hash='s7';
select pg_temp.sjekk('utløpt innlogging avvises', clubkey_konto_tilbake('s7','google') is null);
select pg_temp.sjekk('flomgrense', (select bool_or(not clubkey_konto_start('f'||i,'google','n','u','r','samme')) from generate_series(1,40) i));

\echo --- Bookinger
select pg_temp.sjekk('feil nøkkel gir ingenting', jsonb_array_length(clubkey_konto_synk('t3',pg_temp.ny('golf-test',:'a1'::jsonb||'{"nokkel":"feil"}'))->'bookinger')=0);
select pg_temp.sjekk('feil klubb gir ingenting', jsonb_array_length(clubkey_konto_synk('t1',pg_temp.ny('klubb-b',:'a1'))->'bookinger')=0);
select pg_temp.sjekk('kari lagrer bookingen', jsonb_array_length(clubkey_konto_synk('t1',pg_temp.ny('golf-test',:'a1'))->'bookinger')=1);
select pg_temp.sjekk('den følger med til ny telefon', clubkey_konto_synk('t2','[]')->'bookinger'->0->>'kryptert'='K-'||(:'a1'::jsonb->>'id'));
select pg_temp.sjekk('ola kan ikke ta den, og ser den ikke', jsonb_array_length(clubkey_konto_synk('t3',pg_temp.ny('golf-test',:'a1'))->'bookinger')=0);
select pg_temp.sjekk('hver booking har sin klubb', (select array_agg(x->>'slug' order by x->>'slug') from jsonb_array_elements(clubkey_konto_synk('t1',pg_temp.ny('klubb-b',:'b1'))->'bookinger') x)=array['golf-test','klubb-b']);
update tenants set module_overrides=module_overrides||'{"golf_clubkey":false}' where slug='klubb-b';
select pg_temp.sjekk('klubb som er slått av vises ikke', jsonb_array_length(clubkey_konto_synk('t1','[]')->'bookinger')=1);
update tenants set module_overrides=module_overrides||'{"golf_clubkey":true}' where slug='klubb-b';
select pg_temp.sjekk('ugyldig økt', clubkey_konto_synk('finnes-ikke','[]') is null and clubkey_konto_slett('finnes-ikke') is null);

\echo --- Medlemskap
select pg_temp.sjekk('ikke spurt ennå', clubkey_konto_synk('t1','[]')->'profil'->'klubber'='null');
select pg_temp.sjekk('flere klubber', clubkey_konto_klubber('t1',array['nordvegen','golf-test','nordvegen'])->'klubber'='["golf-test", "nordvegen"]');
select pg_temp.sjekk('gjelder på alle telefonene, men ikke for ola', clubkey_konto_synk('t2','[]')->'profil'->'klubber'='["golf-test", "nordvegen"]' and clubkey_konto_synk('t3','[]')->'profil'->'klubber'='null');
select pg_temp.sjekk('ikke medlem noe sted er et svar', clubkey_konto_klubber('t1','{}')->'klubber'='[]');
do $$ begin perform clubkey_konto_klubber('t1',array['<b>']); raise exception 'FEIL: ugyldig klubb ble godtatt'; exception when others then if sqlerrm not like 'ugyldige%' then raise; end if; end $$;

\echo --- Utlogging og sletting
select clubkey_konto_loggut('t2') \gset
select pg_temp.sjekk('logget ut bare på den ene telefonen', clubkey_konto_okt('t2') is null and clubkey_konto_okt('t1') is not null);
update clubkey_konto_okter set sist_brukt=now()-interval '181 days' where token_hash='t4';
select pg_temp.sjekk('gammel økt er utløpt', clubkey_konto_okt('t4') is null);
select pg_temp.sjekk('sletting svarer med Apple-tilgangen', clubkey_konto_slett('t3')->'apple'='["AT"]');
select pg_temp.sjekk('alt om ola er borte', clubkey_konto_okt('t5') is null and not exists(select 1 from clubkey_konto_identiteter where subjekt='ola'));
select clubkey_konto_slett('t1') \gset
select pg_temp.sjekk('bookingen står hos klubben', not exists(select 1 from clubkey_konto_bestillinger) and (select count(*) from clubkey_bestillinger)=2);

\echo --- Tilgang
select pg_temp.sjekk('stengt funksjon '||p.proname, not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute')) from pg_proc p where p.proname like 'clubkey\_konto\_%';
select pg_temp.sjekk('stengt tabell '||c.relname, c.relrowsecurity and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete')) from pg_class c where c.relkind='r' and c.relname like 'clubkey\_konto%';
select pg_temp.sjekk('klubbene er uendret', md5(string_agg(t::text,'' order by slug))=:'foer') from tenants t;
