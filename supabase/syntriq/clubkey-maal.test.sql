-- Test av mål og premier i en TOM lokal database med to klubber (aldri mot portalen). Rekkefølge: clubkey, golf-test, betalingsterminal,
-- clubkey-betaling, clubkey-butikk, clubkey-gebyr, clubkey-konto, clubkey-medlem, golf-biler, clubkey-maal (to ganger).
-- Datoene er faste (2027), fordi testen prøver månedsskifter og ukedager. Kjøres den etter 31. januar 2027, må de flyttes frem.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
create function pg_temp.nekt(navn text, q text, m text) returns void language plpgsql as $$
begin execute q; raise exception 'FEIL: % slapp gjennom', navn; exception when others then if sqlerrm like 'FEIL:%' or sqlerrm not like '%' || m || '%' then raise exception 'FEIL: % (%)', navn, sqlerrm; end if; raise notice 'ok: %', navn; end $$;
insert into tenants(slug,name,business,stage,module_overrides,booking_rules) select 'klubb-b','Klubb B','golf','demo',module_overrides,booking_rules from tenants where slug='golf-test';
insert into golf_modul_poster(tenant_id,modul,type,tittel,data,offentlig,sortering) select b.id,p.modul,p.type,p.tittel,p.data,p.offentlig,p.sortering from golf_modul_poster p, tenants b where b.slug='klubb-b' and p.tenant_id=(select id from tenants where slug='golf-test');
insert into betalingsterminal_produkter(tenant_id,navn,antall_baller,pris_ore,aktiv,sortering) select id,'B-bøtte',10,3000,true,1 from tenants where slug='klubb-b';
insert into stripe_tilkoblinger(tenant_id,live,konto,klar) select id,false,'acct_'||case slug when 'golf-test' then 'A' else 'B' end,true from tenants where slug in ('golf-test','klubb-b');
insert into betalingsterminaler(tenant_id,navn,nokkel_hash,salg_aapent) select id,'Maskin',betalingsterminal_hash(repeat(case slug when 'golf-test' then 'a' else 'b' end,40)),true from tenants where slug in ('golf-test','klubb-b');
insert into golf_butikk(tenant_id) select id from tenants where slug in ('golf-test','klubb-b') on conflict do nothing;
select id a from tenants where slug='golf-test' \gset
select id b from tenants where slug='klubb-b' \gset
select id sim from golf_modul_poster where tenant_id=:'a' and data->>'slag'='simulator' order by sortering limit 1 \gset
select id simb from golf_modul_poster where tenant_id=:'b' and data->>'slag'='simulator' order by sortering limit 1 \gset
select id pro from golf_modul_poster where tenant_id=:'a' and data->>'slag'='instruktor' limit 1 \gset
select id kurv from betalingsterminal_produkter where tenant_id=:'a' order by sortering limit 1 \gset
select id kurvb from betalingsterminal_produkter where tenant_id=:'b' \gset
select md5(string_agg(booking_rules::text||module_overrides::text,'')) alt from tenants where slug='haugaland-golf' \gset

-- Fem personer: kari og per i A, lise i B, ola er ikke bekreftet, eva er i begge klubbene.
insert into clubkey_kontoer(id,navn) select ('00000000-0000-4000-8000-00000000000'||n)::uuid,x from unnest(array['Kari','Per','Lise','Ola','Eva']) with ordinality u(x,n);
insert into clubkey_konto_okter(token_hash,konto_id) select lower(navn),id from clubkey_kontoer;
insert into clubkey_medlemskap(konto_id,tenant_id,status) select id,:'a',case navn when 'Ola' then 'venter' else 'bekreftet' end from clubkey_kontoer where navn<>'Lise';
insert into clubkey_medlemskap(konto_id,tenant_id,status) select id,:'b','bekreftet' from clubkey_kontoer where navn in ('Lise','Eva');
\set kari '00000000-0000-4000-8000-000000000001'
\set per '00000000-0000-4000-8000-000000000002'
\set eva '00000000-0000-4000-8000-000000000005'

-- Hjelpere. Klokkeslett i norsk tid. En booking legges i kontoen slik telefonen gjør det (clubkey_konto_synk).
create function pg_temp.kl(t text) returns timestamptz language sql stable as $$ select t::timestamp at time zone 'Europe/Oslo' $$;
create function pg_temp.legg(hvem text, slug text, k jsonb) returns uuid language plpgsql as $$ begin
  if (k->>'ok') is distinct from 'true' then raise exception 'FEIL: booking %', k; end if;
  perform clubkey_konto_synk(hvem, jsonb_build_array(jsonb_build_object('slug',slug,'id',k->>'id','nokkel_hash',encode(sha256(convert_to(k->>'nokkel','UTF8')),'hex'),'kryptert','x')));
  perform 1 from clubkey_konto_bestillinger where bestilling_id=(k->>'id')::uuid; if not found then raise exception 'FEIL: ikke i kontoen'; end if;
  return (k->>'id')::uuid; end $$;
create function pg_temp.betal(p_id uuid, p_ref text) returns text language plpgsql as $$ declare p uuid; t uuid; begin
  insert into clubkey_betalinger(tenant_id,bestilling_id,konto,live,belop_ore,okt) select tenant_id,id,'acct_'||(select case t2.slug when 'golf-test' then 'A' else 'B' end from tenants t2 where t2.id=clubkey_bestillinger.tenant_id),false,belop_ore,'cs_'||p_ref from clubkey_bestillinger where id=p_id returning id into p;
  return clubkey_betaling_betalt(p,(select belop_ore from clubkey_betalinger where id=p),p_ref); end $$;
