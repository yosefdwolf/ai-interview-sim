/** Bump SCHEMA_VERSION when SCHEMA changes. Every statement must be safe to run twice. */
export const SCHEMA_VERSION = 2;

export const SCHEMA = `
create table if not exists schema_meta (version int not null);

create table if not exists users (
  id uuid primary key,
  google_sub text unique not null,
  email text not null,
  name text not null,
  first_signed_in_at timestamptz not null default now(),
  notice_accepted_at timestamptz
);

create table if not exists interviews (
  id uuid primary key,
  user_id uuid not null references users(id),
  target_role text,
  length int not null check (length in (3, 5)),
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed', 'ended_early', 'failed')),
  end_reason text,
  questions jsonb not null default '[]',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  last_seen_at timestamptz not null default now(),
  deleted_at timestamptz,
  report_status text not null default 'none'
    check (report_status in ('none', 'generating', 'ready', 'failed')),
  report_started_at timestamptz
);
alter table interviews add column if not exists audio_erased_at timestamptz;
create index if not exists interviews_user on interviews (user_id, started_at desc);

create table if not exists turns (
  id uuid primary key,
  interview_id uuid not null references interviews(id),
  position int not null,
  question_index int not null,
  kind text not null check (kind in ('question', 'followup')),
  prompt_text text not null,
  transcript text,
  words jsonb,
  audio_path text,
  audio_mime text,
  audio_ms int,
  time_to_start_ms int,
  answer_ms int,
  asked_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (interview_id, position)
);

create table if not exists reports (
  interview_id uuid primary key references interviews(id),
  prompt_version text not null,
  model text not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists ratings (
  interview_id uuid primary key references interviews(id),
  score int not null check (score between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists ai_calls (
  id uuid primary key,
  interview_id uuid references interviews(id),
  turn_id uuid,
  step text not null,
  prompt_version text not null,
  model text not null,
  input jsonb,
  output jsonb,
  latency_ms int not null,
  cost_usd numeric(10, 6) not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists ai_calls_interview on ai_calls (interview_id, created_at);

-- Some hosts (Supabase) expose the public schema over a REST API. RLS with no policies closes it;
-- this app connects as the table owner, which is not affected.
alter table schema_meta enable row level security;
alter table users enable row level security;
alter table interviews enable row level security;
alter table turns enable row level security;
alter table reports enable row level security;
alter table ratings enable row level security;
alter table ai_calls enable row level security;
`;
