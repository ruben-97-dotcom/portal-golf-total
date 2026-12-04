-- Clubkey – grunnmuren for datamodellen.
--
-- Prinsipper:
--  * Alt er per klubb (club_id). Medlemmet ser offentlige klubbdata uten innlogging (anon),
--    og sine egne bookinger, kreditter og kurs når det er logget inn (auth.uid()).
--  * Klubbens ansatte/admin skriver via service-rollen fra klubbadmin (ansattkode → server), aldri direkte.
--  * Kreditter er en TRANSAKSJONSLOGG, ikke et saldotall. Saldo = sum(amount_nok).
--  * PERSONVERN: SafeGolf-posisjoner fra mobilen lagres IKKE her og kobles aldri til profiles.
--    De går til SafeGolf-plattformen med en tilfeldig nøkkel per runde og slettes når runden er ferdig.
--    Ingen tabell i dette skjemaet skal ha både en posisjon og en profil-ID.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ klubber
create table clubs (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name          text not null,
  short_name    text not null,
  logo_url      text,
  color_primary    text not null check (color_primary ~ '^#[0-9a-fA-F]{6}$'),
  color_on_primary text not null check (color_on_primary ~ '^#[0-9a-fA-F]{6}$'),
  color_accent     text not null check (color_accent ~ '^#[0-9a-fA-F]{6}$'),
  street        text,
  postal_code   text,
  city          text not null,
  lat           double precision not null,
  lng           double precision not null,
  website       text,
  golfbox_url   text,
  -- {"safegolf": bool, "modules": {"simulator": bool, ...}} – samme form som ClubFeatures i lib/domain/types.ts
  features      jsonb not null default '{"safegolf": false, "modules": {}}',
  created_at    timestamptz not null default now()
);

-- Hvem som får oppgjøret: klubben, proshopen/proen, kafeen/forpakteren.
create table sellers (
  id        uuid primary key default gen_random_uuid(),
  club_id   uuid not null references clubs(id) on delete cascade,
  kind      text not null check (kind in ('club', 'proshop', 'cafe')),
  name      text not null,
  -- Oppgjørskonto (Vipps-salgssted / Stripe Connect). Leses bare av serveren.
  payout_ref text
);

-- ------------------------------------------------------------------ konto
-- Én konto per person (Vipps Login via Supabase Auth).
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  first_name  text not null,
  last_name   text not null,
  phone       text,
  created_at  timestamptz not null default now()
);

create table club_memberships (
  profile_id  uuid not null references profiles(id) on delete cascade,
  club_id     uuid not null references clubs(id) on delete cascade,
  member_no   text,
  created_at  timestamptz not null default now(),
  primary key (profile_id, club_id)
);

-- ------------------------------------------------------------------ booking
-- Én generisk ressurs: simulator 1–2, golfbil 1–6, scooter 1–6, hver trener.
create table resources (
  id              uuid primary key default gen_random_uuid(),
  club_id         uuid not null references clubs(id) on delete cascade,
  seller_id       uuid references sellers(id),
  kind            text not null check (kind in ('simulator', 'golfbil', 'scooter', 'protime')),
  name            text not null,
  slot_minutes    int not null check (slot_minutes > 0),
  price_nok       int not null check (price_nok >= 0),
  -- {"mon": [["08:00","22:00"]], ...}
  opening_hours   jsonb not null default '{}',
  bookable_by     text not null default 'member' check (bookable_by in ('member', 'member_and_guest')),
  cancel_hours    int not null default 24,
  rules           jsonb not null default '{}',
  active          boolean not null default true
);

