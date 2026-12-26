-- Test av AI-treneren i en TOM lokal database (aldri mot portalen). To klubber: «golf-test» (Stripe) og «klubb-b» (Stripe), og «uten» uten Stripe.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
create function pg_temp.feiler(navn text, q text) returns void language plpgsql as $$
begin execute q; raise exception 'FEIL: % slapp gjennom', navn; exception when others then if sqlerrm like 'FEIL:%' then raise; end if; raise notice 'ok: % stoppet', navn; end $$;
insert into tenants(slug,name,business,stage,module_overrides) values ('klubb-b','Klubb B','golf','demo','{"golf_clubkey":true}'),('uten','Uten Stripe','golf','demo','{"golf_clubkey":true}'),('ekte','Ekte klubb','golf','production','{"golf_clubkey":true}');
insert into stripe_tilkoblinger(tenant_id,live,konto,klar) select id,false,case slug when 'golf-test' then 'acct_A' else 'acct_B' end,true from tenants where slug in ('golf-test','klubb-b');
select id a from tenants where slug='golf-test' \gset
select id b from tenants where slug='klubb-b' \gset
create function pg_temp.n(variadic k jsonb[]) returns jsonb language sql as $$ select to_jsonb(k) $$;
create function pg_temp.res(slug text, k jsonb, id text) returns text language sql as $$ select coalesce(r->>'feil', r->>'klubb') from clubkey_ai_reserver(slug, k, id::uuid, 'jern') r $$;
\set u1 '10000000-0000-4000-8000-000000000001'
\set u2 '10000000-0000-4000-8000-000000000002'
\set u3 '10000000-0000-4000-8000-000000000003'

\echo --- Av til klubben åpner
select pg_temp.sjekk('stengt', public_clubkey_ai('golf-test','[]')->>'apen'='false' and clubkey_ai_kjop('golf-test',4900,'1')->>'ok'='false' and public_clubkey_ai('haugaland-golf','[]')->>'ok'='false');
insert into clubkey_ai(tenant_id,apen,veiledning) select id,true,'Hemmelig '||slug from tenants where slug in ('golf-test','klubb-b','uten','ekte');
select pg_temp.sjekk('åpen, uten veiledningen', public_clubkey_ai('golf-test','[]')->>'apen'='true' and public_clubkey_ai('golf-test','[]')::text not like '%Hemmelig%');
select pg_temp.sjekk('ekte klubb uten Stripe er stengt', public_clubkey_ai('ekte','[]')->>'apen'='false' and public_clubkey_ai_testkjop('ekte')->>'ok'='false');
select pg_temp.sjekk('testkjøp bare uten Stripe', public_clubkey_ai_testkjop('golf-test')->>'ok'='false');