-- En simulator- eller protime på et bestemt tidspunkt, også tilbake i tid (portalens egen booking tar bare fremtiden).
create function pg_temp.time(hvem text, slug text, post uuid, fra timestamptz, betalt boolean default true) returns uuid language plpgsql as $$
declare t uuid := (select id from tenants x where x.slug=$2); s uuid; v uuid; begin
  insert into golf_modul_paameldinger(tenant_id,post_id,modul,navn,starter,slutter,status,betaling_status,belop_ore,kilde) values (t,post,'sim','Test Person',fra,fra+interval '1 hour','bekreftet','ubetalt',25000,'web') returning id into s;
  v := pg_temp.legg(hvem,slug,clubkey_kvittering(t,'tid',s::text,'Simulator',fra,fra+interval '1 hour',25000));
  if betalt then perform pg_temp.betal(v,'pi_'||v); end if; return v; end $$;
create function pg_temp.botte(hvem text, slug text) returns uuid language plpgsql as $$ declare v uuid; begin
  v := pg_temp.legg(hvem,slug,clubkey_baller_bestill(slug,(select id from betalingsterminal_produkter where tenant_id=(select id from tenants x where x.slug=$2) order by sortering limit 1),gen_random_uuid()::text));
  perform pg_temp.betal(v,'pi_'||v); return v; end $$;
-- Koden tastes på maskinen, og maskinen melder levert.
create function pg_temp.los(k text, levert boolean default true, nokkel text default 'a') returns jsonb language plpgsql as $$ declare i text := gen_random_uuid()::text; r jsonb; begin
  r := public_betalingsterminal_kode(repeat(nokkel,40),i,k); if levert and r->>'ok'='true' then perform public_betalingsterminal_levert(repeat(nokkel,40),i,true); end if; return r; end $$;
create function pg_temp.kode(b uuid) returns text language sql as $$ select k.kode from betalingsterminal_koder k join clubkey_bestillinger x on x.ref=k.id::text where x.id=b $$;
create function pg_temp.pr(k uuid, t uuid, s text default 'tilgjengelig') returns bigint language sql as $$ select count(*) from golf_maal_tildelt where konto_id=k and tenant_id=t and status=s $$;
create function pg_temp.gjort(k uuid, t uuid, m uuid) returns bigint language sql as $$ select count(*) from golf_maal_treff(m,(select id from golf_maal_deltakere where konto_id=k and tenant_id=t)) $$;

\echo --- Av til klubben har slått det på
select pg_temp.sjekk('av', clubkey_maal('kari','golf-test','hent')->>'aktiv'='false' and clubkey_maal('kari','haugaland-golf','hent')->>'aktiv'='false');
select pg_temp.sjekk('ugyldig økt', clubkey_maal('feil','golf-test','hent') is null);
update tenants set module_overrides=module_overrides||'{"golf_maal":true}' where slug in ('golf-test','klubb-b');
select pg_temp.sjekk('på', clubkey_maal('kari','golf-test','hent')->>'aktiv'='true');

\echo --- Startmålene
insert into golf_maal_premier(tenant_id,navn,type,produkt_id,antall,gyldig_dager) values (:'a','1 bøtte','baller',:'kurv',1,30) returning id botte \gset
insert into golf_maal_premier(tenant_id,navn,type,produkt_id,antall,gyldig_dager) values (:'b','1 bøtte','baller',:'kurvb',1,30) returning id botteb \gset
insert into golf_maal_pakker(tenant_id,type,navn,hovedpremie_id) values (:'a','start','Kom i gang',:'botte') returning id start \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,sortering) values (:'a',:'start','Bøtte','baller',1) returning id s1 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,sortering) values (:'a',:'start','Simulator','simulator',2) returning id s2 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,sortering) values (:'a',:'start','Golfbil','golfbil',3) returning id s3 \gset
select golf_maal_sett_status(:'a',:'start','publisert');
select pg_temp.sjekk('ikke bekreftet medlem får ikke bli med', clubkey_maal('ola','golf-test','bli_med')->>'med'='false');
select pg_temp.sjekk('Kari er ikke med før hen sier ja', clubkey_maal('kari','golf-test','hent')->>'med'='false');
select pg_temp.time('kari','golf-test',:'sim',now()-interval '3 days') foer \gset
select pg_temp.sjekk('Kari blir med', clubkey_maal('kari','golf-test','bli_med')->>'med'='true');
select pg_temp.sjekk('det som var før, teller ikke og lagres ikke', (select count(*) from golf_maal_hendelser)=0);
-- Deretter flyttes innmeldingen bakover, så testen kan bruke datoer i 2026 og 2027.
update golf_maal_deltakere set fra=pg_temp.kl('2026-01-01 00:00');
delete from clubkey_konto_bestillinger where bestilling_id=:'foer';
select pg_temp.botte('kari','golf-test') k1 \gset
select pg_temp.sjekk('kjøpt, ikke løst ut: venter', clubkey_maal('kari','golf-test','hent')->'pakker'->0->'maal'->0->>'status'='venter');
select pg_temp.los(pg_temp.kode(:'k1'),false) \gset x
select pg_temp.sjekk('maskinen har ikke meldt levert: venter', clubkey_maal('kari','golf-test','hent')->'pakker'->0->'maal'->0->>'status'='venter');
update betalingsterminal_salg set status='levert', levert_tid=now();
select pg_temp.sjekk('levert: fullført', clubkey_maal('kari','golf-test','hent')->'pakker'->0->'maal'->0->>'status'='fullfort');
select pg_temp.time('kari','golf-test',:'sim',now()+interval '2 hours') s \gset
select pg_temp.sjekk('ny booking vises straks som venter', clubkey_maal('kari','golf-test','hent')->'pakker'->0->'maal'->1->>'status'='venter');
select golf_maal_synk(:'a',null,now()+interval '4 hours');
select pg_temp.sjekk('hukes av når tiden er over', pg_temp.gjort(:'kari',:'a',:'s2')=1 and pg_temp.pr(:'kari',:'a')=0);
select pg_temp.legg('kari','golf-test',public_clubkey_book_golfbil('golf-test',(current_date+1)::text,'08:30','Test Person','400','a@b.no')) g \gset
select golf_maal_synk(:'a',null,now()+interval '3 days');
select pg_temp.sjekk('ubetalt golfbil teller ikke', pg_temp.gjort(:'kari',:'a',:'s3')=0);
insert into golf_bil_utlevering(tenant_id,booking_id) select :'a',ref from clubkey_bestillinger where id=:'g';
select golf_maal_synk(:'a',null,now()+interval '3 days'), golf_maal_synk(:'a',null,now()+interval '3 days'), golf_maal_synk(:'a',null,now()+interval '3 days',true);
select pg_temp.sjekk('utlevert golfbil teller, og bøtta deles ut én gang', pg_temp.pr(:'kari',:'a')=1 and (select count(*) from golf_maal_tildelt)=1);
select pg_temp.sjekk('hver kilde står én gang', (select count(*)=count(distinct kilde) and count(*)=3 from golf_maal_hendelser));
select pg_temp.nekt('samme kilde to ganger', format('insert into golf_maal_hendelser(tenant_id,deltaker_id,kilde,type,tid,status) select tenant_id,deltaker_id,kilde,type,tid,status from golf_maal_hendelser limit 1'), 'duplicate key');
select x->>'kode' gratis from jsonb_array_elements(golf_maal_min(:'kari',:'a',now()+interval '3 days')->'premier') x \gset
select pg_temp.sjekk('koden virker på maskinen, bare i klubben', pg_temp.los(:'gratis',true,'b')->>'ok'='false' and pg_temp.los(:'gratis')->>'ok'='true' and pg_temp.los(:'gratis')->>'ok'='false');
select golf_maal_synk(:'a',null,now()+interval '3 days');
select pg_temp.sjekk('brukt premie står som brukt, og bøtta teller ikke som kjøp', pg_temp.pr(:'kari',:'a','brukt')=1 and pg_temp.gjort(:'kari',:'a',:'s1')=1 and golf_maal_min(:'kari',:'a',now()+interval '3 days')->'premier'->0->'kode'='null');

