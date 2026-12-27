-- Test av clubkey-golfbil-hull i en TOM lokal database (aldri mot portalen). To klubber: «golf-test» (9 og 18 hull) og «klubb-b» (bare 18),
-- og en ekte klubb uten appen («haugaland-golf»), som skal være helt urørt.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
create function pg_temp.valg(slug text, dager int, h int) returns jsonb language sql as $$
  select v from jsonb_array_elements(public_clubkey_golfbil(slug, (current_date+dager)::text)->'valg') v where (v->>'hull')::int = h $$;
create function pg_temp.fri(slug text, dager int, h int, kl text) returns int language sql as $$
  select (s->>'free')::int from jsonb_array_elements(pg_temp.valg(slug,dager,h)->'slots') s where s->>'start' = kl $$;
create function pg_temp.book(slug text, dager int, kl text, h int, tlf text) returns jsonb language plpgsql as $$
begin delete from public_rate_limits; return public_clubkey_book_golfbil_hull(slug, (current_date+dager)::text, kl, h, 'Test Person', tlf, ''); end $$;
create function pg_temp.bil(slug text, k jsonb) returns jsonb language sql as $$
  select b from tenants t, clubkey_bestillinger c, jsonb_array_elements(t.booking_rules->'buggies'->'bookings') b where t.slug=$1 and c.id=(k->>'id')::uuid and c.tenant_id=t.id and b->>'id'=c.ref $$;

insert into tenants(slug,name,business,stage,module_overrides,booking_rules) select 'klubb-b','Klubb B','golf','demo',module_overrides,
  jsonb_set(booking_rules,'{buggies,settings}',(booking_rules->'buggies'->'settings')-'rentalHours9'-'price9') from tenants where slug='golf-test';
update tenants h set booking_rules=(select booking_rules from tenants where slug='golf-test')#-'{buggies,settings,price9}' where slug='haugaland-golf';
select md5(booking_rules::text||module_overrides::text) ekte from tenants where slug='haugaland-golf' \gset

\echo --- Hva man kan velge
select pg_temp.sjekk('9 og 18 hull hos testkunden', (select array_agg((v->>'hull')::int order by v->>'hull') from jsonb_array_elements(public_clubkey_golfbil('golf-test',(current_date+3)::text)->'valg') v)=array[18,9]);
select pg_temp.sjekk('9 hull: to og en halv time, 250 kr', (pg_temp.valg('golf-test',3,9)->>'minutter')='150' and (pg_temp.valg('golf-test',3,9)->>'pris')::numeric=250);
select pg_temp.sjekk('bare 18 hull når klubben ikke har satt 9', pg_temp.valg('klubb-b',3,9) is null and pg_temp.valg('klubb-b',3,18) is not null);
select pg_temp.sjekk('9 hull kan starte senere enn 18', pg_temp.fri('golf-test',3,18,'17:30') is null and pg_temp.fri('golf-test',3,9,'17:30')=4 and pg_temp.fri('golf-test',3,9,'18:00') is null);
select pg_temp.sjekk('klubb uten appen får ingenting', public_clubkey_golfbil('haugaland-golf',(current_date+3)::text)->>'enabled'='false');
select pg_temp.sjekk('ugyldig dag', public_clubkey_golfbil('golf-test','x')->>'enabled'='false' and public_clubkey_golfbil('golf-test',null)->>'enabled'='false');

\echo --- Booking
select pg_temp.book('golf-test',3,'10:00',9,'401') n \gset
select pg_temp.book('golf-test',3,'10:00',18,'402') a \gset
select pg_temp.sjekk('9 hull: tid, pris og tittel', :'n'::jsonb->>'ok'='true' and (:'n'::jsonb->>'belop_ore')='25000' and :'n'::jsonb->>'tittel'='Golfbil 1, 9 hull'
  and (:'n'::jsonb->>'slutter')::timestamptz-(:'n'::jsonb->>'starter')::timestamptz=interval '150 minutes');
select pg_temp.sjekk('18 hull: klubbens vanlige leie', (:'a'::jsonb->>'belop_ore')::int=(select (booking_rules->'buggies'->'settings'->>'price')::int*100 from tenants where slug='golf-test')
  and :'a'::jsonb->>'tittel'='Golfbil 2, 18 hull' and (:'a'::jsonb->>'slutter')::timestamptz-(:'a'::jsonb->>'starter')::timestamptz=interval '5 hours');
select pg_temp.sjekk('klubben ser hva som er booket', pg_temp.bil('golf-test',:'n')->>'note'='9 hull' and pg_temp.bil('golf-test',:'n')->>'end'='12:30' and pg_temp.bil('golf-test',:'a')->>'hull'='18');
select pg_temp.sjekk('bilen er ledig igjen etter ni hull', pg_temp.fri('golf-test',3,9,'12:00')=2 and pg_temp.fri('golf-test',3,9,'12:30')=3 and pg_temp.fri('golf-test',3,9,'15:00')=4);
select pg_temp.sjekk('18 hull er det samme som nettsiden viser', (select bool_and(pg_temp.valg('golf-test',d,18)->'slots'=public_get_buggy_availability('golf-test',(current_date+d)::text)->'slots') from generate_series(0,5) d));
select pg_temp.sjekk('nettsiden får ikke en opptatt bil', x.ok) from (select (public_book_buggy('golf-test',(current_date+3)::text,'11:00','Fra Nettsiden','403','')->>'cartNo')='3' ok) x;
select pg_temp.sjekk('og appen ser den fra nettsiden', pg_temp.fri('golf-test',3,9,'11:00')=1);
select pg_temp.sjekk('siste bil', pg_temp.book('golf-test',3,'11:00',9,'404')->>'tittel'='Golfbil 4, 9 hull');
select pg_temp.sjekk('tomt', pg_temp.book('golf-test',3,'11:00',9,'405')->>'error' like 'Ingen ledig%');

