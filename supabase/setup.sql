-- 田记 · Supabase 设置
-- 在 Supabase 项目的 SQL Editor 里整段贴上，按 Run。可以重复执行。

-- 1) 日记：一个人一天一行，内容放在 data（JSON）
create table if not exists public.days (
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  date       text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- 每个人只能看、改自己的日记
alter table public.days enable row level security;
drop policy if exists "days: read own"   on public.days;
drop policy if exists "days: insert own" on public.days;
drop policy if exists "days: update own" on public.days;
drop policy if exists "days: delete own" on public.days;
create policy "days: read own"   on public.days for select using (auth.uid() = user_id);
create policy "days: insert own" on public.days for insert with check (auth.uid() = user_id);
create policy "days: update own" on public.days for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "days: delete own" on public.days for delete using (auth.uid() = user_id);

-- 让登录的人可以用这张表（上面的规则仍然只让他碰自己的）
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.days to authenticated;

-- 手机写了，电脑马上看到（实时同步）
do $$ begin
  alter publication supabase_realtime add table public.days;
exception when duplicate_object then null; end $$;

-- 2) 三餐照片：私有，放在 photos/<自己的 id>/ 下面
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "photos: read own"   on storage.objects;
drop policy if exists "photos: add own"    on storage.objects;
drop policy if exists "photos: change own" on storage.objects;
drop policy if exists "photos: delete own" on storage.objects;
create policy "photos: read own"   on storage.objects for select using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: add own"    on storage.objects for insert with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: change own" on storage.objects for update using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos: delete own" on storage.objects for delete using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 让接口马上认得新表
notify pgrst, 'reload schema';
