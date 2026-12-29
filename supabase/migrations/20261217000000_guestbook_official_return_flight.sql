-- Kamar & Penerbangan: a name has two flights, the departure (the existing flight_* and from/to columns,
-- "Keberangkatan") and the return ("Kepulangan": return_flight_*, return_from_code, return_to_code), and two
-- tickets, ticket_departure and ticket_return. ticket_return replaces ticket_arrival from
-- 20261216000000_guestbook_official_tickets.sql (copied over; the old column stays, unused, so a client
-- still deployed keeps working: drop it in a later migration). guestbook_official_stays returns every column
-- but id, position and key, so the phone gets the new ones too. A new list keeps the tickets of names still on it.
-- Expand only. Rollback: restore guestbook_officials_import from 20261216000000_guestbook_official_tickets.sql, then
-- alter table public.guestbook_officials drop column return_flight_code, drop column return_flight_date,
-- drop column return_flight_time, drop column return_from_code, drop column return_to_code, drop column ticket_return;
begin;

alter table public.guestbook_officials
  add column return_flight_code text not null default '' check (length(return_flight_code) <= 120),
  add column return_flight_date text not null default '' check (length(return_flight_date) <= 120),
  add column return_flight_time text not null default '' check (length(return_flight_time) <= 120),
  add column return_from_code text not null default '' check (length(return_from_code) <= 120),
  add column return_to_code text not null default '' check (length(return_to_code) <= 120),
  add column ticket_return text not null default '' check (ticket_return ~ '^(tickets/[A-Za-z0-9._-]{1,200})?$');
update public.guestbook_officials set ticket_return = ticket_arrival where true;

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
  select coalesce(jsonb_object_agg(key, jsonb_build_object('d', ticket_departure, 'r', ticket_return)), '{}'::jsonb)
    into v_tickets from public.guestbook_officials;
  delete from public.guestbook_officials where true;
  for v_row, v_n in select e, n from jsonb_array_elements(p_rows) with ordinality as u(e, n) loop
    v_name := btrim(coalesce(v_row ->> 'name', ''));
    if v_name = '' then raise exception 'Nama di baris % kosong', v_n; end if;
    v_key := btrim(coalesce(v_row ->> 'key', ''));
    insert into public.guestbook_officials (
      position, key, name, phone, hotel, room, room_type, smoking, check_in_day, check_in_time, check_out_day, check_out_time,
      flight_code, flight_date, flight_time, from_code, to_code,
      return_flight_code, return_flight_date, return_flight_time, return_from_code, return_to_code,
      ticket_departure, ticket_return
    ) values (
      v_n, v_key, v_name, btrim(coalesce(v_row ->> 'phone', '')),
      btrim(coalesce(v_row ->> 'hotel', '')), btrim(coalesce(v_row ->> 'room', '')), btrim(coalesce(v_row ->> 'room_type', '')),
      coalesce((v_row ->> 'smoking')::boolean, false),
      btrim(coalesce(v_row ->> 'check_in_day', '')), btrim(coalesce(v_row ->> 'check_in_time', '')),
      btrim(coalesce(v_row ->> 'check_out_day', '')), btrim(coalesce(v_row ->> 'check_out_time', '')),
      btrim(coalesce(v_row ->> 'flight_code', '')), btrim(coalesce(v_row ->> 'flight_date', '')), btrim(coalesce(v_row ->> 'flight_time', '')),
      btrim(coalesce(v_row ->> 'from_code', '')), btrim(coalesce(v_row ->> 'to_code', '')),
      btrim(coalesce(v_row ->> 'return_flight_code', '')), btrim(coalesce(v_row ->> 'return_flight_date', '')), btrim(coalesce(v_row ->> 'return_flight_time', '')),
      btrim(coalesce(v_row ->> 'return_from_code', '')), btrim(coalesce(v_row ->> 'return_to_code', '')),
      coalesce(v_tickets -> v_key ->> 'd', ''), coalesce(v_tickets -> v_key ->> 'r', '')
    );
  end loop;
  return v_n;
end
$$;

commit;
