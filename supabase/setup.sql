-- ============================================================
-- MY CLOSET:Supabase の準備用SQL
-- Supabase の管理画面 → SQL Editor に全部貼り付けて「Run」を押す。
-- 何回実行しても同じ状態になるように書いてある。
-- ============================================================


-- ------------------------------------------------------------
-- 1. 着用記録の表(1人につき1日1件)
-- ------------------------------------------------------------
create table if not exists public.outfits (
  id         bigint generated always as identity primary key,
  -- 持ち主。保存するときに、ログイン中のユーザーが自動で入る
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  worn_on    date not null,              -- 着た日
  memo       text not null default '',   -- メモ
  photo_path text,                       -- 写真置き場の中でのファイルの場所(写真なしなら空)
  created_at timestamptz not null default now(),
  unique (user_id, worn_on)              -- 同じ人・同じ日の記録は1件だけ
);

-- RLS(行ごとの鍵)をオンにする。オンにすると、下のルールで許可したことしかできなくなる
alter table public.outfits enable row level security;

-- ルール:ログインしている人は「自分の記録」だけを読む・作る・変える・消すことができる
drop policy if exists "自分の記録を読む" on public.outfits;
create policy "自分の記録を読む" on public.outfits
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "自分の記録を作る" on public.outfits;
create policy "自分の記録を作る" on public.outfits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "自分の記録を変える" on public.outfits;
create policy "自分の記録を変える" on public.outfits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "自分の記録を消す" on public.outfits;
create policy "自分の記録を消す" on public.outfits
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- ------------------------------------------------------------
-- 2. 写真置き場(非公開、JPEGのみ、1枚2MBまで)
--    写真は「ユーザーID/日付.jpg」という場所に保存する
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('outfit-photos', 'outfit-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- ルール:ログインしている人は「自分のユーザーIDのフォルダ」の中だけを扱える
drop policy if exists "自分の写真を見る" on storage.objects;
create policy "自分の写真を見る" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'outfit-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "自分の写真を置く" on storage.objects;
create policy "自分の写真を置く" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'outfit-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "自分の写真を差し替える" on storage.objects;
create policy "自分の写真を差し替える" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'outfit-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'outfit-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "自分の写真を消す" on storage.objects;
create policy "自分の写真を消す" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'outfit-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
