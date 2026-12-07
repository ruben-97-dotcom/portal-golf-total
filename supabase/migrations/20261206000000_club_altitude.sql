-- Klubbhusets høyde over havet (meter), til «Driveren i dag» på forsiden (lib/ballflight.ts).
alter table clubs add column altitude_m integer not null default 0;
