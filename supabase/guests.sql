create table if not exists public.guest_workspaces (
  id uuid primary key,
  data jsonb not null,
  revision integer not null default 0,
  expires_at timestamptz not null
);
alter table public.guest_workspaces enable row level security;
create index if not exists guest_expiry_idx on public.guest_workspaces(expires_at);
-- Cleanup runs on workspace creation as well as scheduled collection.
create or replace function public.purge_expired_guests() returns void
language sql security definer set search_path = '' as $$
  delete from public.guest_workspaces where expires_at <= now();
$$;
revoke all on function public.purge_expired_guests() from public, anon, authenticated;
grant execute on function public.purge_expired_guests() to service_role;
