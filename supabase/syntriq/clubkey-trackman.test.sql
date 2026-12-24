-- Test av clubkey-trackman i en TOM lokal database (aldri mot portalen), etter clubkey-konto-2026-12-22.sql.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
insert into clubkey_kontoer (navn) values ('Kari-tm'), ('Ola-tm');
insert into clubkey_konto_okter (token_hash, konto_id) select 'tm-'||x.t, k.id from (values ('k1','Kari-tm'),('k2','Kari-tm'),('o1','Ola-tm')) x(t,n) join clubkey_kontoer k on k.navn=x.n;

select pg_temp.sjekk('ingenting ennå', clubkey_konto_trackman('tm-k1',null,null)='{"koller":null,"endret":null}');
select pg_temp.sjekk('lagres', clubkey_konto_trackman('tm-k1','{"D":{"carry":230}}',now()-interval '1 hour')->'koller'->'D'->>'carry'='230');
select pg_temp.sjekk('følger med til ny telefon', clubkey_konto_trackman('tm-k2',null,null)->'koller'->'D'->>'carry'='230');
select pg_temp.sjekk('ola ser dem ikke', clubkey_konto_trackman('tm-o1',null,null)->'koller'='null');
select pg_temp.sjekk('eldre tall taper', clubkey_konto_trackman('tm-k2','{"D":{"carry":1}}',now()-interval '2 hours')->'koller'->'D'->>'carry'='230');
select pg_temp.sjekk('nyere tall vinner', clubkey_konto_trackman('tm-k2','{}',now()-interval '1 minute')->'koller'='{}');
select pg_temp.sjekk('klokke som går for fort, låser ikke tallene', (clubkey_konto_trackman('tm-k1','{"D":{"carry":240}}',now()+interval '1 year')->>'endret')::numeric <= extract(epoch from now())*1000);
select pg_temp.sjekk('svaret har samme tid som ble sendt', (clubkey_konto_trackman('tm-o1','{}',to_timestamp(1798000000.123))->>'endret')::numeric=1798000000123);
select pg_temp.sjekk('ugyldig økt', clubkey_konto_trackman('nei','{}',now()) is null);
do $$ begin perform clubkey_konto_trackman('tm-k1','[]',now()); raise exception 'FEIL: godtatt'; exception when others then if sqlerrm not like 'ugyldige%' then raise; end if; end $$;
do $$ begin perform clubkey_konto_trackman('tm-k1',jsonb_build_object('D',repeat('x',5000)),now()); raise exception 'FEIL: godtatt'; exception when others then if sqlerrm not like 'ugyldige%' then raise; end if; end $$;
select clubkey_konto_slett('tm-k1') \gset
select pg_temp.sjekk('slettes med kontoen', not exists(select 1 from clubkey_kontoer where navn='Kari-tm') and clubkey_konto_trackman('tm-k2',null,null) is null);
select pg_temp.sjekk('stengt for appen og klubbene', not has_function_privilege('anon','clubkey_konto_trackman(text,jsonb,timestamptz)','execute') and not has_function_privilege('authenticated','clubkey_konto_trackman(text,jsonb,timestamptz)','execute') and not has_table_privilege('anon','clubkey_kontoer','select') and not has_table_privilege('authenticated','clubkey_kontoer','select'));