\echo --- Månedspakken: ukedager, klokkeslett, ulike dager, månedsskifte
insert into golf_maal_premier(tenant_id,navn,type,antall,gyldig_dager,bruk_ukedager,bruk_fra,bruk_til) values (:'a','1 time simulator','simulator',60,30,'{1,2,3,4,5}','08:00','15:00') returning id simtime \gset
insert into golf_maal_quiz(tenant_id,navn,sporsmal,krav) values (:'a','Regelquiz','[{"tekst":"En?","svar":["a","b"],"riktig":1,"forklaring":"Derfor"},{"tekst":"To?","svar":["a","b"],"riktig":0}]',2) returning id quiz \gset
insert into golf_innsjekk_skjermer(tenant_id,navn,kode,kode_utloper) values (:'a','Klubbhuset','ABC123',now()+interval '10 minutes'),(:'b','B-huset','DEF456',now()+interval '10 minutes');
select public_innsjekk_koble('abc-123')->>'nokkel' skjerm, public_innsjekk_koble('DEF456')->>'nokkel' skjermb \gset
select pg_temp.sjekk('koden til skjermen virker én gang', public_innsjekk_koble('ABC123')->>'ok'='false');
insert into golf_maal_pakker(tenant_id,type,navn,merke,fra,til,delkrav,delpremie_id,hovedpremie_id) values (:'a','maaned','Januar','Januar 2027','2027-01-01','2027-01-31',2,:'botte',:'simtime') returning id jan \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,antall,sortering) values (:'a',:'jan','Simulator 2 ganger','simulator',2,1) returning id j1 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,ukedager,sortering) values (:'a',:'jan','Mandag–tirsdag','simulator','{1,2}',2) returning id j2 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,antall,telles,sortering) values (:'a',:'jan','Innsjekk 2 dager','innsjekk',2,'dager',3) returning id j3 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,quiz_id,sortering) values (:'a',:'jan','Quiz','quiz',:'quiz',4) returning id j4 \gset
select golf_maal_sett_status(:'a',:'jan','publisert');
select clubkey_maal('per','golf-test','bli_med') \gset x
update golf_maal_deltakere set fra=pg_temp.kl('2026-01-01 00:00');
-- 31. januar 2027 er en søndag. 1. februar en mandag.
select pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2026-12-31 23:00')) p0, pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-01-01 00:00')) p1, pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-01-31 23:00')) p2, pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-02-01 00:00')) p3 \gset
select golf_maal_synk(:'a',:'per',pg_temp.kl('2027-01-31 23:59'));
select pg_temp.sjekk('siste time i januar er ikke over', pg_temp.gjort(:'per',:'a',:'j1')=1);
select golf_maal_synk(:'a',:'per',pg_temp.kl('2027-02-01 05:00'));
select pg_temp.sjekk('måneden følger norsk tid: 1. og 31. januar teller, 31. desember og 1. februar ikke', pg_temp.gjort(:'per',:'a',:'j1')=2);
select pg_temp.sjekk('mandag 1. februar teller ikke i januar', pg_temp.gjort(:'per',:'a',:'j2')=0 and pg_temp.pr(:'per',:'a')=0);
select pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-01-05 10:00')) p4 \gset
select golf_maal_synk(:'a',:'per',pg_temp.kl('2027-02-01 05:00'));
select pg_temp.sjekk('tirsdag teller, og 2 av 4 gir delpremien', pg_temp.gjort(:'per',:'a',:'j2')=1 and pg_temp.pr(:'per',:'a')=1);

