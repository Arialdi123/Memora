-- =============================================================================
-- MEMORA — Supabase PostgreSQL Row Level Security (RLS) Policies
-- Run this in the Supabase SQL Editor after running `npx prisma db push` or
-- `npx prisma migrate deploy`.
-- =============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.album_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_usage ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if re-running
DROP POLICY IF EXISTS "Owner can view own profile" ON public.users;
DROP POLICY IF EXISTS "Owner can update own profile" ON public.users;
DROP POLICY IF EXISTS "Owner can manage own media" ON public.media;
DROP POLICY IF EXISTS "Owner can manage own albums" ON public.albums;
DROP POLICY IF EXISTS "Owner can manage own album_media" ON public.album_media;
DROP POLICY IF EXISTS "Owner can manage own settings" ON public.user_settings;
DROP POLICY IF EXISTS "Owner can manage own upload_sessions" ON public.upload_sessions;
DROP POLICY IF EXISTS "Owner can view own storage_usage" ON public.storage_usage;

-- Users
CREATE POLICY "Owner can view own profile"
  ON public.users FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Owner can update own profile"
  ON public.users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Media
CREATE POLICY "Owner can manage own media"
  ON public.media FOR ALL
  USING (auth.uid() = "userId")
  WITH CHECK (auth.uid() = "userId");

-- Albums
CREATE POLICY "Owner can manage own albums"
  ON public.albums FOR ALL
  USING (auth.uid() = "userId")
  WITH CHECK (auth.uid() = "userId");

-- Album Media (verified through album ownership)
CREATE POLICY "Owner can manage own album_media"
  ON public.album_media FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.albums a
      WHERE a.id = album_media."albumId" AND a."userId" = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.albums a
      WHERE a.id = album_media."albumId" AND a."userId" = auth.uid()
    )
  );

-- User Settings
CREATE POLICY "Owner can manage own settings"
  ON public.user_settings FOR ALL
  USING (auth.uid() = "userId")
  WITH CHECK (auth.uid() = "userId");

-- Upload Sessions
CREATE POLICY "Owner can manage own upload_sessions"
  ON public.upload_sessions FOR ALL
  USING (auth.uid() = "userId")
  WITH CHECK (auth.uid() = "userId");

-- Storage Usage
CREATE POLICY "Owner can view own storage_usage"
  ON public.storage_usage FOR ALL
  USING (auth.uid() = "userId")
  WITH CHECK (auth.uid() = "userId");
