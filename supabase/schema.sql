-- Job Hunter Agent — Supabase schema
-- Run once in Supabase → SQL Editor → New query → Run.
-- The app talks to Supabase only from the server with the service-role key.
-- Row Level Security is enabled with NO policies, so the public "anon" key
-- cannot read anything (your CV, tokens and applications stay private).

create extension if not exists pgcrypto;

create table if not exists public.jobs (
  id                uuid primary key default gen_random_uuid(),
  source            text not null check (source in ('france_travail','wttj','indeed','hellowork','meteojob')),
  collection_mode   text not null check (collection_mode in ('cloud_api','browser_extension','sample')),
  external_id       text not null,
  url               text,
  title             text not null,
  company           text,
  location          text,
  contract_type     text,
  salary            text,
  remote            text,
  description       text,
  contact_email     text,
  published_at      timestamptz,
  collected_at      timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  is_sample         boolean not null default false,
  status            text not null default 'new' check (status in ('new','shortlisted','dismissed')),
  score             integer check (score between 1 and 10),
  score_method      text check (score_method in ('gemini','heuristic')),
  score_explanation text,
  matching_skills   text[] not null default '{}',
  missing_skills    text[] not null default '{}',
  scored_at         timestamptz,
  score_error       text,
  unique (source, external_id)
);
create index if not exists jobs_collected_at_idx on public.jobs (collected_at desc);
create index if not exists jobs_score_idx on public.jobs (score desc nulls last);

create table if not exists public.applications (
  id               uuid primary key default gen_random_uuid(),
  job_id           uuid not null unique references public.jobs(id) on delete cascade,
  status           text not null default 'preparing'
                   check (status in ('preparing','ready','gmail_draft','sent','applied','interview','offer','rejected')),
  letter_language  text not null default 'fr' check (letter_language in ('fr','en')),
  cover_letter     text,
  letter_method    text check (letter_method in ('gemini','template')),
  cv_suggestions   jsonb not null default '[]'::jsonb,
  recipient_email  text,
  email_subject    text,
  email_body       text,
  attach_cv        boolean not null default true,
  gmail_draft_id   text,
  gmail_message_id text,
  approved_at      timestamptz,
  sent_at          timestamptz,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.cv_documents (
  id          uuid primary key default gen_random_uuid(),
  file_name   text not null,
  mime_type   text not null,
  file_size   integer not null,
  raw_text    text not null,
  profile     jsonb not null,
  method      text not null check (method in ('gemini','heuristic')),
  uploaded_at timestamptz not null default now(),
  file_base64 text
);

create table if not exists public.sync_runs (
  id          uuid primary key default gen_random_uuid(),
  source      text not null,
  mode        text not null check (mode in ('cloud_api','browser_extension')),
  trigger     text not null check (trigger in ('cron','manual','extension')),
  status      text not null check (status in ('running','success','partial','error')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  found       integer not null default 0,
  inserted    integer not null default 0,
  updated     integer not null default 0,
  scored      integer not null default 0,
  message     text
);
create index if not exists sync_runs_started_at_idx on public.sync_runs (started_at desc);

create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.jobs         enable row level security;
alter table public.applications enable row level security;
alter table public.cv_documents enable row level security;
alter table public.sync_runs    enable row level security;
alter table public.app_settings enable row level security;
