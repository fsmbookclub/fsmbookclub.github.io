-- ============================================================
-- FSM Book Club · Supabase 스키마
-- Supabase Dashboard → SQL Editor 에 통째로 붙여 넣고 실행하세요.
-- 여러 번 실행해도 안전하도록 작성했습니다.
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- 1. 리뷰 테이블
-- ------------------------------------------------------------
create table if not exists public.book_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  author      text not null default '',
  book_title  text not null check (char_length(book_title) between 1 and 120),
  book_author text not null default '' check (char_length(book_author) <= 80),
  rating      smallint not null default 5 check (rating between 1 and 5),
  oneliner    text not null default '' check (char_length(oneliner) <= 80),
  body        text not null default '' check (char_length(body) <= 4000),
  photo_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists book_reviews_created_at_idx on public.book_reviews (created_at desc);
create index if not exists book_reviews_user_idx on public.book_reviews (user_id);

-- ------------------------------------------------------------
-- 2. 접근 권한 (SQL Editor로 만든 테이블은 grant를 직접 줘야 합니다)
-- ------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.book_reviews to anon, authenticated;
grant insert, update, delete on public.book_reviews to authenticated;

-- ------------------------------------------------------------
-- 3. RLS — 읽기는 누구나, 쓰기는 본인 리뷰만
-- ------------------------------------------------------------
alter table public.book_reviews enable row level security;

drop policy if exists "reviews are readable by everyone" on public.book_reviews;
create policy "reviews are readable by everyone"
  on public.book_reviews for select
  using (true);

drop policy if exists "members can insert own review" on public.book_reviews;
create policy "members can insert own review"
  on public.book_reviews for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "members can update own review" on public.book_reviews;
create policy "members can update own review"
  on public.book_reviews for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "members can delete own review" on public.book_reviews;
create policy "members can delete own review"
  on public.book_reviews for delete
  to authenticated
  using (auth.uid() = user_id);

-- ------------------------------------------------------------
-- 4. updated_at 자동 갱신
-- ------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists book_reviews_touch_updated_at on public.book_reviews;
create trigger book_reviews_touch_updated_at
  before update on public.book_reviews
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------
-- 5. 사진 저장용 Storage 버킷 (공개 읽기 / 본인 폴더만 쓰기)
--    경로 규칙: reviews/{auth.uid()}/{review_id}-{timestamp}.jpg
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('reviews', 'reviews', true)
on conflict (id) do update set public = true;

drop policy if exists "review photos are readable by everyone" on storage.objects;
create policy "review photos are readable by everyone"
  on storage.objects for select
  using (bucket_id = 'reviews');

drop policy if exists "members can upload own review photos" on storage.objects;
create policy "members can upload own review photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'reviews'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "members can update own review photos" on storage.objects;
create policy "members can update own review photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'reviews'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "members can delete own review photos" on storage.objects;
create policy "members can delete own review photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'reviews'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
