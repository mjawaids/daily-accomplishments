/* New accounts for the DailyWins list in Brevo.

   ibexoft.com calls brevo_signups() every 15 minutes (Brevo accepts calls only
   from known server addresses, and that site's is one). The answer is the
   accounts still waiting; the next call reports what became of them. An account
   waits until it is reported, so an outage on either side loses nobody.

   Only accounts created from an hour after this migration are ever handed out:
   by then the sign-in screen that tells people about the emails is live.

   Additive, so it is safe to apply before the code that goes with it. */

-- One row. ibexoft.com makes the key and never shows it; this is its SHA-256,
-- which can't be turned back into the key, so it may be public.
create table if not exists public.brevo_sync (
  id          boolean primary key default true check (id),
  key_sha256  text not null check (key_sha256 ~ '^[0-9a-f]{64}$'),
  since       timestamptz not null default now()
);

-- One row per account that is done.
create table if not exists public.brevo_signups (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  result   text not null check (result in ('added', 'unsubscribed', 'refused')),
  done_at  timestamptz not null default now()
);

-- Server-only: RLS with no policies, and no client grants.
alter table public.brevo_sync enable row level security;
alter table public.brevo_signups enable row level security;
revoke all on public.brevo_sync, public.brevo_signups from anon, authenticated;

insert into public.brevo_sync (key_sha256, since)
values ('7e68c3a2dfca6e390aca850e700d1cebb7992c06b3b9ac290d4a24671b1699e7', now() + interval '1 hour')
on conflict (id) do nothing;

/* p_done: [{"id": <user id>, "result": "added" | "unsubscribed" | "refused"}].
   Returns [{"id", "email", "name"}], oldest first, 50 at most.

   SECURITY DEFINER because clients can't read auth.users. It answers nobody
   without the key. */
create or replace function public.brevo_signups(p_key text, p_done jsonb default '[]')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  start timestamptz;
begin
  select s.since into start from public.brevo_sync s
  where s.key_sha256 = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if start is null then
    raise exception 'Wrong key' using errcode = '42501';
  end if;

  -- The join skips an account deleted in the meantime.
  insert into public.brevo_signups (user_id, result)
  select u.id, d.result
  from jsonb_to_recordset(p_done) as d(id uuid, result text)
  join auth.users u on u.id = d.id
  on conflict (user_id) do nothing;

  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'email', w.email, 'name', w.name) order by w.created_at)
    from (
      select u.id, u.email, u.created_at,
             left(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''), 100) as name
      from auth.users u
      where u.created_at >= start
        and u.email_confirmed_at is not null
        and u.email <> ''
        and not exists (select 1 from public.brevo_signups b where b.user_id = u.id)
      order by u.created_at
      limit 50
    ) w
  ), '[]'::jsonb);
end;
$$;

-- ibexoft.com has no account here. The key is the check.
revoke all on function public.brevo_signups(text, jsonb) from public, authenticated;
grant execute on function public.brevo_signups(text, jsonb) to anon, service_role;
