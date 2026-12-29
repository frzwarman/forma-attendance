-- Kirim E-mail: the sender's name, subject and message an admin saved with Simpan, so every admin opens the
-- page with them. Empty: no sender name (the sending Google account's own) and the built-in subject and
-- message. Readable by anyone like the other settings: a template with {column} placeholders, not personal data.
-- Expand only. Rollback:
-- alter table public.guestbook_settings drop column mail_sender, drop column mail_subject, drop column mail_message;
begin;

alter table public.guestbook_settings
  add column mail_sender text not null default '' check (length(mail_sender) <= 80),
  add column mail_subject text not null default '' check (length(mail_subject) <= 200),
  add column mail_message text not null default '' check (length(mail_message) <= 5000);

commit;
