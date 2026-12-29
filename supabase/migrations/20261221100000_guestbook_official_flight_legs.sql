-- Officials: a trip can have several legs (connections): departure_flights and return_flights hold
-- [{ code, date, from_code, to_code, departure_time, arrival_time }]. The columns were added by hand on the live
-- project, so "if not exists". The import now keeps them (it dropped them before, losing the legs of every
-- re-upload), and refuses a phone number that appears twice in the file with a readable message.
-- Expand only. Rollback: alter table public.guestbook_officials drop column departure_flights, drop column return_flights;
begin;

alter table public.guestbook_officials
  add column if not exists departure_flights jsonb not null default '[]'::jsonb check (jsonb_typeof(departure_flights) = 'array' and jsonb_array_length(departure_flights) <= 10),
  add column if not exists return_flights jsonb not null default '[]'::jsonb check (jsonb_typeof(return_flights) = 'array' and jsonb_array_length(return_flights) <= 10);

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
      position, key, name, phone, hotel, room, room_type, smoking, check_in_day, check_in_time, check_out_day, check_out_time,
      flight_code, flight_date, flight_time, from_code, to_code,
      return_flight_code, return_flight_date, return_flight_time, return_from_code, return_to_code,
      departure_flights, return_flights, ticket_departure, ticket_return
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
      coalesce(v_row -> 'departure_flights', '[]'::jsonb), coalesce(v_row -> 'return_flights', '[]'::jsonb),
      coalesce(v_tickets -> v_key ->> 'd', ''), coalesce(v_tickets -> v_key ->> 'r', '')
    );
  end loop;
  return v_n;
end
$$;

commit;
