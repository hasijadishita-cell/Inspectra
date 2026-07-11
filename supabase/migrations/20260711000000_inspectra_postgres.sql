create table if not exists public.inspectra_users (
  id uuid primary key,
  supabase_user_id uuid unique not null references auth.users(id) on delete cascade,
  email text unique not null,
  name text not null default '',
  picture text,
  auth_provider text not null default 'supabase',
  created_at timestamptz not null default now()
);

create table if not exists public.inspectra_inspections (
  id uuid primary key,
  user_id uuid not null references public.inspectra_users(id) on delete cascade,
  name text not null,
  address text not null,
  inspection_type text not null check (inspection_type in ('Entry', 'Routine', 'Exit', 'Other')),
  inspection_date date not null,
  tenant_name text not null default '',
  inspector_name text not null,
  status text not null default 'Draft' check (status in ('Draft', 'In Progress', 'Completed')),
  rooms jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inspectra_photos (
  id uuid primary key,
  user_id uuid not null references public.inspectra_users(id) on delete cascade,
  storage_path text not null,
  original_filename text,
  content_type text not null,
  size bigint not null,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.inspectra_chat_sessions (
  id uuid primary key,
  user_id uuid not null references public.inspectra_users(id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inspectra_chat_messages (
  id uuid primary key,
  session_id uuid not null references public.inspectra_chat_sessions(id) on delete cascade,
  user_id uuid not null references public.inspectra_users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists inspectra_inspections_user_updated_idx
  on public.inspectra_inspections(user_id, updated_at desc);
create index if not exists inspectra_photos_user_id_idx
  on public.inspectra_photos(user_id, id);
create index if not exists inspectra_chat_sessions_user_updated_idx
  on public.inspectra_chat_sessions(user_id, updated_at desc);
create index if not exists inspectra_chat_messages_session_created_idx
  on public.inspectra_chat_messages(session_id, created_at);

alter table public.inspectra_users enable row level security;
alter table public.inspectra_inspections enable row level security;
alter table public.inspectra_photos enable row level security;
alter table public.inspectra_chat_sessions enable row level security;
alter table public.inspectra_chat_messages enable row level security;