\echo --- Innsjekk og quiz
select hemmelighet h from golf_innsjekk_skjermer where tenant_id=:'a' \gset
select hemmelighet hb from golf_innsjekk_skjermer where tenant_id=:'b' \gset
create function pg_temp.inn(k uuid, t uuid, h text, naar timestamptz, visst timestamptz default null) returns text language sql as $$ select coalesce(r->>'feil','ny='||(r->>'ny')) from golf_maal_innsjekk(k,t,golf_innsjekk_kode(h,coalesce(visst,naar)),naar) r $$;
select pg_temp.sjekk('skjermen viser koden som gjelder nå', public_innsjekk_skjerm(:'skjerm')->>'kode'=golf_innsjekk_kode(:'h',now()) and public_innsjekk_skjerm('feil')->>'ok'='false' and public_innsjekk_skjerm(:'skjermb')->>'slug'='klubb-b');
select pg_temp.sjekk('innsjekk', pg_temp.inn(:'per',:'a',:'h',pg_temp.kl('2027-01-10 12:00'))='ny=true');
select pg_temp.sjekk('høyst én per dag', pg_temp.inn(:'per',:'a',:'h',pg_temp.kl('2027-01-10 23:59'))='ny=false' and pg_temp.gjort(:'per',:'a',:'j3')=1);
select pg_temp.sjekk('to minutter gammel kode', pg_temp.inn(:'per',:'a',:'h',pg_temp.kl('2027-01-11 12:02'),pg_temp.kl('2027-01-11 12:00'))='gammel');
select pg_temp.sjekk('koden til B virker ikke i A', pg_temp.inn(:'per',:'a',:'hb',pg_temp.kl('2027-01-11 12:00'))='gammel');
select pg_temp.sjekk('Ola er ikke bekreftet', pg_temp.inn('00000000-0000-4000-8000-000000000004',:'a',:'h',pg_temp.kl('2027-01-11 12:00'))='ikke_med');
select pg_temp.sjekk('ny dag kl. 00:00 norsk tid', pg_temp.inn(:'per',:'a',:'h',pg_temp.kl('2027-01-11 00:00'))='ny=true');
select pg_temp.sjekk('fasiten sendes ikke med spørsmålene', clubkey_maal('per','golf-test','quiz',jsonb_build_object('quiz',:'quiz'))->>'krav'='2' and clubkey_maal('per','golf-test','quiz',jsonb_build_object('quiz',:'quiz'))::text !~ 'riktig|Derfor');
create function pg_temp.svar(k uuid, t uuid, q uuid, s jsonb, naar timestamptz) returns jsonb language sql as $$ select golf_maal_quiz_svar(k,t,q,s,naar) $$;
select pg_temp.svar(:'per',:'a',:'quiz','[1,1]',pg_temp.kl('2027-01-12 12:00')) q1 \gset
select pg_temp.sjekk('ikke bestått, og fasiten røpes ikke', :'q1'::jsonb->>'bestatt'='false' and :'q1'::jsonb->>'riktige'='1' and :'q1'::jsonb->'fasit'='null' and pg_temp.pr(:'per',:'a')=1);
select pg_temp.sjekk('quizen til A kan ikke tas i B, og ikke etter fristen', pg_temp.svar(:'per',:'b',:'quiz','[1,0]',pg_temp.kl('2027-01-12 12:00'))->>'ok'='false' and pg_temp.svar(:'per',:'a',:'quiz','[1,0]',pg_temp.kl('2027-02-12 12:00'))->>'ok'='false');
select pg_temp.sjekk('bestått', pg_temp.svar(:'per',:'a',:'quiz','[1,0]',pg_temp.kl('2027-01-12 12:00'))->'fasit'->0->>'forklaring'='Derfor');
select golf_maal_synk(:'a',:'per',pg_temp.kl('2027-02-01 05:00'));
select pg_temp.sjekk('hele pakken: del- og hovedpremie', pg_temp.pr(:'per',:'a')=2 and (select count(*) from golf_maal_tildelt where konto_id=:'per' and type='simulator' and rest=60)=1);
select pg_temp.sjekk('merket', golf_maal_min(:'per',:'a',pg_temp.kl('2027-02-01 05:00'))->'merker'='["Januar 2027"]');

\echo --- Sesongmål: måneder og bøtter
insert into golf_maal_premier(tenant_id,navn,type,produkt_id,antall,gyldig_dager) values (:'a','5 bøtter','baller',:'kurv',5,60) returning id fem \gset
insert into golf_maal_premier(tenant_id,navn,type,maks_antall,gyldig_dager) values (:'a','Caps 2027','annet',1,60) returning id caps \gset
insert into golf_maal_pakker(tenant_id,type,navn,fra,til) values (:'a','sesong','Sesongen 2027','2027-01-01','2027-12-31') returning id sesong \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,antall,premie_id,sortering) values (:'a',:'sesong','3 timer','simulator',3,:'fem',1) returning id z1 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,antall,premie_id,sortering) values (:'a',:'sesong','1 månedspakke','pakker',1,:'caps',2) returning id z2 \gset
select golf_maal_sett_status(:'a',:'sesong','publisert');
select golf_maal_synk(:'a',:'per',pg_temp.kl('2027-02-02 05:00'));
select pg_temp.sjekk('samme time teller i måned og sesong, 5 bøtter er 5 koder', pg_temp.gjort(:'per',:'a',:'z1')=4 and (select count(distinct kode_id) from golf_maal_tildelt where grunnlag='maal:'||:'z1')=5);
select pg_temp.sjekk('fullført månedspakke teller i sesongen', pg_temp.gjort(:'per',:'a',:'z2')=1 and pg_temp.pr(:'per',:'a')=8);

