-- Tampilan: the buttons on the event link's page (what the link and QR code open) are the admin's list:
-- link_buttons holds [{ kind: "page", label, page: "registrasi" | "vote" | "informasi" } |
-- { kind: "wa", label, phone, message }]. Null: the built-in two, Registrasi and E-Vote, as before.
-- Expand only. Rollback: alter table public.guestbook_settings drop column link_buttons;
begin;

alter table public.guestbook_settings
  add column link_buttons jsonb
  check (link_buttons is null or (jsonb_typeof(link_buttons) = 'array' and jsonb_array_length(link_buttons) <= 12 and octet_length(link_buttons::text) <= 20000));

commit;
