-- NoStylist — initial schema
-- Tables, indexes, RLS policies, storage bucket and helper functions.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  city text,
  latitude double precision,
  longitude double precision,
  timezone text,
  language text not null default 'en',
  temperature_unit text not null default 'C' check (temperature_unit in ('C', 'F')),
  style_preferences text[] not null default '{}',
  preferred_colors text[] not null default '{}',
  avoided_colors text[] not null default '{}',
  preferred_occasions text[] not null default '{}',
  ai_preferences jsonb not null default '{}'::jsonb,
  notification_prefs jsonb not null default '{}'::jsonb,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- create profile automatically on sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- wardrobe_items
-- ---------------------------------------------------------------------------
create table public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  image_path text,
  category text not null check (category in ('tops', 'bottoms', 'outerwear', 'shoes', 'accessories')),
  subcategory text,
  primary_color text,
  secondary_colors text[] not null default '{}',
  pattern text,
  material text,
  season text[] not null default '{}',
  style_tags text[] not null default '{}',
  formality smallint check (formality between 1 and 5),
  occasions text[] not null default '{}',
  description text,
  notes text,
  is_favorite boolean not null default false,
  wear_count integer not null default 0,
  last_worn_at date,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wardrobe_items_user_idx on public.wardrobe_items (user_id, status, created_at desc);
create index wardrobe_items_user_category_idx on public.wardrobe_items (user_id, category);

create trigger wardrobe_items_updated_at before update on public.wardrobe_items
  for each row execute function public.set_updated_at();

alter table public.wardrobe_items enable row level security;

create policy "wardrobe_select_own" on public.wardrobe_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "wardrobe_insert_own" on public.wardrobe_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "wardrobe_update_own" on public.wardrobe_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "wardrobe_delete_own" on public.wardrobe_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- outfits
-- ---------------------------------------------------------------------------
create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text,
  occasion text,
  style text,
  season text,
  mood text,
  color_palette text[] not null default '{}',
  styling_tips text[] not null default '{}',
  weather_notes text,
  reasoning text,
  source text not null default 'ai' check (source in ('ai', 'manual', 'chat')),
  is_favorite boolean not null default false,
  wear_count integer not null default 0,
  last_worn_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index outfits_user_idx on public.outfits (user_id, created_at desc);

create trigger outfits_updated_at before update on public.outfits
  for each row execute function public.set_updated_at();

alter table public.outfits enable row level security;

create policy "outfits_select_own" on public.outfits
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "outfits_insert_own" on public.outfits
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "outfits_update_own" on public.outfits
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "outfits_delete_own" on public.outfits
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- outfit_items
-- ---------------------------------------------------------------------------
create table public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits (id) on delete cascade,
  wardrobe_item_id uuid not null references public.wardrobe_items (id) on delete cascade,
  position smallint not null default 0,
  category text,
  unique (outfit_id, wardrobe_item_id)
);

create index outfit_items_outfit_idx on public.outfit_items (outfit_id);
create index outfit_items_item_idx on public.outfit_items (wardrobe_item_id);

alter table public.outfit_items enable row level security;

create policy "outfit_items_select_own" on public.outfit_items
  for select to authenticated using (
    exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
  );
create policy "outfit_items_insert_own" on public.outfit_items
  for insert to authenticated with check (
    exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
    and exists (select 1 from public.wardrobe_items w where w.id = wardrobe_item_id and w.user_id = (select auth.uid()))
  );
create policy "outfit_items_update_own" on public.outfit_items
  for update to authenticated using (
    exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
    and exists (select 1 from public.wardrobe_items w where w.id = wardrobe_item_id and w.user_id = (select auth.uid()))
  );
create policy "outfit_items_delete_own" on public.outfit_items
  for delete to authenticated using (
    exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- outfit_calendar
-- ---------------------------------------------------------------------------
create table public.outfit_calendar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  outfit_id uuid not null references public.outfits (id) on delete cascade,
  scheduled_date date not null,
  occasion text,
  notes text,
  status text not null default 'planned' check (status in ('planned', 'worn', 'skipped')),
  created_at timestamptz not null default now()
);

create index outfit_calendar_user_date_idx on public.outfit_calendar (user_id, scheduled_date);
create index outfit_calendar_outfit_idx on public.outfit_calendar (outfit_id);

alter table public.outfit_calendar enable row level security;

create policy "calendar_select_own" on public.outfit_calendar
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "calendar_insert_own" on public.outfit_calendar
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
  );
create policy "calendar_update_own" on public.outfit_calendar
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "calendar_delete_own" on public.outfit_calendar
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- wear_logs (history of worn outfits / items)
-- ---------------------------------------------------------------------------
create table public.wear_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  outfit_id uuid references public.outfits (id) on delete cascade,
  wardrobe_item_id uuid references public.wardrobe_items (id) on delete cascade,
  worn_on date not null default current_date,
  created_at timestamptz not null default now(),
  check (outfit_id is not null or wardrobe_item_id is not null)
);

create index wear_logs_user_idx on public.wear_logs (user_id, worn_on desc);
create index wear_logs_outfit_idx on public.wear_logs (outfit_id);
create index wear_logs_item_idx on public.wear_logs (wardrobe_item_id);

