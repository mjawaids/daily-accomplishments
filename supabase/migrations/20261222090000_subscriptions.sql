/* Subscription state on `profiles`, written only by the Paddle webhook.

   Security fix: `profiles` had an UPDATE policy (and the default table grants),
   so any signed-in user could set their own subscription_plan to 'pro' through
   the REST API. Clients only ever read this table; the signup trigger is
   SECURITY DEFINER and the webhook uses the service role, so neither needs
   client write access.

   Additive otherwise, so it is safe to apply before the code that uses it. */

drop policy if exists "Users can update their own profile" on public.profiles;
revoke insert, update, delete, truncate, references, trigger on public.profiles from anon, authenticated;
revoke select on public.profiles from anon;

alter table public.profiles
  add column if not exists paddle_subscription_id text,
  -- When the paid period ends (the next renewal, or the last day of access).
  add column if not exists current_period_ends_at timestamptz,
  -- Set while a cancellation is scheduled for the end of the period.
  add column if not exists cancel_at timestamptz,
  -- occurred_at of the newest Paddle event applied. Paddle doesn't deliver
  -- events in order, so older ones are skipped.
  add column if not exists paddle_event_at timestamptz;