create table bookings (
  id            uuid primary key default gen_random_uuid(),
  club_id       uuid not null references clubs(id) on delete cascade,
  resource_id   uuid not null references resources(id),
  profile_id    uuid not null references profiles(id),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null check (ends_at > starts_at),
  price_nok     int not null,
  -- Firesifret kode som låser opp golfbil/scooter (golfbilskjermens BookingService.validateCode).
  unlock_code   text check (unlock_code ~ '^[0-9]{4}$'),
  status        text not null default 'confirmed' check (status in ('confirmed', 'cancelled', 'refunded')),
  cancel_reason text,
  created_at    timestamptz not null default now()
);
create index bookings_resource_time on bookings (resource_id, starts_at);
-- Ingen dobbeltbooking av samme ressurs.
create extension if not exists btree_gist;
alter table bookings add constraint bookings_no_overlap
  exclude using gist (resource_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed');

-- ------------------------------------------------------------- kreditter
-- Baller på rangen. Kjøp (+), forbruk på maskinen (−) og refusjon (+) er hver sin rad.
create table credit_transactions (
  id           uuid primary key default gen_random_uuid(),
  club_id      uuid not null references clubs(id) on delete cascade,
  profile_id   uuid not null references profiles(id),
  kind         text not null check (kind in ('purchase', 'dispense', 'refund')),
  amount_nok   int not null,
  payment_ref  text,
  machine_ref  text,
  created_at   timestamptz not null default now(),
  check ((kind = 'dispense' and amount_nok < 0) or (kind <> 'dispense' and amount_nok > 0))
);

-- ------------------------------------------------------------------ kurs
create table courses_offered (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs(id) on delete cascade,
  seller_id   uuid references sellers(id),
  kind        text not null check (kind in ('beginner', 'clinic', 'junior', 'ladies', 'other')),
  title       text not null,
  description text,
  coach       text,
  starts_at   timestamptz not null,
  price_nok   int not null,
  capacity    int not null check (capacity > 0)
);

-- Påmelding uten innlogging: navn og telefon kommer fra Vipps-betalingen. profile_id er valgfri.
create table enrollments (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references courses_offered(id) on delete cascade,
  profile_id  uuid references profiles(id),
  name        text not null,
  phone       text not null,
  status      text not null default 'enrolled' check (status in ('enrolled', 'waitlist', 'cancelled')),
  payment_ref text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- butikk
create table shop_items (
  id            uuid primary key default gen_random_uuid(),
  club_id       uuid not null references clubs(id) on delete cascade,
  seller_id     uuid not null references sellers(id),
  shop          text not null check (shop in ('cafe', 'proshop')),
  category      text not null check (category in ('food', 'drink', 'gear')),
  name          text not null,
  description   text,
  image_url     text,
  price_nok     int not null check (price_nok >= 0),
  compare_at_nok int,
  badge         text check (badge in ('popular', 'deal', 'new')),
  active        boolean not null default true
);

create table orders (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs(id) on delete cascade,
  profile_id  uuid references profiles(id),
  -- Golfbilskjermen bestiller fra en leieøkt; appen fra et medlem eller en gjest (Vipps).
  cart_session_id text,
  name        text,
  phone       text,
  pickup      text not null check (pickup in ('asap', 'time', 'after_hole_9')),
  pickup_at   timestamptz,
  status      text not null default 'received' check (status in ('received', 'preparing', 'ready', 'collected', 'cancelled')),
  total_nok   int not null,
  payment_ref text,
  created_at  timestamptz not null default now()
);

-- Én ordre kan ha linjer fra flere selgere; oppgjøret går per linje til riktig selger.
create table order_lines (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references orders(id) on delete cascade,
  item_id    uuid not null references shop_items(id),
  seller_id  uuid not null references sellers(id),
  name       text not null,
  quantity   int not null check (quantity > 0),
  price_nok  int not null
);

-- ------------------------------------------------- banestatus og meldinger
create table course_status (
  club_id        uuid primary key references clubs(id) on delete cascade,
  open           boolean not null default true,
  winter_greens  boolean not null default false,
  trolley_ban    boolean not null default false,
  cart_ban       boolean not null default false,
  work_on_holes  int[] not null default '{}',
  note           text,
  updated_at     timestamptz not null default now()
);

create table club_messages (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs(id) on delete cascade,
  kind        text not null default 'news' check (kind in ('news', 'course', 'lightning', 'all_clear')),
  title       text not null,
  body        text not null,
  push        boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ------------------------------------------------------------ feilmeldinger
-- Uten innlogging. Ingen profil-ID. Bildet slettes 30 dager etter at saken er lukket.
create table fault_reports (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs(id) on delete cascade,
  category    text not null check (category in ('vandalism', 'damage', 'irrigation', 'other')),
  text        text not null,
  lat         double precision not null,
  lng         double precision not null,
  photo_path  text,
  status      text not null default 'new' check (status in ('new', 'resolved')),
  resolved_at timestamptz,
  created_at  timestamptz not null default now()
);

-- -------------------------------------------------------------- ansattkoder
-- Sekssifret ansattkode per klubb, lagret som hash (som course_staff_codes i SafeGolf).
create table staff_codes (
  club_id    uuid not null references clubs(id) on delete cascade,
  code_hash  text not null,
  role       text not null default 'admin' check (role in ('admin', 'staff')),
  created_at timestamptz not null default now(),
  primary key (club_id, code_hash)
);

-- =============================================================== RLS
alter table clubs               enable row level security;
alter table sellers             enable row level security;
alter table profiles            enable row level security;
alter table club_memberships    enable row level security;
alter table resources           enable row level security;
alter table bookings            enable row level security;
alter table credit_transactions enable row level security;
alter table courses_offered     enable row level security;
alter table enrollments         enable row level security;
alter table shop_items          enable row level security;
alter table orders              enable row level security;
alter table order_lines         enable row level security;
alter table course_status       enable row level security;
alter table club_messages       enable row level security;
alter table fault_reports       enable row level security;
alter table staff_codes         enable row level security;

-- Offentlig for alle (også uten innlogging).
create policy "les klubber"        on clubs           for select using (true);
create policy "les selgere"        on sellers         for select using (true);
create policy "les ressurser"      on resources       for select using (active);
create policy "les kurs"           on courses_offered for select using (true);
create policy "les varer"          on shop_items      for select using (active);
create policy "les banestatus"     on course_status   for select using (true);
create policy "les meldinger"      on club_messages   for select using (true);
-- Oppgjørskontoen er serverens.
revoke select (payout_ref) on sellers from anon, authenticated;

-- Egen konto.
create policy "egen profil"          on profiles         for select using (id = auth.uid());
create policy "oppdater egen profil" on profiles         for update using (id = auth.uid());
create policy "egne medlemskap"      on club_memberships for select using (profile_id = auth.uid());
create policy "egne bookinger"       on bookings         for select using (profile_id = auth.uid());
create policy "egne kreditter"       on credit_transactions for select using (profile_id = auth.uid());
create policy "egne påmeldinger"     on enrollments      for select using (profile_id = auth.uid());
create policy "egne ordre"           on orders           for select using (profile_id = auth.uid());
create policy "egne ordrelinjer"     on order_lines      for select using (
  exists (select 1 from orders o where o.id = order_id and o.profile_id = auth.uid())
);

-- Ledige tider uten å se hvem som har booket.
create view resource_busy as
  select resource_id, starts_at, ends_at from bookings where status = 'confirmed';
grant select on resource_busy to anon, authenticated;

-- Kredittsaldo regnes ut av loggen.
create view credit_balances with (security_invoker = true) as
  select profile_id, club_id, sum(amount_nok)::int as balance_nok
  from credit_transactions group by profile_id, club_id;

-- Skriving (booking, kjøp, påmelding, ordre, feilmelding, kreditter, banestatus) går via serverfunksjoner
-- med service-rollen etter betaling/validering – ingen insert-policy for anon/authenticated her.
-- fault_reports og staff_codes har ingen select-policy: bare klubbadmin via serveren.

-- Personvern: bilder i feilmeldinger slettes 30 dager etter at saken er lukket.
create or replace function slett_gamle_feilmeldingsbilder() returns void language sql as $$
  update fault_reports set photo_path = null
  where status = 'resolved' and resolved_at < now() - interval '30 days' and photo_path is not null;
$$;