\echo --- Refusjon og avbestilling
select clubkey_betaling_refundert('acct_A','pi_'||:'p4');
select golf_maal_synk(:'a',null,pg_temp.kl('2027-02-02 06:00'));
select pg_temp.sjekk('refundert: tirsdagen, merket og premiene er borte', pg_temp.gjort(:'per',:'a',:'j2')=0 and golf_maal_min(:'per',:'a',pg_temp.kl('2027-02-02 06:00'))->'merker'='[]'
  and (select array_agg(status order by grunnlag) from golf_maal_tildelt where grunnlag in ('pakke:'||:'jan'||':hoved','maal:'||:'z2'))='{sperret,sperret}');
select pg_temp.sjekk('det som fortsatt er nådd, står', (select count(*) from golf_maal_tildelt where konto_id=:'per' and status='tilgjengelig')=6 and pg_temp.gjort(:'per',:'a',:'z1')=3);
select clubkey_betaling_refundert('acct_A','pi_'||:'p2');
select golf_maal_synk(:'a',null,pg_temp.kl('2027-02-02 06:00'));
select pg_temp.sjekk('kodene til de fem bøttene er sperret på maskinen', (select count(*) from golf_maal_tildelt t join betalingsterminal_koder k on k.id=t.kode_id where t.grunnlag='maal:'||:'z1' and t.status='sperret' and k.utloper<=pg_temp.kl('2027-02-02 06:00'))=5);
select pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-01-26 10:00')) p5 \gset
select golf_maal_synk(:'a',null,pg_temp.kl('2027-02-02 07:00'));
select pg_temp.sjekk('en ny time gir premiene tilbake, ikke flere', pg_temp.pr(:'per',:'a')=8 and (select count(*) from golf_maal_tildelt where konto_id=:'per')=8);
select kode bk from golf_maal_tildelt t join betalingsterminal_koder k on k.id=t.kode_id where grunnlag='pakke:'||:'jan'||':del' \gset
update betalingsterminal_koder set brukt=1 where kode=:'bk';
update golf_modul_paameldinger set status='avmeldt' where id in (select ref::uuid from clubkey_bestillinger where id in (:'p5',:'p1'));
select golf_maal_synk(:'a',null,pg_temp.kl('2027-02-02 08:00'));
select pg_temp.sjekk('klubben melder av: sperret, men en brukt premie står som brukt', pg_temp.pr(:'per',:'a','brukt')=1 and pg_temp.pr(:'per',:'a')=0 and pg_temp.pr(:'per',:'a','sperret')=7);

\echo --- Protime, kurs og butikk
insert into golf_maal_pakker(tenant_id,type,navn,fra,til) values (:'a','maaned','Høst','2027-04-01','2027-04-30') returning id host \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,sortering) values (:'a',:'host','Kurs eller protime','kurs_protime',1) returning id h1 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,sortering) values (:'a',:'host','Butikk','butikk',2) returning id h2 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,til_kl,sortering) values (:'a',:'host','Før kl. 10','simulator','10:00',3) returning id h3 \gset
select golf_maal_sett_status(:'a',:'host','publisert');
select pg_temp.legg('kari','golf-test',public_clubkey_book_kurs('golf-test','test-vtg-1','Test Person','400','a@b.no')) ku \gset
select golf_maal_synk(:'a',null,pg_temp.kl('2027-04-20 12:00'));
select pg_temp.sjekk('ubetalt kurs teller ikke', pg_temp.gjort(:'kari',:'a',:'h1')=0);
select pg_temp.betal(:'ku','pi_ku') \gset x
select golf_maal_synk(:'a',null,pg_temp.kl('2027-04-17 23:00'));
select pg_temp.sjekk('ikke samme dag', pg_temp.gjort(:'kari',:'a',:'h1')=0);
select pg_temp.time('per','golf-test',:'pro',pg_temp.kl('2027-04-05 12:00')) x1, pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-04-06 10:00')) x2, pg_temp.time('per','golf-test',:'sim',pg_temp.kl('2027-04-07 09:00'),false) x3 \gset
insert into golf_butikk_ordre(tenant_id,nr,status,sted,anledning,navn,telefon,epost,belop_ore) values (:'a',901,'ny','clubkey','naa','x','x','x',5000) returning id o1 \gset
select pg_temp.legg('per','golf-test',clubkey_kvittering(:'a','butikk',:'o1','Kjøp',null,null,5000)) bo \gset
update golf_butikk_ordre set hentes=pg_temp.kl('2027-04-08 12:00') where id=:'o1';
select golf_maal_synk(:'a',null,pg_temp.kl('2027-04-20 12:00'));
select pg_temp.sjekk('kurs dagen etter, og protime, teller', pg_temp.gjort(:'kari',:'a',:'h1')=1 and pg_temp.gjort(:'per',:'a',:'h1')=1);
select pg_temp.sjekk('kl. 10 er ikke før kl. 10, og ubetalt teller ikke', pg_temp.gjort(:'per',:'a',:'h3')=0);
select pg_temp.sjekk('kjøp som ikke er betalt, venter', pg_temp.gjort(:'per',:'a',:'h2')=0 and (select status from golf_maal_hendelser where kilde='bestilling:'||:'bo')='venter');
update golf_modul_paameldinger set betaling_status='betalt' where id=(select ref::uuid from clubkey_bestillinger where id=:'x3');
update golf_butikk_ordre set status='hentet', betalt_hos_klubben=true, hentet_tid=pg_temp.kl('2027-04-08 13:00') where id=:'o1';
select golf_maal_synk(:'a',null,pg_temp.kl('2027-04-20 12:00'));
select pg_temp.sjekk('betalt hos klubben teller', pg_temp.gjort(:'per',:'a',:'h2')=1 and pg_temp.gjort(:'per',:'a',:'h3')=1);
delete from golf_modul_paameldinger where id=(select ref::uuid from clubkey_bestillinger where id=:'x3');
select golf_maal_synk(:'a',null,pg_temp.kl('2027-04-20 12:00'));
select pg_temp.sjekk('rydder klubben bort en gammel booking, står framgangen', pg_temp.gjort(:'per',:'a',:'h3')=1);

