-- The sheet rows of an official on the Kamar & Penerbangan list (20261213000000_guestbook_officials.sql) also
-- carry the hotel and room the panitia assigned, next to "Nomor Kamar Hotel" (what the person typed): the new
-- columns "Hotel" and "Kamar Pejabat", empty for everyone else. The person is found by the same key the
-- list uses (src/domain/officials.ts normalizeName: lowercase, text after a comma dropped, letters only,
-- leading titles dr/drs/prof/ir/h/hj dropped). A list uploaded after a check-in shows in that row at its next
-- change, or after select private.guestbook_sheet_resend();
-- Expand only. Rollback: re-create private.guestbook_sheet_row from 20261109000000_guestbook_sessions.sql.
begin;

create function private.guestbook_official_key(p_name text) returns text
language sql immutable as $$
  select btrim(regexp_replace(
    regexp_replace(regexp_replace(lower(split_part(coalesce(p_name, ''), ',', 1)), '[^a-z\s]', ' ', 'g'), '^\s*((dr|drs|prof|ir|h|hj)\s+)+(?=[a-z])', ''),
    '\s+', ' ', 'g'))
$$;

create or replace function private.guestbook_sheet_row(c public.guestbook_checkins, w public.guestbook_draw_winners) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', c.id, 'cells',
    jsonb_build_array(
      jsonb_build_array('Waktu Check-in (WIB)', private.guestbook_sheet_wib(c.created_at)),
      jsonb_build_array('Sesi', private.guestbook_session_tab(coalesce(c.last_checked_in_at, c.created_at))),
      jsonb_build_array('Check-in Terakhir (WIB)', private.guestbook_sheet_wib(c.last_checked_in_at)),
      jsonb_build_array('Jumlah Check-in', c.checkin_count::text),
      jsonb_build_array('Waktu Check-out (WIB)', private.guestbook_sheet_wib(c.checked_out_at)),
      jsonb_build_array('Nama', c.name),
      jsonb_build_array('Nomor Telepon', c.phone),
      jsonb_build_array('E-mail', c.email),
      jsonb_build_array('Divisi', coalesce(c.divisi, '')),
      jsonb_build_array('Nomor Kamar Hotel', coalesce(c.room_number, '')),
      jsonb_build_array('Hotel', coalesce((select o.hotel from public.guestbook_officials o where o.key = private.guestbook_official_key(c.name)), '')),
      jsonb_build_array('Kamar Pejabat', coalesce((select o.room from public.guestbook_officials o where o.key = private.guestbook_official_key(c.name)), ''))
    )
    || coalesce((select jsonb_agg(jsonb_build_array(a.key, a.value) order by a.key) from jsonb_each_text(c.answers) a), '[]'::jsonb)
    || jsonb_build_array(
      jsonb_build_array('Berkas', coalesce(c.file_path, '')),
      jsonb_build_array('Hadiah', coalesce(w.prize, '')),
      jsonb_build_array('Waktu Undian (WIB)', private.guestbook_sheet_wib(w.drawn_at))
    ))
$$;

revoke all on all functions in schema private from public, anon, authenticated;

commit;
