-- Test av clubkey-konto-passnokkel i en TOM lokal database (aldri mot portalen), etter clubkey-konto.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset format unaligned
\pset tuples_only 1
create function pg_temp.sjekk(navn text, ok boolean) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FEIL: %', navn; end if; raise notice 'ok: %', navn; end $$;
insert into clubkey_kontoer(navn,epost) values ('Kari','k@x.no') returning id k \gset
insert into clubkey_kontoer(navn,epost) values ('Ola','o@x.no') returning id o \gset
insert into clubkey_konto_okter(token_hash,konto_id) values ('pk',:'k'),('po',:'o');

\echo --- Legge til
select pg_temp.sjekk('uten gyldig økt', clubkey_konto_passnokkel_start('u0','finnes-ikke','ip') is null);
select pg_temp.sjekk('kari får en utfordring', clubkey_konto_passnokkel_start('u1','pk','ip')->>'navn'='k@x.no');
select pg_temp.sjekk('ola kan ikke bruke den', not clubkey_konto_passnokkel_ny('u1','po','nokkel-0000000001','P',-7));
select pg_temp.sjekk('kari legger til', clubkey_konto_passnokkel_ny('u1','pk','nokkel-0000000001','P',-7));
select pg_temp.sjekk('utfordringen er brukt opp', not clubkey_konto_passnokkel_ny('u1','pk','nokkel-0000000002','P',-7));
select clubkey_konto_passnokkel_start('u2','po','ip') is not null \g /dev/null
select pg_temp.sjekk('ola kan ikke ta nøkkelen til kari', not clubkey_konto_passnokkel_ny('u2','po','nokkel-0000000001','X',-7) and (select konto_id from clubkey_konto_passnokler where id='nokkel-0000000001')=:'k');

\echo --- Logge inn
select clubkey_konto_passnokkel_start('u3',null,'ip') is not null \g /dev/null
select pg_temp.sjekk('nøkkelen hentes', clubkey_konto_passnokkel_hent('u3','nokkel-0000000001')->>'nokkel'='P');
select pg_temp.sjekk('utfordringen virker én gang', clubkey_konto_passnokkel_hent('u3','nokkel-0000000001') is null);
select clubkey_konto_passnokkel_start('u4','pk','ip') is not null \g /dev/null
select pg_temp.sjekk('en utfordring for å legge til kan ikke brukes til å logge inn', clubkey_konto_passnokkel_hent('u4','nokkel-0000000001') is null);
insert into clubkey_konto_utfordringer(hash,utloper) values ('u5',now()-interval '1 second');
select pg_temp.sjekk('utløpt utfordring', clubkey_konto_passnokkel_hent('u5','nokkel-0000000001') is null);
select pg_temp.sjekk('teller 0 går hver gang', clubkey_konto_passnokkel_inn('nokkel-0000000001',0,'p1')->>'navn'='Kari' and clubkey_konto_passnokkel_inn('nokkel-0000000001',0,'p2') is not null);
select pg_temp.sjekk('økten er karis', clubkey_konto_okt('p1')=:'k');
select pg_temp.sjekk('teller framover', clubkey_konto_passnokkel_inn('nokkel-0000000001',5,'p3') is not null);
select pg_temp.sjekk('teller bakover stoppes', clubkey_konto_passnokkel_inn('nokkel-0000000001',5,'p4') is null and clubkey_konto_passnokkel_inn('nokkel-0000000001',0,'p5') is null);

\echo --- Tilgang og sletting
select pg_temp.sjekk('bare serveren', not has_table_privilege('anon','clubkey_konto_passnokler','select') and not has_table_privilege('authenticated','clubkey_konto_utfordringer','select')
  and not exists (select 1 from pg_proc p where p.proname like 'clubkey\_konto\_passnokkel%' and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute'))));
select clubkey_konto_slett('pk') is not null \g /dev/null
select pg_temp.sjekk('nøklene går med kontoen', not exists (select 1 from clubkey_konto_passnokler));
