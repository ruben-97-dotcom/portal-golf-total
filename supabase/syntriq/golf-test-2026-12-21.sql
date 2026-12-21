-- Testkunden «Golf Test»: egen rad, ingen andre kunder røres. Alle golfmodulene er på, stage = demo.
insert into public.tenants (slug, name, business, plan, initial, color, status, stage, module_overrides, booking_rules)
values ('golf-test', 'Golf Test', 'golf', 'starter', 'G', '#1f5f3f', 'healthy', 'demo',
  '{"portal":true,"golf_clubkey":true,"golf_sim":true,"golf_buggies":true,"golf_courses":true,"golf_calendar":true,"golf_groups":true,"golf_shifts":true,"golf_payments":true,"golf_greenkeeper":true,"golf_lockers":true,"golf_boardroom":true,"golf_safegolf":true,"betalingsterminal":true,"course_status":true,"news":true,"inquiries":true}'::jsonb,
  jsonb_build_object(
    'buggies', '{"settings":{"open":"08:00","close":"20:00","price":375,"allDay":false,"fleetSize":4,"chargeHours":0,"rentalHours":5,"slotMinutes":30,"outOfService":[],"websiteEnabled":true,"carts":[{"no":1,"oos":false,"name":"Bil 1"},{"no":2,"oos":false,"name":"Bil 2"},{"no":3,"oos":false,"name":"Bil 3"},{"no":4,"oos":false,"name":"Bil 4"}]},"bookings":[]}'::jsonb,
    'course', '{"open":true,"status":"open","greens":"sommergreener","buggy":true,"tee":"grass","tees":"gress","training":"open","front_nine":"open","back_nine":"open","range_status":"open","message":"Testkunde: endre banestatus i portalen og se den i Clubkey.","updated_at":"2026-12-21T12:00:00.000Z"}'::jsonb,
    'courses', '[{"id":"test-vtg-1","title":"VTG-kurs (test)","desc":"Veien til Golf, testkurs.","category":"vtg","date_mode":"single","date_start":"2027-04-17","date_end":"","schedule":"10:00-14:00","price":1995,"sessions":"","audience":"Nybegynnere","capacity":8,"enrolled":0,"status":"open","signup_url":"","varsel_epost":"","signups":[],"waitlist":[]}]'::jsonb))
on conflict (slug) do nothing;

insert into public.golf_modul_poster (tenant_id, modul, type, tittel, data, offentlig, sortering)
select t.id, 'sim', 'ressurs', x.tittel, x.data::jsonb, true, x.nr
  from public.tenants t,
  (values (1, 'Simulator 1', '{"slag":"simulator","pris":250,"apner":"06:00","stenger":"23:00","slot_min":60,"paamelding":true,"demo":true}'),
          (2, 'Simulator 2', '{"slag":"simulator","pris":250,"apner":"06:00","stenger":"23:00","slot_min":60,"paamelding":true,"demo":true}'),
          (3, 'Simulator 3', '{"slag":"simulator","pris":250,"apner":"06:00","stenger":"23:00","slot_min":60,"paamelding":true,"demo":true}'),
          (4, 'Protime (test)', '{"slag":"instruktor","pris":500,"apner":"10:00","stenger":"19:00","slot_min":30,"paamelding":true,"demo":true}')) x(nr, tittel, data)
 where t.slug = 'golf-test' and not exists (select 1 from public.golf_modul_poster p where p.tenant_id = t.id and p.modul = 'sim');

insert into public.betalingsterminal_produkter (tenant_id, navn, navn_en, antall_baller, pris_ore, aktiv, sortering)
select t.id, x.navn, x.en, x.n, x.pris, true, x.nr from public.tenants t,
  (values (1, 'Liten kurv', 'Small', 25, 3000), (2, 'Medium kurv', 'Medium', 50, 5000), (3, 'Stor kurv', 'Large', 100, 9000)) x(nr, navn, en, n, pris)
 where t.slug = 'golf-test' and not exists (select 1 from public.betalingsterminal_produkter p where p.tenant_id = t.id);
