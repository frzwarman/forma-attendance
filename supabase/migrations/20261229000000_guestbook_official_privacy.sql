-- Officials' room, flights and tickets are no longer open to anyone who knows a phone number.
-- 1. Tickets move to a private bucket, guestbook-tickets, that only admins read and write. A phone gets a
--    one-minute link from the official-tickets Edge Function (supabase/functions/official-tickets).
-- 2. Every official has a random access code. guestbook_official_stays needs the phone AND the code; the
--    version that took the phone alone is dropped, so a page still open from before shows no cards.
-- 3. guestbook_mail_recipients gives the code only next to an e-mail an admin put on the list. The e-mail typed
--    at check-in can be anyone's: anybody can check in under someone else's number.
-- 4. The public guestbook-event bucket can no longer be listed by visitors; its files still open by their address.
-- NOT done here: files already in guestbook-event/tickets/ stay readable by address until an admin deletes them.
-- Rollback would open the data again: re-create the functions from 20261222100000_guestbook_official_email_blast.sql.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('guestbook-tickets', 'guestbook-tickets', false, 20971520, array['image/jpeg', 'application/pdf'])
on conflict (id) do update set public = false;
create policy "guestbook tickets admin read" on storage.objects
  for select to authenticated using (bucket_id = 'guestbook-tickets' and public.guestbook_is_admin());
create policy "guestbook tickets admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'guestbook-tickets' and public.guestbook_is_admin());
create policy "guestbook tickets admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'guestbook-tickets' and public.guestbook_is_admin());

drop policy if exists "guestbook event public read" on storage.objects;
create policy "guestbook event admin read" on storage.objects
  for select to authenticated using (bucket_id = 'guestbook-event' and public.guestbook_is_admin());

-- 10 hex digits of a version 4 UUID, all random: 2^40 codes per phone number.
-- ponytail: no limit on wrong guesses; add one if the logs ever show guessing.
alter table public.guestbook_officials
  add column access_code text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  check (access_code ~ '^[0-9A-F]{10}$');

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
  select coalesce(jsonb_object_agg(key, jsonb_build_object('d', ticket_departure, 'r', ticket_return, 'c', access_code)), '{}'::jsonb) into v_tickets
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
      departure_flights, return_flights, ticket_departure, ticket_return, access_code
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
      coalesce(v_tickets -> v_key ->> 'd', ''), coalesce(v_tickets -> v_key ->> 'r', ''),
      coalesce(v_tickets -> v_key ->> 'c', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
    );
  end loop;
  return v_n;
end
$$;

drop function public.guestbook_official_stays(text);
create function public.guestbook_official_stays(p_phone text, p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_phone_key text;
begin
  if p_phone is null or length(p_phone) > 32 or p_code is null or length(p_code) > 32 then return '[]'::jsonb; end if;
  v_phone_key := public.guestbook_phone_key(p_phone);
  if length(v_phone_key) not between 8 and 15 then return '[]'::jsonb; end if;
  return coalesce(
    (select jsonb_agg(to_jsonb(o) - 'id' - 'position' - 'key' - 'phone' - 'phone_key' - 'email' - 'access_code' order by o.position)
       from public.guestbook_officials o
      where o.phone_key = v_phone_key
        and o.access_code = upper(regexp_replace(p_code, '[^0-9A-Za-z]', '', 'g'))),
    '[]'::jsonb
  );
end
$$;
revoke all on function public.guestbook_official_stays(text, text) from public;
grant execute on function public.guestbook_official_stays(text, text) to anon, authenticated;

create or replace function public.guestbook_mail_recipients() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.guestbook_is_admin() then raise exception 'Hanya admin yang dapat mengirim e-mail'; end if;
  return coalesce(
    (select jsonb_agg(
              to_jsonb(o) - 'phone_key' - 'departure_flights' - 'return_flights' - 'ticket_departure' - 'ticket_return'
                || jsonb_build_object(
                     'access_code', case when o.email <> '' then o.access_code else '' end,
                     'email', coalesce(nullif(o.email, ''), c.email, ''),
                     'email_from', case when o.email <> '' then 'list' when c.email is not null then 'checkin' else '' end)
              order by o.position)
       from public.guestbook_officials o
       left join public.guestbook_checkins c on o.phone_key <> '' and c.phone_key = o.phone_key),
    '[]'::jsonb
  );
end
$$;

commit;
