-- Kamar & Penerbangan: the officials' hotel room and flight, uploaded and edited by an admin (Excel or CSV),
-- shown on the check-in page as a room card and a boarding-pass card once an official checks in.
-- guestbook_officials is the list, readable and changeable by admins only. A phone never reads the list:
-- guestbook_official_stays(p_keys) gives back only the rows whose key (the name lowercased, without titles,
-- degrees or punctuation; set by the client) is one of the keys asked for, at most 10. A key is not
-- guessable beyond knowing the name, which is how the page matched before.
-- guestbook_officials_import replaces the whole list.
-- Expand only.
-- Rollback: drop functions public.guestbook_officials_import(jsonb) and public.guestbook_official_stays(text[]);
-- drop table public.guestbook_officials (this discards the list).
begin;

create table public.guestbook_officials (
  id uuid primary key default gen_random_uuid(),
  position int not null,
  key text not null check (length(key) between 1 and 120),
  name text not null check (length(name) between 1 and 120),
  hotel text not null default '' check (length(hotel) <= 120),
  room text not null default '' check (length(room) <= 120),
  room_type text not null default '' check (length(room_type) <= 120),
  smoking boolean not null default false,
  check_in_day text not null default '' check (length(check_in_day) <= 120),
  check_in_time text not null default '' check (length(check_in_time) <= 120),
  check_out_day text not null default '' check (length(check_out_day) <= 120),
  check_out_time text not null default '' check (length(check_out_time) <= 120),
  flight_code text not null default '' check (length(flight_code) <= 120),
  flight_date text not null default '' check (length(flight_date) <= 120),
  flight_time text not null default '' check (length(flight_time) <= 120),
  from_code text not null default '' check (length(from_code) <= 120),
  to_code text not null default '' check (length(to_code) <= 120),
  unique (key)
);
alter table public.guestbook_officials enable row level security;
revoke all on public.guestbook_officials from anon, authenticated;
grant select, insert, update, delete on public.guestbook_officials to authenticated;
create policy "guestbook officials admin read" on public.guestbook_officials
  for select to authenticated using (public.guestbook_is_admin());
create policy "guestbook officials admin insert" on public.guestbook_officials
  for insert to authenticated with check (public.guestbook_is_admin());
create policy "guestbook officials admin update" on public.guestbook_officials
  for update to authenticated using (public.guestbook_is_admin()) with check (public.guestbook_is_admin());
create policy "guestbook officials admin delete" on public.guestbook_officials
  for delete to authenticated using (public.guestbook_is_admin());

-- Unggah daftar: p_rows is the file's rows (the columns of the table, key included), and replaces the list.
-- Returns how many were added.
create function public.guestbook_officials_import(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb;
  v_n integer;
  v_name text;
  v_key text;
begin
  if not public.guestbook_is_admin() then raise exception 'Hanya admin yang dapat mengatur kamar dan penerbangan'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Daftar tidak valid'; end if;
  if jsonb_array_length(p_rows) not between 1 and 500 then raise exception 'Isi 1 sampai 500 nama'; end if;
  if exists (
  select 1
  from jsonb_array_elements(p_rows) AS r(value)
  where nullif(btrim(coalesce(r.value ->> 'phone', '')), '') is not null
  group by public.guestbook_phone_key(
    btrim(r.value ->> 'phone')
  )
  having count(*) > 1
) then
  raise exception 'Terdapat nomor telepon duplikat dalam file import.';
end if;
  perform pg_advisory_xact_lock(hashtext('guestbook_officials'));
  delete from public.guestbook_officials where true;
  for v_row, v_n in select e, n from jsonb_array_elements(p_rows) with ordinality as u(e, n) loop
    v_name := btrim(coalesce(v_row ->> 'name', ''));
    if v_name = '' then raise exception 'Nama di baris % kosong', v_n; end if;
    v_key := btrim(coalesce(v_row ->> 'key', ''));
    insert into public.guestbook_officials (
      position, key, name, phone, hotel, room, room_type, smoking, check_in_day, check_in_time, check_out_day, check_out_time,
      flight_code, flight_date, flight_time, from_code, to_code
    ) values (
      v_n,
v_key,
v_name,
btrim(coalesce(v_row ->> 'phone', '')),
btrim(coalesce(v_row ->> 'hotel', '')), btrim(coalesce(v_row ->> 'room', '')), btrim(coalesce(v_row ->> 'room_type', '')),
      coalesce((v_row ->> 'smoking')::boolean, false),
      btrim(coalesce(v_row ->> 'check_in_day', '')), btrim(coalesce(v_row ->> 'check_in_time', '')),
      btrim(coalesce(v_row ->> 'check_out_day', '')), btrim(coalesce(v_row ->> 'check_out_time', '')),
      btrim(coalesce(v_row ->> 'flight_code', '')), btrim(coalesce(v_row ->> 'flight_date', '')), btrim(coalesce(v_row ->> 'flight_time', '')),
      btrim(coalesce(v_row ->> 'from_code', '')), btrim(coalesce(v_row ->> 'to_code', ''))
    );
  end loop;
  return v_n;
end
$$;
revoke all on function public.guestbook_officials_import(jsonb) from public, anon;
grant execute on function public.guestbook_officials_import(jsonb) to authenticated;

-- The rows for the keys asked for (the names checked in on the phone), as a json array without id and position.
create function public.guestbook_official_stays(p_keys text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_keys is null or cardinality(p_keys) > 10 then raise exception 'Maksimal 10 nama'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(o) - 'id' - 'position' - 'key' order by o.position)
    from public.guestbook_officials o where o.key = any (p_keys)
  ), '[]'::jsonb);
end
$$;
revoke all on function public.guestbook_official_stays(text[]) from public;
grant execute on function public.guestbook_official_stays(text[]) to anon, authenticated;

commit;
