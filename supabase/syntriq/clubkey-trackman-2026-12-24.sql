-- TrackMan-tallene til den som er logget inn (Meg → TrackMan), så de følger med til en ny telefon. Etter clubkey-konto.
--
-- Bare tall per kølle, i personens egen konto. Klubbene ser dem ikke, og de slettes sammen med kontoen.
-- Ingenting her sendes videre fra serveren: appen på telefonen bruker tallene selv.
-- BARE TILLEGG: to nye kolonner og én ny funksjon. Kan kjøres flere ganger.
begin;
alter table public.clubkey_kontoer add column if not exists trackman jsonb;
alter table public.clubkey_kontoer add column if not exists trackman_endret timestamptz;

-- Lagrer det telefonen har hvis det er nyere, og svarer med det som gjelder. p_endret null = bare hent.
-- Null når økten er ugyldig.
create or replace function public.clubkey_konto_trackman(p_token_hash text, p_koller jsonb, p_endret timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_konto uuid := public.clubkey_konto_okt(p_token_hash); r jsonb;
begin
  if v_konto is null then return null; end if;
  if p_endret is not null then
    if jsonb_typeof(p_koller) is distinct from 'object' or length(p_koller::text) > 4000 then raise exception 'ugyldige tall'; end if;
    -- En telefon med feil klokke skal ikke låse tallene for de andre.
    update public.clubkey_kontoer set trackman = p_koller, trackman_endret = least(p_endret, now())
     where id = v_konto and (trackman_endret is null or trackman_endret < least(p_endret, now()));
  end if;
  select jsonb_build_object('koller', k.trackman, 'endret', extract(epoch from k.trackman_endret) * 1000) into r from public.clubkey_kontoer k where k.id = v_konto;
  return r;
end $$;
revoke all on function public.clubkey_konto_trackman(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.clubkey_konto_trackman(text, jsonb, timestamptz) to service_role;
commit;