\echo --- En time betalt med premie teller ikke
select id prem from golf_maal_tildelt where konto_id=:'per' and type='simulator' \gset
insert into clubkey_bestillinger(tenant_id,nokkel_hash,type,ref,starter,slutter,belop_ore) select :'a','premie','tid',(select ref from clubkey_bestillinger where id=:'x2'),pg_temp.kl('2027-04-09 09:00'),pg_temp.kl('2027-04-09 10:00'),0 returning id gt \gset
insert into clubkey_konto_bestillinger values (:'gt',:'per','x'); insert into golf_maal_bruk values (:'gt',:'prem',60);
select golf_maal_synk(:'a',null,pg_temp.kl('2027-04-20 12:00'));
select pg_temp.sjekk('gratis time er ikke i loggen', not exists (select 1 from golf_maal_hendelser where kilde='bestilling:'||:'gt'));

\echo --- Utløp, innløsing og maks antall
insert into golf_maal_pakker(tenant_id,type,navn,fra,til,hovedpremie_id) values (:'a','maaned','Mai','2027-05-01','2027-05-31',:'caps') returning id mai \gset
insert into golf_maal(tenant_id,pakke_id,navn,type) values (:'a',:'mai','Innsjekk','innsjekk');
select golf_maal_sett_status(:'a',:'mai','publisert');
select pg_temp.inn(:'kari',:'a',:'h',pg_temp.kl('2027-05-02 12:00')), pg_temp.inn(:'per',:'a',:'h',pg_temp.kl('2027-05-02 12:01')) \gset x
select pg_temp.sjekk('bare én caps: Kari fikk den', (select array_agg(konto_id) from golf_maal_tildelt where type='annet' and status='tilgjengelig')=array[:'kari'::uuid]);
select id cid, qr, utloper cut from golf_maal_tildelt where type='annet' and status='tilgjengelig' \gset
select pg_temp.sjekk('gyldig ut den siste dagen, i norsk tid', :'cut'::timestamptz=pg_temp.kl('2027-07-02 00:00'));
select pg_temp.sjekk('utløpt i appen, uten kode', x->>'status'='utlopt' and x->'kode'='null') from jsonb_array_elements(golf_maal_min(:'kari',:'a',pg_temp.kl('2027-07-02 00:00'))->'premier') x where x->>'type'='annet';
select pg_temp.sjekk('utløpt kan ikke løses inn', golf_maal_innlos(:'a',:'qr',null,pg_temp.kl('2027-07-02 00:00'))->>'feil'='utlopt');
select pg_temp.sjekk('klubb B kan ikke løse den inn', golf_maal_innlos(:'b',:'qr',null,pg_temp.kl('2027-05-03 12:00'))->>'feil'='ukjent');
select pg_temp.sjekk('løses inn én gang', golf_maal_innlos(:'a',:'qr',null,pg_temp.kl('2027-07-01 23:59'))->>'ok'='true' and golf_maal_innlos(:'a',:'qr',null,pg_temp.kl('2027-05-03 12:00'))->>'feil'='brukt');
update golf_maal_tildelt set status='tilgjengelig' where id=:'prem';
select pg_temp.sjekk('dagtid: tirsdag kl. 10, ikke kl. 15 og ikke søndag', golf_maal_kan_brukes(t,pg_temp.kl('2027-02-09 10:00')) and not golf_maal_kan_brukes(t,pg_temp.kl('2027-02-09 15:00')) and not golf_maal_kan_brukes(t,pg_temp.kl('2027-02-07 10:00'))) from golf_maal_tildelt t where id=:'prem';
select b2.kode uk from betalingsterminal_koder b2 where b2.id in (select kode_id from golf_maal_tildelt) and b2.brukt=0 limit 1 \gset
update betalingsterminal_koder set utloper=now()-interval '1 second' where kode=:'uk';
select pg_temp.sjekk('utløpt bøtte avvises av maskinen', pg_temp.los(:'uk')->>'error'='feil_kode');

