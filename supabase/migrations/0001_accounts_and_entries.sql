-- ===========================================================================
-- Shelf — accounts and library entries
-- ===========================================================================

create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url   text,
  created_at   timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.library_entries (
  user_id           uuid not null references auth.users on delete cascade,
  -- text, not bigint: Jikan ids look like 'mal-85143' (src/lib/jikan.js)
  media_id          text not null,

  source            text not null default 'anilist',
  mal_id            bigint,
  type              text not null check (type in ('MANGA','MANHWA','MANHUA','ANIME')),
  title             text not null,
  cover_image       text,
  banner_image      text,
  color             text,
  total_units       int,
  format            text,
  release_status    text,
  genres            text[] not null default '{}',
  average_score     int,
  year              int,

  status            text not null check (status in ('CURRENT','PLANNING','COMPLETED','PAUSED','DROPPED')),
  progress          int  not null default 0 check (progress >= 0),
  score             int  not null default 0 check (score between 0 and 10),
  notes             text not null default '' check (char_length(notes) <= 5000),

  added_at          timestamptz not null,
  -- client clock: decides merges
  updated_at        timestamptz not null,
  deleted_at        timestamptz,
  -- DB clock: pull cursor only. A device with a slow clock would otherwise
  -- write rows dated in the past and no one would ever pull them.
  server_updated_at timestamptz not null default now(),

  primary key (user_id, media_id)
);

create index library_entries_pull_idx
  on public.library_entries (user_id, server_updated_at);

create function public.touch_server_updated_at() returns trigger
language plpgsql as $$
begin
  new.server_updated_at = now();
  return new;
end $$;

create trigger library_entries_touch
  before insert or update on public.library_entries
  for each row execute function public.touch_server_updated_at();

-- --------------------------------------------------------------------- RLS
-- `with check` is not optional. `using` alone governs read and update; without
-- `with check` a client can INSERT rows carrying somebody else's user_id.
alter table public.profiles        enable row level security;
alter table public.library_entries enable row level security;

create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "own entries" on public.library_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
