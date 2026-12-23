-- Boblen i appen: hva som er bestilt, hvor langt klubben er kommet, og tilbakemelding når det er hentet.
-- Kjøres etter clubkey-butikk-2026-12-22.sql. Legger bare til. Appen virker også før den er kjørt.
--
-- Svaret (1–5 stjerner og en kommentar) ligger på bestillingen, så klubben ser hva det gjelder. Kundeportalen får det
-- sammen med bestillingen (golf_butikk_hent). Skjermene i klubben får det aldri. Kommentaren slettes etter 90 dager,
-- sammen med navn og telefon.
begin;

alter table public.golf_butikk_ordre
  add column if not exists stjerner smallint check (stjerner between 1 and 5),
  add column if not exists kommentar text check (length(kommentar) <= 500),
  add column if not exists vurdert_tid timestamptz,
  add column if not exists lukket_tid timestamptz;

create or replace function public.golf_butikk_kvittering(p_ordre uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nr', o.nr, 'status', o.status, 'anledning', o.anledning, 'hentes', o.hentes, 'hentested', public.golf_butikk_hentested(o.id),
      'bestilt', o.created_at, 'hentet_tid', o.hentet_tid, 'lukket', o.lukket_tid is not null, 'stjerner', o.stjerner,
      'lagetid', o.lagetid_min, 'klar_ca', case when o.hentes is null and o.lagetid_min > 0 then coalesce(o.fra_tid, o.created_at) + make_interval(mins => o.lagetid_min) end,
      'kan_endre', public.golf_butikk_kan_endre(o), 'kan_naa', public.golf_butikk_kan_naa(o),
      'startet', exists (select 1 from public.golf_butikk_linjer l where l.ordre_id = o.id and l.plukket_tid is not null),
      'linjer', coalesce((select jsonb_agg(jsonb_build_object('navn', l.navn, 'antall', l.antall, 'meny', l.meny) order by l.meny nulls last, l.navn, l.id)
                            from public.golf_butikk_linjer l where l.ordre_id = o.id), '[]'::jsonb))
    from public.golf_butikk_ordre o where o.id = p_ordre;
$$;

-- Kunden er ferdig med bestillingen. Uten stjerner lukkes bare boblen. Bundet til klubben OG nøkkelen til bestillingen,
-- bare når den er hentet, og svaret kan gis én gang, innen 30 dager.
create or replace function public.public_clubkey_butikk_tilbakemelding(p_slug text, p_id uuid, p_nokkel text, p_stjerner integer default null, p_kommentar text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ordre uuid; v_tekst text := nullif(btrim(coalesce(p_kommentar, '')), '');
begin
  select o.id into v_ordre
    from public.clubkey_bestillinger b join public.golf_butikk_ordre o on o.id::text = b.ref and o.tenant_id = b.tenant_id
   where b.id = p_id and b.type = 'butikk' and b.tenant_id = public.clubkey_klubb_id(p_slug)
     and b.nokkel_hash = encode(sha256(convert_to(coalesce(p_nokkel, ''), 'UTF8')), 'hex')
     and o.status = 'hentet' and o.hentet_tid > now() - interval '30 days'
     for update of o;
  if v_ordre is null then return jsonb_build_object('ok', false, 'error', 'Du kan svare når bestillingen er hentet.'); end if;
  if p_stjerner is not null and p_stjerner not between 1 and 5 then return jsonb_build_object('ok', false, 'error', 'Velg fra 1 til 5 stjerner.'); end if;
  if length(v_tekst) > 500 then return jsonb_build_object('ok', false, 'error', 'Kommentaren er for lang.'); end if;
  update public.golf_butikk_ordre set lukket_tid = coalesce(lukket_tid, now()),
      kommentar = case when stjerner is null and p_stjerner is not null then v_tekst else kommentar end,
      vurdert_tid = case when stjerner is null and p_stjerner is not null then now() else vurdert_tid end,
      stjerner = coalesce(stjerner, p_stjerner)
   where id = v_ordre;
  return jsonb_build_object('ok', true);
end $$;

-- Kommentaren kan ha navn i seg, så den slettes når navnet på bestillingen slettes.
create or replace function public.golf_butikk_slett_kommentar()
returns trigger language plpgsql set search_path = '' as $$ begin new.kommentar := null; return new; end $$;
drop trigger if exists golf_butikk_slett_kommentar on public.golf_butikk_ordre;
create trigger golf_butikk_slett_kommentar before update of navn on public.golf_butikk_ordre
  for each row when (new.navn = '' and new.kommentar is not null) execute function public.golf_butikk_slett_kommentar();

revoke all on function public.golf_butikk_slett_kommentar() from public, anon, authenticated;
revoke all on function public.golf_butikk_kvittering(uuid) from public, anon, authenticated;
grant execute on function public.golf_butikk_kvittering(uuid) to service_role;
revoke all on function public.public_clubkey_butikk_tilbakemelding(text, uuid, text, integer, text) from public;
grant execute on function public.public_clubkey_butikk_tilbakemelding(text, uuid, text, integer, text) to anon, authenticated, service_role;

commit;