\echo --- En publisert pakke kan bare bli snillere
select pg_temp.nekt('flere ganger', format('update golf_maal set antall=9 where id=%L',:'h1'), 'publisert');
select pg_temp.nekt('dager i stedet for ganger', format('update golf_maal set telles=''dager'' where id=%L',:'h1'), 'publisert');
select pg_temp.nekt('færre ukedager', format('update golf_maal set ukedager=''{1}'' where id=%L',:'h1'), 'publisert');
select pg_temp.nekt('tidligere klokkeslett', format('update golf_maal set til_kl=''09:00'' where id=%L',:'h3'), 'publisert');
select pg_temp.nekt('nytt mål', format('insert into golf_maal(tenant_id,pakke_id,navn,type) values (%L,%L,''x'',''golfbil'')',:'a',:'host'), 'publisert');
select pg_temp.nekt('slette mål', format('delete from golf_maal where id=%L',:'h1'), 'publisert');
select pg_temp.nekt('kortere frist', format('update golf_maal_pakker set til=''2027-04-10'' where id=%L',:'host'), 'publisert');
select pg_temp.nekt('fjerne premien', format('update golf_maal_pakker set hovedpremie_id=null where id=%L',:'mai'), 'publisert');
select pg_temp.nekt('kortere gyldighet', format('update golf_maal_premier set gyldig_dager=1 where id=%L',:'fem'), 'publisert');
select pg_temp.nekt('færre bøtter', format('update golf_maal_premier set antall=4 where id=%L',:'fem'), 'publisert');
select pg_temp.nekt('slette pakken', format('delete from golf_maal_pakker where id=%L',:'host'), 'publisert');
select pg_temp.nekt('vanskeligere quiz', format('update golf_maal_quiz set sporsmal=sporsmal||''[{}]'' where id=%L',:'quiz'), 'publisert');
update golf_maal set antall=1, til_kl='12:00', navn='Før kl. 12' where id=:'h3';
update golf_maal_pakker set til='2027-05-05', navn='Høsten' where id=:'host';
update golf_maal_premier set gyldig_dager=90, maks_antall=5 where id=:'caps';
select pg_temp.sjekk('snillere går bra', (select til_kl='12:00' from golf_maal where id=:'h3'));
select golf_maal_synk(:'a',null,pg_temp.kl('2027-05-04 12:00'),true);
select pg_temp.sjekk('flere caps: Per får sin', (select count(*) from golf_maal_tildelt where konto_id=:'per' and grunnlag='pakke:'||:'mai'||':hoved' and status='tilgjengelig')=1);

\echo --- Publisering: bare det klubben kan bekrefte
insert into golf_maal_pakker(tenant_id,type,navn,fra,til) values (:'b','maaned','B-pakke',current_date,current_date+30) returning id bp \gset
select pg_temp.nekt('tom pakke', format('select golf_maal_sett_status(%L,%L,''publisert'')',:'b',:'bp'), 'minst ett');
insert into golf_maal(tenant_id,pakke_id,navn,type) values (:'b',:'bp','Runde','runde') returning id br \gset
select pg_temp.nekt('GolfBox-runder er ikke koblet til', format('select golf_maal_sett_status(%L,%L,''publisert'')',:'b',:'bp'), 'Runde');
update golf_maal set type='baller', navn='Bøtte' where id=:'br';
delete from betalingsterminaler where tenant_id=:'b';
select pg_temp.nekt('baller uten maskin', format('select golf_maal_sett_status(%L,%L,''publisert'')',:'b',:'bp'), 'Bøtte');
update golf_maal set type='simulator' where id=:'br';
select pg_temp.nekt('A kan ikke publisere pakken til B', format('select golf_maal_sett_status(%L,%L,''publisert'')',:'a',:'bp'), 'Fant ikke');
select pg_temp.nekt('premien til A kan ikke brukes i B', format('update golf_maal_pakker set hovedpremie_id=%L where id=%L',:'caps',:'bp'), 'foreign key');
update golf_maal_pakker set hovedpremie_id=:'botteb' where id=:'bp';
select golf_maal_sett_status(:'b',:'bp','publisert');
select pg_temp.nekt('bare én startpakke', format('with p as (insert into golf_maal_pakker(tenant_id,type,navn) values (%L,''start'',''To'') returning id) insert into golf_maal(tenant_id,pakke_id,navn,type) select %L,id,''x'',''golfbil'' from p; select golf_maal_sett_status(%L,(select id from golf_maal_pakker where navn=''To''),''publisert'')',:'a',:'a',:'a'), 'allerede');

\echo --- Startmål avsluttes, og quizen brukes igjen
select golf_maal_sett_status(:'a',:'start','avsluttet');
insert into golf_maal_pakker(tenant_id,type,navn,hovedpremie_id) values (:'a','start','Ny start',:'botte') returning id start2 \gset
insert into golf_maal(tenant_id,pakke_id,navn,type) values (:'a',:'start2','Golfbil','golfbil') returning id n1 \gset
select golf_maal_sett_status(:'a',:'start2','publisert');
select golf_maal_synk(:'a',null,now()+interval '3 days',true);
select pg_temp.sjekk('ny startpakke: målet er nådd, men Kari får ikke startpremien en gang til', pg_temp.gjort(:'kari',:'a',:'n1')=1 and not exists (select 1 from golf_maal_tildelt where pakke_id=:'start2' and konto_id=:'kari'));
insert into golf_maal_pakker(tenant_id,type,navn,fra,til) values (:'a','maaned','Juni','2027-06-01','2027-06-30') returning id juni \gset
insert into golf_maal(tenant_id,pakke_id,navn,type,quiz_id) values (:'a',:'juni','Quiz','quiz',:'quiz') returning id q2 \gset
select golf_maal_sett_status(:'a',:'juni','publisert');
select pg_temp.sjekk('quizen fra januar teller ikke i juni', pg_temp.gjort(:'per',:'a',:'q2')=0);
select pg_temp.svar(:'per',:'a',:'quiz','[1,0]',pg_temp.kl('2027-06-03 12:00')), pg_temp.svar(:'per',:'a',:'quiz','[1,0]',pg_temp.kl('2027-06-03 13:00')) \gset x
select pg_temp.sjekk('men kan tas igjen, og teller én gang per dag', pg_temp.gjort(:'per',:'a',:'q2')=1 and pg_temp.gjort(:'per',:'a',:'j4')=1);