\echo --- Én analyse
select pg_temp.sjekk('prisen må stemme', clubkey_ai_kjop('golf-test',100,'1')->>'ok'='false');
select clubkey_ai_kjop('golf-test',4900,'1') a1 \gset
select pg_temp.sjekk('ikke betalt: ingen analyse', pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u1')='ingen' and public_clubkey_ai('golf-test',pg_temp.n(:'a1'))->>'igjen'='0');
select clubkey_betaling_start('golf-test',(:'a1'::jsonb->>'id')::uuid,:'a1'::jsonb->>'nokkel',false) p1 \gset
select pg_temp.sjekk('pengene til klubben', :'p1'::jsonb->>'konto'='acct_A' and :'p1'::jsonb->>'belop_ore'='4900');
select clubkey_betaling_okt((:'p1'::jsonb->>'betaling_id')::uuid,'cs_1');
select pg_temp.sjekk('betalt', clubkey_betaling_betalt((:'p1'::jsonb->>'betaling_id')::uuid,4900,'pi_1')='betalt');
select pg_temp.sjekk('én igjen', public_clubkey_ai('golf-test',pg_temp.n(:'a1'))->>'igjen'='1');
select pg_temp.sjekk('feil nøkkel gir ingenting', public_clubkey_ai('golf-test',pg_temp.n(jsonb_build_object('id',:'a1'::jsonb->>'id','nokkel','feil')))->>'igjen'='0');
select pg_temp.sjekk('ikke i en annen klubb', public_clubkey_ai('klubb-b',pg_temp.n(:'a1'))->>'igjen'='0' and pg_temp.res('klubb-b',pg_temp.n(:'a1'),:'u1')='ingen');
select pg_temp.sjekk('kjøpet er ikke en booking', public_clubkey_mine('golf-test',pg_temp.n(:'a1'))->'bestillinger'='[]');
select pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u1') \gset x
select pg_temp.sjekk('settes av', public_clubkey_ai('golf-test',pg_temp.n(:'a1'))->>'igjen'='0');
select pg_temp.sjekk('to samtidige bruker ikke den samme', pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u2')='ingen' and pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u1')='pagar');
select clubkey_ai_ferdig(:'u1',false,100,10);
select pg_temp.sjekk('ble den ikke noe av, er den ikke brukt', public_clubkey_ai('golf-test',pg_temp.n(:'a1'))->>'igjen'='1');
select pg_temp.sjekk('nytt forsøk', pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u1') not in ('ingen','pagar','forsok'));
select clubkey_ai_ferdig(:'u1',true,100,10);
select pg_temp.sjekk('brukt', public_clubkey_ai('golf-test',pg_temp.n(:'a1'))->>'igjen'='0' and pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u2')='ingen' and (select tokens_inn from clubkey_ai_bruk where id=:'u1')=200);
select pg_temp.sjekk('kom svaret aldri frem, kan den hentes på nytt', pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u1') not in ('ingen','pagar','forsok'));
select clubkey_ai_ferdig(:'u1',true,1,1);
select pg_temp.sjekk('men høyst tre ganger', pg_temp.res('golf-test',pg_temp.n(:'a1'),:'u1')='forsok');
select pg_temp.sjekk('andres analyse kan ikke hentes', pg_temp.res('golf-test','[]',:'u1')='ugyldig' and pg_temp.res('klubb-b',pg_temp.n(:'a1'),:'u1')='ugyldig');

\echo --- Abonnement
insert into clubkey_gebyr(tenant_id,prosent,fast_ore) values (:'a',5,100);
select clubkey_ai_abo_start('golf-test','[]',14900,false,'1') s1 \gset
select pg_temp.sjekk('gebyret i prosent av måneden', (:'s1'::jsonb->>'gebyr_prosent')::numeric=5.67 and :'s1'::jsonb->>'konto'='acct_A');
select pg_temp.sjekk('ekte penger avvises', clubkey_ai_abo_start('golf-test','[]',14900,true,'1')->>'ok'='false');
select pg_temp.sjekk('ikke betalt: ingen analyser', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->>'igjen'='0' and public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->'abo'='null');
select clubkey_ai_abo_okt((:'s1'::jsonb->>'abo_id')::uuid,'cs_s1'), clubkey_ai_abo_status((:'s1'::jsonb->>'abo_id')::uuid,'sub_1','aktiv') \gset x
select clubkey_ai_abo_betalt((:'s1'::jsonb->>'abo_id')::uuid,14900,'pi_m1',845,now(),now()+interval '1 month') \gset x
select clubkey_ai_abo_betalt((:'s1'::jsonb->>'abo_id')::uuid,14900,'pi_m1',845,now(),now()+interval '1 month') \gset x
select pg_temp.sjekk('ti analyser, og måneden føres én gang', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->>'igjen'='10' and public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->'abo'->>'status'='aktiv' and (select count(*) from clubkey_ai_perioder)=1);
select pg_temp.sjekk('kan ikke kjøpe et til', clubkey_ai_abo_start('golf-test',pg_temp.n(:'s1'),14900,false,'1')->>'error'='Du har allerede et abonnement');
select pg_temp.res('golf-test',pg_temp.n(:'s1'),:'u2') \gset x
select clubkey_ai_ferdig(:'u2',true,1,1);
select pg_temp.sjekk('ni igjen', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->>'igjen'='9');
select pg_temp.sjekk('B når ikke abonnementet', public_clubkey_ai('klubb-b',pg_temp.n(:'s1'))->>'igjen'='0' and clubkey_ai_abo_mine('klubb-b',pg_temp.n(:'s1'))='[]' and jsonb_array_length(clubkey_ai_abo_mine('golf-test',pg_temp.n(:'s1')))=1);
update clubkey_ai_perioder set fra=now()-interval '32 days', til=now()-interval '1 minute';
select pg_temp.sjekk('måneden er ute: ingen igjen', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->>'igjen'='0');
update clubkey_ai_abo set sjekket=now()-interval '20 minutes';
select pg_temp.sjekk('jobben finner det', jsonb_array_length(clubkey_ai_abo_sjekk(false))=1);
select pg_temp.sjekk('men ikke to ganger på rad, og ikke med ekte nøkkel', clubkey_ai_abo_sjekk(false)='[]' and clubkey_ai_abo_sjekk(true)='[]');
select clubkey_ai_abo_betalt((:'s1'::jsonb->>'abo_id')::uuid,14900,'pi_m2',845,now(),now()+interval '1 month') \gset x
select pg_temp.sjekk('ny måned, nye analyser', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->>'igjen'='10');
select clubkey_ai_abo_status((:'s1'::jsonb->>'abo_id')::uuid,'sub_annen','avsluttet') \gset x
select pg_temp.sjekk('et annet abonnement hos Stripe endrer ingenting', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->'abo'->>'status'='aktiv');
select clubkey_betaling_refundert('acct_A','pi_m2') \gset x
select pg_temp.sjekk('refundert måned gir ingen analyser', public_clubkey_ai('golf-test',pg_temp.n(:'s1'))->>'igjen'='0');
select clubkey_ai_abo_status((:'s1'::jsonb->>'abo_id')::uuid,'sub_1','avsluttet') \gset x
select clubkey_ai_abo_status((:'s1'::jsonb->>'abo_id')::uuid,'sub_1','aktiv') \gset x
select pg_temp.sjekk('slutt er slutt', (select status from clubkey_ai_abo)='avsluttet');

\echo --- Uten Stripe, taket og stengt klubb
select public_clubkey_ai_testkjop('uten') t1 \gset
select pg_temp.sjekk('testkjøp', public_clubkey_ai('uten',pg_temp.n(:'t1'))->>'igjen'='1' and public_clubkey_ai('uten','[]')->>'test'='true');
update clubkey_ai set maks_dag=1, apen=false where tenant_id=(select id from tenants where slug='uten');
select pg_temp.sjekk('stengt: ingen nye kjøp, men det som er betalt virker', public_clubkey_ai_testkjop('uten')->>'ok'='false' and pg_temp.res('uten',pg_temp.n(:'t1'),:'u3')='Uten Stripe');
select clubkey_ai_ferdig(:'u3',false,1,1);
select pg_temp.sjekk('taket per dag', pg_temp.res('uten',pg_temp.n(:'t1'),'10000000-0000-4000-8000-000000000009')='fullt');
grant usage on schema public to anon;
grant usage on schema public to authenticated;
set role anon;
select pg_temp.feiler('appen leser bruken', 'select * from public.clubkey_ai_bruk');
select pg_temp.feiler('appen setter av selv', 'select public.clubkey_ai_reserver(''golf-test'',''[]'',gen_random_uuid(),''jern'')');
select pg_temp.feiler('appen fører en betaling', 'select public.clubkey_ai_abo_betalt(gen_random_uuid(),1,''x'',0,now(),now())');
reset role;
