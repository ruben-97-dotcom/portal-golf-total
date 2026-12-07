-- Påminnelse øverst på klubbforsiden (ClubConfig.homeReminder). Teksten står i appen (lib/i18n), her bare nøkkelen.
alter table clubs add column home_reminder text check (home_reminder in ('registerAtProshop'));
