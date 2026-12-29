-- Kirim E-mail: an admin writes one message, filled in with each official's own data (name, room,
-- check-out day and time...), and sends it to everyone on Kamar & Penerbangan. The admin page sends it
-- through the Google Sheet's Apps Script (scripts/google-sheet/Code.gs, MailApp), a batch at a time.
-- 1. guestbook_officials.email, from an optional E-mail column of the file (or the edit popup).
-- 2. guestbook_officials_import keeps it; guestbook_official_stays leaves it out, as it does the phone.
-- 3. guestbook_mail_recipients(): admin-only, every official with the e-mail to write to: the list's own,
--    else the one typed at check-in under the same phone number.
-- 4. guestbook_mail_endpoint(): admin-only, the script's URL and secret, so the admin's browser can post
--    to it directly and show what was sent (pg_net cannot read the script's answer behind its redirect).
-- Expand only. Rollback: drop function public.guestbook_mail_endpoint(); drop function public.guestbook_mail_recipients();
-- re-create guestbook_officials_import from 20261221100000_guestbook_official_flight_legs.sql and
-- guestbook_official_stays from 20261221000000_guestbook_official_phone_matching.sql;
-- alter table public.guestbook_officials drop column email;
begin;

alter table public.guestbook_officials
  add column if not exists email text not null default '' check (length(email) <= 160);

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
  if exists (
    select 1 from jsonb_array_elements(p_rows) as r(value)
     where public.guestbook_phone_key(btrim(coalesce(r.value ->> 'phone', ''))) <> ''
     group by public.guestbook_phone_key(btrim(r.value ->> 'phone'))
    having count(*) > 1
  ) then raise exception 'Terdapat nomor telepon duplikat dalam file import.'; end if;
  perform pg_advisory_xact_lock(hashtext('guestbook_officials'));
  select coalesce(jsonb_object_agg(key, jsonb_build_object('d', ticket_departure, 'r', ticket_return)), '{}'::jsonb) into v_tickets
    from public.guestbook_officials;
  delete from public.guestbook_officials where true;
  for v_row, v_n in select e, n from jsonb_array_elements(p_rows) with ordinality as u(e, n) loop
    v_name := btrim(coalesce(v_row ->> 'name', ''));
    if v_name = '' then raise exception 'Nama di baris % kosong', v_n; end if;
    v_key := btrim(coalesce(v_row ->> 'key', ''));
    insert into public.guestbook_officials (
      position, key, name, phone, email, hotel, room, room_type, smoking, check_in_day, check_in_time, check_out_day, check_out_time,
      flight_code, flight_date, flight_time, from_code, to_code,
      return_flight_code, return_flight_date, return_flight_time, return_from_code, return_to_code,
      departure_flights, return_flights, ticket_departure, ticket_return
    ) values (
      v_n, v_key, v_name, btrim(coalesce(v_row ->> 'phone', '')), btrim(coalesce(v_row ->> 'email', '')),
      btrim(coalesce(v_row ->> 'hotel', '')), btrim(coalesce(v_row ->> 'room', '')), btrim(coalesce(v_row ->> 'room_type', '')),
      coalesce((v_row ->> 'smoking')::boolean, false),
      btrim(coalesce(v_row ->> 'check_in_day', '')), btrim(coalesce(v_row ->> 'check_in_time', '')),
      btrim(coalesce(v_row ->> 'check_out_day', '')), btrim(coalesce(v_row ->> 'check_out_time', '')),
      btrim(coalesce(v_row ->> 'flight_code', '')), btrim(coalesce(v_row ->> 'flight_date', '')), btrim(coalesce(v_row ->> 'flight_time', '')),
      btrim(coalesce(v_row ->> 'from_code', '')), btrim(coalesce(v_row ->> 'to_code', '')),
      btrim(coalesce(v_row ->> 'return_flight_code', '')), btrim(coalesce(v_row ->> 'return_flight_date', '')), btrim(coalesce(v_row ->> 'return_flight_time', '')),
      btrim(coalesce(v_row ->> 'return_from_code', '')), btrim(coalesce(v_row ->> 'return_to_code', '')),
      coalesce(v_row -> 'departure_flights', '[]'::jsonb), coalesce(v_row -> 'return_flights', '[]'::jsonb),
      coalesce(v_tickets -> v_key ->> 'd', ''), coalesce(v_tickets -> v_key ->> 'r', '')
    );
  end loop;
  return v_n;
end
$$;


create or replace function public.guestbook_official_stays(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_phone_key text;
begin
  if p_phone is null or length(p_phone) > 32 then return '[]'::jsonb; end if;
  v_phone_key := public.guestbook_phone_key(p_phone);
  if length(v_phone_key) not between 8 and 15 then return '[]'::jsonb; end if;
  return coalesce(
    (select jsonb_agg(to_jsonb(o) - 'id' - 'position' - 'key' - 'phone' - 'phone_key' - 'email' order by o.position)
       from public.guestbook_officials o
      where o.phone_key = v_phone_key),
    '[]'::jsonb
  );
end
$$;

create function public.guestbook_mail_recipients() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.guestbook_is_admin() then raise exception 'Hanya admin yang dapat mengirim e-mail'; end if;
  return coalesce(
    (select jsonb_agg(
              to_jsonb(o) - 'phone_key' - 'departure_flights' - 'return_flights' - 'ticket_departure' - 'ticket_return'
                || jsonb_build_object(
                     'email', coalesce(nullif(o.email, ''), c.email, ''),
                     'email_from', case when o.email <> '' then 'list' when c.email is not null then 'checkin' else '' end)
              order by o.position)
       from public.guestbook_officials o
       left join public.guestbook_checkins c on o.phone_key <> '' and c.phone_key = o.phone_key),
    '[]'::jsonb
  );
end
$$;

create function public.guestbook_mail_endpoint() returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  if not public.guestbook_is_admin() then raise exception 'Hanya admin yang dapat mengirim e-mail'; end if;
  return (select jsonb_build_object('url', url, 'secret', secret) from private.guestbook_sheet);
end
$$;

revoke all on function public.guestbook_mail_recipients() from public;
revoke all on function public.guestbook_mail_endpoint() from public;
grant execute on function public.guestbook_mail_recipients() to authenticated;
grant execute on function public.guestbook_mail_endpoint() to authenticated;

commit;