\echo --- Kunden avbestiller selv
select public_clubkey_book_golfbil('golf-test',(current_date+2)::text,'08:30','Test Person','400','a@b.no') av \gset
select pg_temp.legg('per','golf-test',:'av') avid \gset
select golf_maal_synk(:'a',:'per',now());
select pg_temp.sjekk('booket: venter', (select status from golf_maal_hendelser where kilde='bestilling:'||:'avid')='venter');
select public_clubkey_avbestill('golf-test',:'avid',:'av'::jsonb->>'nokkel')->>'ok' avok \gset
select golf_maal_synk(:'a',null,now()+interval '4 days');
select pg_temp.sjekk('avbestilt teller aldri, heller ikke når tiden er ute', :'avok'='true' and (select status from golf_maal_hendelser where kilde='bestilling:'||:'avid')='annullert' and pg_temp.gjort(:'per',:'a',:'n1')=0);

\echo --- To klubber holdes adskilt
select clubkey_maal('eva','golf-test','bli_med'), clubkey_maal('eva','klubb-b','bli_med') \gset x
update golf_maal_deltakere set fra=now()-interval '10 days' where konto_id=:'eva';
-- Eva: en time hos B. Pakken til B starter i dag, så den legges på starten av dagen.
select pg_temp.time('eva','klubb-b',:'simb',current_date::timestamp at time zone 'Europe/Oslo') eb \gset
select golf_maal_synk(:'a',null,now()+interval '1 day'), golf_maal_synk(:'b',null,now()+interval '1 day');
select pg_temp.sjekk('timen hos B teller bare hos B', pg_temp.pr(:'eva',:'b')=1 and pg_temp.pr(:'eva',:'a')=0 and not exists (select 1 from golf_maal_hendelser where deltaker_id=(select id from golf_maal_deltakere where konto_id=:'eva' and tenant_id=:'a')));
select pg_temp.sjekk('hver ser bare sitt', clubkey_maal('eva','golf-test','hent')->'premier'='[]' and jsonb_array_length(clubkey_maal('eva','klubb-b','hent')->'premier')=1 and clubkey_maal('lise','klubb-b','hent')->'premier'='[]' and clubkey_maal('lise','golf-test','hent')->>'medlem'='false');
select golf_maal_sett_status(:'b',:'bp','pause');
select pg_temp.sjekk('pause: pakken er skjult, premien står', clubkey_maal('eva','klubb-b','hent')->'pakker'='[]' and pg_temp.pr(:'eva',:'b')=1);
select golf_maal_sett_status(:'b',:'bp','publisert'); select golf_maal_sett_status(:'b',:'bp','avsluttet');
select pg_temp.nekt('avsluttet kan ikke åpnes igjen', format('select golf_maal_sett_status(%L,%L,''publisert'')',:'b',:'bp'), 'Ugyldig');

\echo --- Melde seg av
select pg_temp.sjekk('Eva melder seg av hos B', clubkey_maal('eva','klubb-b','meld_av')->>'med'='false');
select pg_temp.sjekk('framgangen er slettet, premien står, A er urørt', not exists (select 1 from golf_maal_hendelser where tenant_id=:'b') and pg_temp.pr(:'eva',:'b')=1 and exists (select 1 from golf_maal_deltakere where konto_id=:'eva' and tenant_id=:'a'));
select clubkey_maal('eva','klubb-b','bli_med') \gset x
update golf_maal_deltakere set fra=now()-interval '10 days' where konto_id=:'eva';
select golf_maal_synk(:'b',null,now()+interval '1 day',true);
select pg_temp.sjekk('på igjen gir ikke premien en gang til', (select count(*) from golf_maal_tildelt where konto_id=:'eva')=1);
update clubkey_medlemskap set status='avslatt' where konto_id=:'eva' and tenant_id=:'b';
select pg_temp.sjekk('ikke lenger medlem: teller ikke', clubkey_maal('eva','klubb-b','hent')->>'medlem'='false');
select clubkey_konto_slett('eva') \gset x
select pg_temp.sjekk('slettet konto: alt er borte, premien står uten person', not exists (select 1 from golf_maal_deltakere where konto_id=:'eva') and (select count(*) from golf_maal_tildelt where tenant_id=:'b' and konto_id is null)=1);

\echo --- Tilgang
grant usage on schema public to anon, authenticated, service_role;
select pg_temp.sjekk('lukket: '||c.relname, c.relrowsecurity and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete')) from pg_class c where c.relkind='r' and c.relname ~ '^golf_(maal|innsjekk)';
select pg_temp.sjekk('appen når bare skjermen i klubbhuset', array_agg(p.proname::text order by p.proname) filter (where has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute'))='{public_innsjekk_koble,public_innsjekk_skjerm}' and has_function_privilege('service_role','clubkey_maal(text,text,text,jsonb)','execute'))
  from pg_proc p where p.proname ~ '^(golf_maal|golf_innsjekk|clubkey_maal|public_innsjekk)';
select golf_maal_jobb();
select pg_temp.sjekk('Haugaland er uendret', md5(string_agg(booking_rules::text||module_overrides::text,''))=:'alt') from tenants where slug='haugaland-golf';
delete from tenants where slug='klubb-b';
select pg_temp.sjekk('en klubb kan slettes, og A står', not exists (select 1 from golf_maal_pakker where tenant_id=:'b') and (select count(*) from golf_maal_pakker where tenant_id=:'a')>=5);
