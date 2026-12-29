-- Kamar & Penerbangan: an admin uploads each official's flight tickets, one for the departure and one for the
-- arrival (PDF or picture, in the guestbook-event bucket under tickets/), and the official downloads them
-- after checking in. ticket_departure / ticket_arrival hold the bucket path, empty for none.
-- guestbook_official_stays already gives back every column but id, position and key, so the phone receives
-- them too. Uploading a new list (guestbook_officials_import) keeps the tickets of the names that are still on
-- it (matched by key): the file has no ticket columns.
-- Expand only. Rollback: restore guestbook_officials_import from 20261213000000_guestbook_officials.sql, then
-- alter table public.guestbook_officials drop column ticket_departure, drop column ticket_arrival;
begin;

alter table public.guestbook_officials
  add column ticket_departure text not null default '' check (ticket_departure ~ '^(tickets/[A-Za-z0-9._-]{1,200})?$'),
  add column ticket_arrival text not null default '' check (ticket_arrival ~ '^(tickets/[A-Za-z0-9._-]{1,200})?$');

create or replace function public.guestbook_officials_import(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb;
  v_n integer;
  v_name text;
  v_key text;
  v_tickets jsonb;
begin
  if not public.guestbook_is_admin() then raise exception 'Hanya admin yang dapat mengatur kamar dan penerbangan'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Daftar tidak valid'; end if;
  if jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'Isi 1 sampai 500 nama'; end if;
  perform pg_advisory_xact_lock(hashtext('guestbook_officials'));
  select coalesce(jsonb_object_agg(key, jsonb_build_object('d', ticket_departure, 'a', ticket_arrival)), '{}'::jsonb)
    into v_tickets from public.guestbook_officials;
  delete from public.guestbook_officials where true;
  for v_row, v_n in select e, n from jsonb_array_elements(p_rows) with ordinality as u(e, n) loop
    v_name := btrim(coalesce(v_row ->> 'name', ''));
    if v_name = '' then raise exception 'Nama di baris % kosong', v_n; end if;
    v_key := btrim(coalesce(v_row ->> 'key', ''));
    insert into public.guestbook_officials (
      position, key, name, phone, hotel, room, room_type, smoking, check_in_day, check_in_time, check_out_day, check_out_time,
      flight_code, flight_date, flight_time, from_code, to_code, ticket_departure, ticket_arrival
    ) values (
      v_n, v_key, v_name, btrim(coalesce(v_row ->> 'phone', '')),
      btrim(coalesce(v_row ->> 'hotel', '')), btrim(coalesce(v_row ->> 'room', '')), btrim(coalesce(v_row ->> 'room_type', '')),
      coalesce((v_row ->> 'smoking')::boolean, false),
      btrim(coalesce(v_row ->> 'check_in_day', '')), btrim(coalesce(v_row ->> 'check_in_time', '')),
      btrim(coalesce(v_row ->> 'check_out_day', '')), btrim(coalesce(v_row ->> 'check_out_time', '')),
      btrim(coalesce(v_row ->> 'flight_code', '')), btrim(coalesce(v_row ->> 'flight_date', '')), btrim(coalesce(v_row ->> 'flight_time', '')),
      btrim(coalesce(v_row ->> 'from_code', '')), btrim(coalesce(v_row ->> 'to_code', '')),
      coalesce(v_tickets -> v_key ->> 'd', ''), coalesce(v_tickets -> v_key ->> 'a', '')
    );
  end loop;
  return v_n;
end
$$;

commit;
