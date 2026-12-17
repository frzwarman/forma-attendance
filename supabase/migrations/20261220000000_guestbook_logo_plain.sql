-- Tampilan: the logo can be shown without the white capsule behind it (logo_plain). False: the capsule, as before.
-- Expand only. Rollback: alter table public.guestbook_settings drop column logo_plain;
begin;

alter table public.guestbook_settings add column logo_plain boolean not null default false;

commit;
