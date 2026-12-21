-- Test av clubkey-betaling i en TOM lokal database (aldri mot portalen). To klubber: «golf-test» og «klubb-b».
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;

insert into tenants(slug,name,business,stage,module_overrides,booking_rules) select 'klubb-b','Klubb B','golf','demo',module_overrides,booking_rules from tenants where slug='golf-test';
insert into golf_modul_poster(tenant_id,modul,type,tittel,data,offentlig,sortering) select b.id,p.modul,p.type,p.tittel,p.data,p.offentlig,p.sortering from golf_modul_poster p, tenants b where b.slug='klubb-b' and p.tenant_id=(select id from tenants where slug='golf-test');
insert into betalingsterminal_produkter(tenant_id,navn,antall_baller,pris_ore,aktiv,sortering) select id,'B-bøtte',10,3000,true,1 from tenants where slug='klubb-b';
select (public_get_golf_modul('golf-test','sim')->'poster'->0->>'id') pid, (public_get_golf_modul('klubb-b','sim')->'poster'->0->>'id') pidb \gset
create function pg_temp.book(slug text, pid uuid, dager int, kl int) returns jsonb language sql as $$
  select public_clubkey_book_tid(slug, pid, 'Test Person', 'a@b.no', '400', ((current_date+dager)::timestamp + make_interval(hours=>kl)) at time zone 'Europe/Oslo', ((current_date+dager)::timestamp + make_interval(hours=>kl+1)) at time zone 'Europe/Oslo') $$;
create function pg_temp.min(slug text, k jsonb) returns jsonb language sql as $$ select public_clubkey_mine(slug, jsonb_build_array(k))->'bestillinger'->0 $$;
select md5(string_agg(t.booking_rules::text||t.module_overrides::text,'' order by slug)) alt from tenants t where slug='haugaland-golf' \gset

\echo --- Ikke koblet til Stripe
select pg_temp.book('golf-test',:'pid',5,10) a \gset
select pg_temp.sjekk('ingen betaling uten Stripe', (public_clubkey_klubb('golf-test')->>'betaling')='false' and (public_clubkey_klubb('golf-test')->>'testbetaling')='true');
select pg_temp.sjekk('kan ikke starte', clubkey_betaling_start('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel',false)->>'ok'='false');
insert into stripe_tilkoblinger(tenant_id,live,konto,klar) select id,false,case slug when 'golf-test' then 'acct_A' else 'acct_B' end,true from tenants where slug in ('golf-test','klubb-b');
insert into stripe_tilkoblinger(tenant_id,live,konto,klar) select id,false,'acct_H',true from tenants where slug='haugaland-golf';
select pg_temp.sjekk('ekte klubb kan aldri bruke testpenger', clubkey_stripe_konto((select id from tenants where slug='haugaland-golf')) is null);
select pg_temp.sjekk('ekte penger avvises hos testkunden', clubkey_betaling_start('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel',true)->>'ok'='false');
select pg_temp.sjekk('kan betales', (pg_temp.min('golf-test',:'a')->>'kan_betales')='true');