\echo --- Avvises
select pg_temp.sjekk('samme person, samme tid', pg_temp.book('golf-test',3,'10:00',9,'401')->>'error' like 'Du har allerede%');
select pg_temp.sjekk('9 hull der klubben ikke har det', pg_temp.book('klubb-b',3,'10:00',9,'401')->>'ok'='false');
select pg_temp.sjekk('andre antall hull', pg_temp.book('golf-test',4,'10:00',27,'401')->>'ok'='false' and pg_temp.book('golf-test',4,'10:00',null,'401')->>'ok'='false');
select pg_temp.sjekk('utenfor åpningstiden', pg_temp.book('golf-test',4,'18:00',9,'401')->>'ok'='false' and pg_temp.book('golf-test',4,'07:30',9,'401')->>'ok'='false' and pg_temp.book('golf-test',4,'16:00',18,'401')->>'ok'='false');
select pg_temp.sjekk('mellom starttidene', pg_temp.book('golf-test',4,'10:10',9,'401')->>'ok'='false');
select pg_temp.sjekk('i går', pg_temp.book('golf-test',-1,'10:00',9,'401')->>'ok'='false');
select pg_temp.sjekk('uten kontakt', pg_temp.book('golf-test',4,'10:00',9,'')->>'ok'='false');
select pg_temp.sjekk('klubb uten appen', pg_temp.book('haugaland-golf',4,'10:00',18,'401')->>'ok'='false');
delete from public_rate_limits;
select pg_temp.sjekk('høyst fem forsøk', (select count(*) from generate_series(1,7) i where public_clubkey_book_golfbil_hull('golf-test',(current_date+9)::text,'10:00',9,'Test Person',(500+i)::text,'')->>'error' like 'For mange%')=2);

\echo --- To klubber holdes adskilt
select pg_temp.book('klubb-b',3,'10:00',18,'401') b \gset
select pg_temp.sjekk('B sine biler er sine egne', :'b'::jsonb->>'tittel'='Golfbil 1' and (:'b'::jsonb->>'belop_ore')='37500');
select pg_temp.sjekk('uten valg er bookingen som før', not (pg_temp.bil('klubb-b',:'b') ? 'hull') and not (pg_temp.bil('klubb-b',:'b') ? 'note'));
select pg_temp.sjekk('B kan ikke avbestille hos A', public_clubkey_avbestill('klubb-b',(:'n'::jsonb->>'id')::uuid,:'n'::jsonb->>'nokkel')->>'ok'='false');
select pg_temp.sjekk('avbestilt, og bilen er ledig igjen', public_clubkey_avbestill('golf-test',(:'n'::jsonb->>'id')::uuid,:'n'::jsonb->>'nokkel')->>'ok'='true' and pg_temp.fri('golf-test',3,9,'10:00')=1);

\echo --- Lading, tilgang og de andre klubbene
update tenants set booking_rules=jsonb_set(booking_rules,'{buggies,settings,chargeHours}','1') where slug='golf-test';
select pg_temp.book('golf-test',6,'08:00',9,'601') l \gset
select pg_temp.sjekk('bilen lader etterpå', pg_temp.fri('golf-test',6,9,'11:00')=3 and pg_temp.fri('golf-test',6,9,'11:30')=4);
select pg_temp.sjekk('lading er likt med nettsiden', pg_temp.valg('golf-test',6,18)->'slots'=public_get_buggy_availability('golf-test',(current_date+6)::text)->'slots');
update tenants set booking_rules=jsonb_set(jsonb_set(booking_rules,'{buggies,settings,close}','"00:00"'),'{buggies,settings,slotMinutes}','null') where slug='golf-test';
select pg_temp.sjekk('åpent til midnatt er likt med nettsiden', pg_temp.valg('golf-test',6,18)->'slots'=public_get_buggy_availability('golf-test',(current_date+6)::text)->'slots');
select pg_temp.sjekk('bare de to åpne funksjonene kan kalles', has_function_privilege('anon','public_clubkey_golfbil(text,text)','execute') and has_function_privilege('anon','public_clubkey_book_golfbil_hull(text,text,text,integer,text,text,text)','execute')
  and not has_function_privilege('anon','clubkey_golfbil_oppsett(text)','execute') and not has_function_privilege('authenticated','clubkey_golfbil_ledige(jsonb,text,integer,integer,integer)','execute'));
select pg_temp.sjekk('den ekte klubben er urørt', md5(booking_rules::text||module_overrides::text)=:'ekte') from tenants where slug='haugaland-golf';
