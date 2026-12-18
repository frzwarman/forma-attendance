
begin;

-- Add phone number to officials.
alter table public.guestbook_officials
  add column if not exists phone text not null default '';

-- Normalize phone numbers automatically.
alter table public.guestbook_officials
  add column if not exists phone_key text
  generated always as (
    public.guestbook_phone_key(phone)
  ) stored;

-- Prevent duplicate phone numbers.
create unique index if not exists guestbook_officials_phone_key_idx
  on public.guestbook_officials(phone_key)
  where phone_key <> '';

-- Remove old matching functions.
drop function if exists public.guestbook_official_stays(text[]);
drop function if exists public.guestbook_official_stays(text, text);

-- Public lookup using phone number ONLY.
create function public.guestbook_official_stays(p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_phone_key text;
begin
  if p_phone is null or length(p_phone) > 32 then
    return '[]'::jsonb;
  end if;

  v_phone_key := public.guestbook_phone_key(p_phone);

  if length(v_phone_key) not between 8 and 15 then
    return '[]'::jsonb;
  end if;

  return coalesce(
    (
      select jsonb_agg(
        to_jsonb(o) - 'id' - 'position' - 'key' - 'phone' - 'phone_key'
        order by o.position
      )
      from public.guestbook_officials o
      where o.phone_key = v_phone_key
    ),
    '[]'::jsonb
  );
end
$$;

revoke all on function public.guestbook_official_stays(text)
  from public;

grant execute on function public.guestbook_official_stays(text)
  to anon, authenticated;

commit;