alter table public.wear_logs enable row level security;

create policy "wear_logs_select_own" on public.wear_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "wear_logs_insert_own" on public.wear_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "wear_logs_delete_own" on public.wear_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- collections
-- ---------------------------------------------------------------------------
create table public.outfit_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text,
  created_at timestamptz not null default now()
);

create index outfit_collections_user_idx on public.outfit_collections (user_id);

alter table public.outfit_collections enable row level security;

create policy "collections_select_own" on public.outfit_collections
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "collections_insert_own" on public.outfit_collections
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "collections_update_own" on public.outfit_collections
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "collections_delete_own" on public.outfit_collections
  for delete to authenticated using ((select auth.uid()) = user_id);

create table public.collection_outfits (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.outfit_collections (id) on delete cascade,
  outfit_id uuid not null references public.outfits (id) on delete cascade,
  unique (collection_id, outfit_id)
);

create index collection_outfits_collection_idx on public.collection_outfits (collection_id);
create index collection_outfits_outfit_idx on public.collection_outfits (outfit_id);

alter table public.collection_outfits enable row level security;

create policy "collection_outfits_select_own" on public.collection_outfits
  for select to authenticated using (
    exists (select 1 from public.outfit_collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  );
create policy "collection_outfits_insert_own" on public.collection_outfits
  for insert to authenticated with check (
    exists (select 1 from public.outfit_collections c where c.id = collection_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.outfits o where o.id = outfit_id and o.user_id = (select auth.uid()))
  );
create policy "collection_outfits_delete_own" on public.collection_outfits
  for delete to authenticated using (
    exists (select 1 from public.outfit_collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- chat
-- ---------------------------------------------------------------------------
create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index chat_sessions_user_idx on public.chat_sessions (user_id, updated_at desc);

create trigger chat_sessions_updated_at before update on public.chat_sessions
  for each row execute function public.set_updated_at();

alter table public.chat_sessions enable row level security;

create policy "chat_sessions_select_own" on public.chat_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "chat_sessions_insert_own" on public.chat_sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "chat_sessions_update_own" on public.chat_sessions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "chat_sessions_delete_own" on public.chat_sessions
  for delete to authenticated using ((select auth.uid()) = user_id);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index chat_messages_session_idx on public.chat_messages (session_id, created_at);

alter table public.chat_messages enable row level security;

create policy "chat_messages_select_own" on public.chat_messages
  for select to authenticated using (
    exists (select 1 from public.chat_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );
create policy "chat_messages_insert_own" on public.chat_messages
  for insert to authenticated with check (
    exists (select 1 from public.chat_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );
create policy "chat_messages_delete_own" on public.chat_messages
  for delete to authenticated using (
    exists (select 1 from public.chat_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- ai_usage (rate limiting for AI endpoints)
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);

create index ai_usage_user_time_idx on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;

create policy "ai_usage_select_own" on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_usage_insert_own" on public.ai_usage
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- mark an outfit as worn: updates outfit, all its items, calendar and log
-- ---------------------------------------------------------------------------
create or replace function public.mark_outfit_worn(p_outfit_id uuid, p_date date default current_date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not exists (select 1 from public.outfits where id = p_outfit_id and user_id = v_uid) then
    raise exception 'Outfit not found';
  end if;

  update public.outfits
     set wear_count = wear_count + 1,
         last_worn_at = greatest(coalesce(last_worn_at, p_date), p_date)
   where id = p_outfit_id;

  update public.wardrobe_items w
     set wear_count = w.wear_count + 1,
         last_worn_at = greatest(coalesce(w.last_worn_at, p_date), p_date)
    from public.outfit_items oi
   where oi.outfit_id = p_outfit_id
     and oi.wardrobe_item_id = w.id
     and w.user_id = v_uid;

  insert into public.wear_logs (user_id, outfit_id, worn_on) values (v_uid, p_outfit_id, p_date);

  update public.outfit_calendar
     set status = 'worn'
   where outfit_id = p_outfit_id and user_id = v_uid and scheduled_date = p_date;
end;
$$;

create or replace function public.mark_item_worn(p_item_id uuid, p_date date default current_date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  update public.wardrobe_items
     set wear_count = wear_count + 1,
         last_worn_at = greatest(coalesce(last_worn_at, p_date), p_date)
   where id = p_item_id and user_id = v_uid;
  if not found then
    raise exception 'Item not found';
  end if;
  insert into public.wear_logs (user_id, wardrobe_item_id, worn_on) values (v_uid, p_item_id, p_date);
end;
$$;

-- delete the calling user's account and all their data (cascades)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.mark_outfit_worn(uuid, date) from public, anon;
grant execute on function public.mark_outfit_worn(uuid, date) to authenticated;
revoke all on function public.mark_item_worn(uuid, date) from public, anon;
grant execute on function public.mark_item_worn(uuid, date) to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- storage: private bucket, each user owns the folder named after their id
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "wardrobe_storage_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wardrobe_storage_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wardrobe_storage_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wardrobe_storage_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