\echo --- To klubber holdes adskilt
select pg_temp.book('klubb-b',:'pidb',5,10) b \gset
select pg_temp.sjekk('B ser ikke bookingen til A', pg_temp.min('klubb-b',:'a') is null);
select pg_temp.sjekk('B kan ikke betale bookingen til A', clubkey_betaling_start('klubb-b',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel',false)->>'error'='Fant ikke bookingen');
select pg_temp.sjekk('B kan ikke avbestille hos A', public_clubkey_avbestill('klubb-b',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel')->>'ok'='false');
select pg_temp.sjekk('nøkkelen til B virker ikke på A', clubkey_betaling_start('golf-test',(:'a'::jsonb->>'id')::uuid,:'b'::jsonb->>'nokkel',false)->>'error'='Fant ikke bookingen');
select pg_temp.sjekk('B kan ikke booke simulatoren til A', public_clubkey_book_tid('klubb-b',:'pid','Test Person','a@b.no','400',now()+interval '9 days',now()+interval '9 days 1 hour')->>'ok'='false');
select pg_temp.sjekk('B kan ikke selge ballene til A', clubkey_baller_bestill('klubb-b',(public_clubkey_baller('golf-test')->'produkter'->0->>'id')::uuid,'1')->>'ok'='false');
select clubkey_betaling_start('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel',false) pa \gset
select clubkey_betaling_start('klubb-b',(:'b'::jsonb->>'id')::uuid,:'b'::jsonb->>'nokkel',false) pb \gset
select pg_temp.sjekk('pengene går til hver sin konto', :'pa'::jsonb->>'konto'='acct_A' and :'pb'::jsonb->>'konto'='acct_B');

\echo --- Betaling
select pg_temp.sjekk('beløpet er fra databasen', (:'pa'::jsonb->>'belop_ore')::int=(select belop_ore from golf_modul_paameldinger where id=(select ref::uuid from clubkey_bestillinger where id=(:'a'::jsonb->>'id')::uuid)));
select pg_temp.sjekk('ventende uten økt starter ikke dobbelt', clubkey_betaling_start('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel',false)->>'ok'='false');
select clubkey_betaling_okt((:'pa'::jsonb->>'betaling_id')::uuid,'cs_a'), clubkey_betaling_okt((:'pb'::jsonb->>'betaling_id')::uuid,'cs_b');
select pg_temp.sjekk('samme betaling gis igjen', clubkey_betaling_start('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel',false)->>'okt'='cs_a');
do $$ begin perform clubkey_betaling_betalt((select id from clubkey_betalinger where okt='cs_a'),1,'pi_a'); raise exception 'FEIL: feil beløp ble godtatt'; exception when others then if sqlerrm not like 'beløpet%' then raise; end if; end $$;
select pg_temp.sjekk('betalt', clubkey_betaling_betalt((:'pa'::jsonb->>'betaling_id')::uuid,(:'pa'::jsonb->>'belop_ore')::int,'pi_a')='betalt');
select pg_temp.sjekk('trygg å gjenta', clubkey_betaling_betalt((:'pa'::jsonb->>'betaling_id')::uuid,(:'pa'::jsonb->>'belop_ore')::int,'pi_a')='betalt');
select pg_temp.sjekk('klubben ser betalt', (select betaling_status||betaling_metode from golf_modul_paameldinger where id=(select ref::uuid from clubkey_bestillinger where id=(:'a'::jsonb->>'id')::uuid))='betaltclubkey');
select pg_temp.sjekk('B er fortsatt ubetalt', pg_temp.min('klubb-b',:'b')->>'betaling'='venter');
select pg_temp.sjekk('vises som betalt i appen', pg_temp.min('golf-test',:'a')->>'betaling'='betalt' and pg_temp.min('golf-test',:'a')->>'kan_betales'='false');

\echo --- Refusjon
select pg_temp.sjekk('vanlig avbestilling nektes', public_clubkey_avbestill('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel')->>'ok'='false');
select pg_temp.sjekk('B kan ikke refundere hos A', clubkey_betaling_avbestill('klubb-b',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel')->>'ok'='false');
select pg_temp.sjekk('avbestilt med refusjon', clubkey_betaling_avbestill('golf-test',(:'a'::jsonb->>'id')::uuid,:'a'::jsonb->>'nokkel')->>'ok'='true');
select pg_temp.sjekk('status', pg_temp.min('golf-test',:'a')->>'status'='avbestilt' and pg_temp.min('golf-test',:'a')->>'betaling'='refunderes');
select clubkey_betaling_refundert('acct_B','pi_a');
select pg_temp.sjekk('konto B kan ikke føre refusjon hos A', pg_temp.min('golf-test',:'a')->>'betaling'='refunderes');
select clubkey_betaling_refundert('acct_A','pi_a');
select pg_temp.sjekk('refundert', pg_temp.min('golf-test',:'a')->>'betaling'='refundert' and (select betaling_status from golf_modul_paameldinger where id=(select ref::uuid from clubkey_bestillinger where id=(:'a'::jsonb->>'id')::uuid))='refundert');

\echo --- Avbestilt mens betalingen var åpen: pengene tilbake
select public_clubkey_avbestill('klubb-b',(:'b'::jsonb->>'id')::uuid,:'b'::jsonb->>'nokkel') \gset
select pg_temp.sjekk('refunderes', clubkey_betaling_betalt((:'pb'::jsonb->>'betaling_id')::uuid,(:'pb'::jsonb->>'belop_ore')::int,'pi_b')='refunderes');

\echo --- Innen 24 timer
select pg_temp.book('golf-test',:'pid',6,12) c \gset
select clubkey_betaling_start('golf-test',(:'c'::jsonb->>'id')::uuid,:'c'::jsonb->>'nokkel',false) pc \gset
select clubkey_betaling_betalt((:'pc'::jsonb->>'betaling_id')::uuid,(:'pc'::jsonb->>'belop_ore')::int,'pi_c') \gset
update clubkey_bestillinger set starter=now()+interval '23 hours' where id=(:'c'::jsonb->>'id')::uuid;
select pg_temp.sjekk('for sent', clubkey_betaling_avbestill('golf-test',(:'c'::jsonb->>'id')::uuid,:'c'::jsonb->>'nokkel')->>'error' like 'Fristen%');

\echo --- Golfbil, kurs og baller
select public_clubkey_book_golfbil('golf-test',(current_date+8)::text,'08:30','Test Person','400','a@b.no') g \gset
select clubkey_betaling_start('golf-test',(:'g'::jsonb->>'id')::uuid,:'g'::jsonb->>'nokkel',false) pg \gset
select clubkey_betaling_betalt((:'pg'::jsonb->>'betaling_id')::uuid,(:'pg'::jsonb->>'belop_ore')::int,'pi_g') \gset
select pg_temp.sjekk('betalt golfbil krever refusjon', public_clubkey_avbestill('golf-test',(:'g'::jsonb->>'id')::uuid,:'g'::jsonb->>'nokkel')->>'ok'='false');
select pg_temp.sjekk('golfbil avbestilt', clubkey_betaling_avbestill('golf-test',(:'g'::jsonb->>'id')::uuid,:'g'::jsonb->>'nokkel')->>'ok'='true');
select pg_temp.sjekk('golfbilen er ledig igjen', pg_temp.min('golf-test',:'g')->>'status'='avbestilt');
select public_clubkey_book_kurs('golf-test','test-vtg-1','Test Person','400','a@b.no') k \gset
select clubkey_betaling_start('golf-test',(:'k'::jsonb->>'id')::uuid,:'k'::jsonb->>'nokkel',false) pk \gset
select clubkey_betaling_betalt((:'pk'::jsonb->>'betaling_id')::uuid,(:'pk'::jsonb->>'belop_ore')::int,'pi_k') \gset
select pg_temp.sjekk('kurs betalt hos klubben', (select count(*) from course_signups where betaling_status='betalt')=1);
select clubkey_baller_bestill('golf-test',(public_clubkey_baller('golf-test')->'produkter'->0->>'id')::uuid,'1.2.3.4') l \gset
select pg_temp.sjekk('ingen kode før betaling', pg_temp.min('golf-test',:'l') is null and (select count(*) from betalingsterminal_koder)=0);
select clubkey_betaling_start('golf-test',(:'l'::jsonb->>'id')::uuid,:'l'::jsonb->>'nokkel',false) pl \gset
select clubkey_betaling_betalt((:'pl'::jsonb->>'betaling_id')::uuid,(:'pl'::jsonb->>'belop_ore')::int,'pi_l') \gset
select clubkey_betaling_betalt((:'pl'::jsonb->>'betaling_id')::uuid,(:'pl'::jsonb->>'belop_ore')::int,'pi_l') \gset
select pg_temp.sjekk('nøyaktig én kode', pg_temp.min('golf-test',:'l')->>'kode' ~ '^\d{6}$' and (select count(*) from betalingsterminal_koder)=1);

\echo --- Tilgang
select pg_temp.sjekk('appen kan ikke kalle '||p.proname, not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('authenticated',p.oid,'execute') and has_function_privilege('service_role',p.oid,'execute'))
  from pg_proc p where p.proname like 'clubkey\_%' and p.proname not in ('clubkey_klubb_id','clubkey_kvittering');
select pg_temp.sjekk('appen kan ikke lese '||t, not has_table_privilege('anon',t,'select,insert,update,delete') and not has_table_privilege('authenticated',t,'select,insert,update,delete')) from unnest(array['stripe_tilkoblinger','clubkey_betalinger','clubkey_bestillinger']) t;
select pg_temp.sjekk('Haugaland er uendret', md5(booking_rules::text||module_overrides::text)=:'alt') from tenants where slug='haugaland-golf';
