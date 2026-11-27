-- Only the server service role can consume these atomic quotas.
create table if not exists public.request_quotas (
  bucket text primary key,
  uses integer not null,
  expires_at timestamptz not null
);
alter table public.request_quotas enable row level security;
create or replace function public.consume_quota(bucket text, max_uses integer, window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare accepted boolean;
begin
  if max_uses < 1 or window_seconds < 1 then return false; end if;
  insert into public.request_quotas as q values (bucket, 1, now() + make_interval(secs => window_seconds))
  on conflict on constraint request_quotas_pkey do update set
    uses = case when q.expires_at <= now() then 1 else q.uses + 1 end,
    expires_at = case when q.expires_at <= now() then now() + make_interval(secs => window_seconds) else q.expires_at end
  where q.expires_at <= now() or q.uses < max_uses
  returning true into accepted;
  delete from public.request_quotas q where q.expires_at < now() - interval '2 days';
  return coalesce(accepted, false);
end;
$$;
revoke all on function public.consume_quota(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_quota(text, integer, integer) to service_role;
