-- Tampilan: the picture in the top right corner of the check-in page (the Bawaslu network sphere until now) can be
-- replaced with an uploaded one (illustration_path, in the guestbook-brand bucket like the logo) or hidden
-- (illustration_hidden). Null path and false: the sphere built into the site, as before.
-- Expand only. Rollback: alter table public.guestbook_settings drop column illustration_path, drop column illustration_hidden;
begin;

alter table public.guestbook_settings
  add column illustration_path text check (illustration_path is null or length(illustration_path) <= 200),
  add column illustration_hidden boolean not null default false;

commit;
