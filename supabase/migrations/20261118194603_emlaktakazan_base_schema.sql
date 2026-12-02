/*
# EMLAKTAKAZAN - Combined base schema
Tables: profiles, listings, listing_likes, listing_comments, follows, user_favorites, user_presence, support_messages, chat_messages, listing_messages, saved_ai_analyses.
Storage buckets: avatars, listing-photos, listing-authority-docs.
Functions: approve_listing, reject_listing, increment_listing_views, get_site_stats, get_favorite_counts, get_listing_favoriters, reset_listing_approval_on_owner_edit (trigger).
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  office_name text,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('agent', 'owner')),
  avatar_url text,
  bio text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  property_type text NOT NULL CHECK (property_type IN ('Daire', 'Villa', 'Ofis', 'Arsa', 'Dükkan')),
  city text NOT NULL,
  district text NOT NULL,
  neighborhood text,
  price numeric(14,2) NOT NULL CHECK (price >= 0),
  area numeric(10,2) NOT NULL CHECK (area > 0),
  rooms text,
  floor text,
  features text[] NOT NULL DEFAULT '{}',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  image_urls text[] NOT NULL DEFAULT '{}',
  latitude double precision,
  longitude double precision,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'passive')),
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.listing_likes (
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.listing_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.follows (
  follower_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  followed_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);

CREATE INDEX IF NOT EXISTS listings_location_idx ON public.listings (city, district, property_type, status);
CREATE INDEX IF NOT EXISTS listings_user_idx ON public.listings (user_id, status);
CREATE INDEX IF NOT EXISTS listing_comments_listing_idx ON public.listing_comments (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS follows_followed_idx ON public.follows (followed_id);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.profiles TO anon, authenticated;
GRANT SELECT ON public.listings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.listings TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.listing_likes TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.listing_comments TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.follows TO authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "public_profiles_read" ON public.profiles;
CREATE POLICY "public_profiles_read" ON public.profiles FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "users_insert_own_profile" ON public.profiles;
CREATE POLICY "users_insert_own_profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "users_update_own_profile" ON public.profiles;
CREATE POLICY "users_update_own_profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "public_active_listings_read" ON public.listings;
CREATE POLICY "public_active_listings_read" ON public.listings FOR SELECT TO anon, authenticated USING (status = 'active' OR auth.uid() = user_id);
DROP POLICY IF EXISTS "users_insert_own_listings" ON public.listings;
CREATE POLICY "users_insert_own_listings" ON public.listings FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "users_update_own_listings" ON public.listings;
CREATE POLICY "users_update_own_listings" ON public.listings FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "users_delete_own_listings" ON public.listings;
CREATE POLICY "users_delete_own_listings" ON public.listings FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "authenticated_read_likes" ON public.listing_likes;
CREATE POLICY "authenticated_read_likes" ON public.listing_likes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "users_insert_own_likes" ON public.listing_likes;
CREATE POLICY "users_insert_own_likes" ON public.listing_likes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "users_delete_own_likes" ON public.listing_likes;
CREATE POLICY "users_delete_own_likes" ON public.listing_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "public_read_comments" ON public.listing_comments;
CREATE POLICY "public_read_comments" ON public.listing_comments FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "users_insert_own_comments" ON public.listing_comments;
CREATE POLICY "users_insert_own_comments" ON public.listing_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "users_delete_own_comments" ON public.listing_comments;
CREATE POLICY "users_delete_own_comments" ON public.listing_comments FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "authenticated_read_follows" ON public.follows;
CREATE POLICY "authenticated_read_follows" ON public.follows FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "users_insert_own_follows" ON public.follows;
CREATE POLICY "users_insert_own_follows" ON public.follows FOR INSERT TO authenticated WITH CHECK (auth.uid() = follower_id);
DROP POLICY IF EXISTS "users_delete_own_follows" ON public.follows;
CREATE POLICY "users_delete_own_follows" ON public.follows FOR DELETE TO authenticated USING (auth.uid() = follower_id);

-- Tighten grants
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.listings FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.listing_likes FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.listing_comments FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.follows FROM anon;
REVOKE UPDATE, DELETE ON public.profiles FROM authenticated;
REVOKE UPDATE ON public.listing_likes FROM authenticated;
REVOKE UPDATE ON public.listing_comments FROM authenticated;
REVOKE UPDATE ON public.follows FROM authenticated;

-- Lock owner columns
REVOKE INSERT, UPDATE ON public.listings FROM authenticated;
GRANT INSERT (title, description, property_type, city, district, neighborhood, price, area, rooms, floor, features, details, image_urls, latitude, longitude, status) ON public.listings TO authenticated;
GRANT UPDATE (title, description, property_type, city, district, neighborhood, price, area, rooms, floor, features, details, image_urls, latitude, longitude, status, updated_at) ON public.listings TO authenticated;
REVOKE INSERT ON public.listing_likes FROM authenticated;
GRANT INSERT (listing_id) ON public.listing_likes TO authenticated;
REVOKE INSERT ON public.listing_comments FROM authenticated;
GRANT INSERT (listing_id, body) ON public.listing_comments TO authenticated;
REVOKE INSERT ON public.follows FROM authenticated;
GRANT INSERT (followed_id) ON public.follows TO authenticated;
GRANT UPDATE (display_name, office_name, avatar_url, bio) ON public.profiles TO authenticated;

-- Visitor role
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('agent', 'visitor', 'owner'));

-- User favorites
CREATE TABLE IF NOT EXISTS public.user_favorites (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_key text NOT NULL CHECK (char_length(listing_key) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_key)
);
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.user_favorites TO authenticated;
DROP POLICY IF EXISTS "users_read_own_favorites" ON public.user_favorites;
CREATE POLICY "users_read_own_favorites" ON public.user_favorites FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "users_insert_own_favorites" ON public.user_favorites;
CREATE POLICY "users_insert_own_favorites" ON public.user_favorites FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "users_delete_own_favorites" ON public.user_favorites;
CREATE POLICY "users_delete_own_favorites" ON public.user_favorites FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Avatar storage
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true) ON CONFLICT (id) DO UPDATE SET public = true;
DROP POLICY IF EXISTS "public_read_profile_avatars" ON storage.objects;
CREATE POLICY "public_read_profile_avatars" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'avatars');
DROP POLICY IF EXISTS "users_upload_own_profile_avatar" ON storage.objects;
CREATE POLICY "users_upload_own_profile_avatar" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "users_update_own_profile_avatar" ON storage.objects;
CREATE POLICY "users_update_own_profile_avatar" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "users_delete_own_profile_avatar" ON storage.objects;
CREATE POLICY "users_delete_own_profile_avatar" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Fix profiles table-level UPDATE grant
GRANT UPDATE ON public.profiles TO authenticated;

-- Listing photos storage
INSERT INTO storage.buckets (id, name, public) VALUES ('listing-photos', 'listing-photos', true) ON CONFLICT (id) DO UPDATE SET public = true;
DROP POLICY IF EXISTS "public_read_listing_photos" ON storage.objects;
CREATE POLICY "public_read_listing_photos" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'listing-photos');
DROP POLICY IF EXISTS "users_upload_own_listing_photos" ON storage.objects;
CREATE POLICY "users_upload_own_listing_photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'listing-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "users_update_own_listing_photos" ON storage.objects;
CREATE POLICY "users_update_own_listing_photos" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'listing-photos' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'listing-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "users_delete_own_listing_photos" ON storage.objects;
CREATE POLICY "users_delete_own_listing_photos" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'listing-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Approval system
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected'));
UPDATE public.listings SET approval_status = 'approved' WHERE approval_status = 'pending';
DROP POLICY IF EXISTS "public_active_listings_read" ON public.listings;
CREATE POLICY "public_active_listings_read" ON public.listings FOR SELECT TO anon, authenticated USING (approval_status = 'approved' OR auth.uid() = user_id);

-- Admin functions
CREATE OR REPLACE FUNCTION public.approve_listing(target_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (auth.jwt() ->> 'email') <> 'hakan1000gol@gmail.com' THEN RAISE EXCEPTION 'Yetkisiz erişim' USING ERRCODE = '42501'; END IF;
  UPDATE public.listings SET approval_status = 'approved' WHERE id = target_id;
END; $$;
REVOKE EXECUTE ON FUNCTION public.approve_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_listing(uuid) TO authenticated;

-- Expand property types
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_property_type_check;
ALTER TABLE listings ADD CONSTRAINT listings_property_type_check CHECK (
  property_type = ANY (ARRAY[
    'Daire', 'Rezidans', 'Müstakil Ev', 'Villa', 'Çiftlik Evi', 'Köşk & Konak', 'Yalı', 'Yalı Dairesi', 'Yazlık', 'Kooperatif', 'Bungalow', 'Tiny House', 'Butik Otel', 'Günlük Kiralık',
    'Arsa', 'İmarsız', 'Tarla', 'Bağ', 'Bahçe',
    'Ofis', 'Dükkan', 'Depo', 'Fabrika', 'Otel', 'Plaza', 'İş Hanı', 'AVM', 'Büro', 'Showroom', 'Akaryakıt İstasyonu', 'Restoran', 'Atölye',
    'Apartman Dairesi', 'Çiftlik', 'Bina', 'Komple Bina', 'Devre Mülk', 'Turistik Tesis', 'Garaj & Park Yeri', 'Hamam, Sauna & Spa', 'İmalathane',
    'İş Hanı Katı & Ofisi', 'Maden Ocağı', 'Okul', 'Otopark', 'Pazar Yeri', 'Plaza Katı & Ofisi', 'Rezidans Katı & Ofisi', 'Spor Tesisi', 'Toplantı & Etkinlik Salonu',
    'Ticari Gayrimenkul'
  ]::text[])
);

-- Seller verification
ALTER TABLE listings ADD COLUMN IF NOT EXISTS seller_type text NOT NULL DEFAULT 'owner';
ALTER TABLE listings ADD COLUMN IF NOT EXISTS property_number text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS agent_office_name text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS agent_authority_number text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS agent_myk_number text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS authority_document_path text;
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_seller_type_check;
ALTER TABLE listings ADD CONSTRAINT listings_seller_type_check CHECK (seller_type IN ('owner', 'agent'));
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_agent_details_check;
ALTER TABLE listings ADD CONSTRAINT listings_agent_details_check CHECK (
  seller_type = 'owner' OR (length(trim(coalesce(agent_office_name, ''))) > 0 AND length(trim(coalesce(agent_authority_number, ''))) > 0 AND length(trim(coalesce(agent_myk_number, ''))) > 0 AND length(trim(coalesce(authority_document_path, ''))) > 0)
);
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_property_number_check;
ALTER TABLE listings ADD CONSTRAINT listings_property_number_check CHECK (length(trim(coalesce(property_number, ''))) > 0) NOT VALID;
GRANT INSERT (seller_type, property_number, agent_office_name, agent_authority_number, agent_myk_number, authority_document_path) ON listings TO authenticated;
DROP POLICY IF EXISTS "admin_read_all_listings" ON listings;
CREATE POLICY "admin_read_all_listings" ON listings FOR SELECT TO authenticated USING ((auth.jwt() ->> 'email') = 'hakan1000gol@gmail.com');
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('listing-authority-docs', 'listing-authority-docs', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']) ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];
DROP POLICY IF EXISTS "agents_upload_own_authority_docs" ON storage.objects;
CREATE POLICY "agents_upload_own_authority_docs" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'listing-authority-docs' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "owner_or_admin_read_authority_docs" ON storage.objects;
CREATE POLICY "owner_or_admin_read_authority_docs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'listing-authority-docs' AND ((storage.foldername(name))[1] = auth.uid()::text OR (auth.jwt() ->> 'email') = 'hakan1000gol@gmail.com'));

-- Support messages
CREATE TABLE IF NOT EXISTS support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('suggestion', 'comment', 'complaint')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1000),
  contact_email text CHECK (contact_email IS NULL OR char_length(contact_email) <= 200),
  user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;
GRANT INSERT (category, message, contact_email) ON support_messages TO anon, authenticated;
GRANT SELECT ON support_messages TO authenticated;
DROP POLICY IF EXISTS "insert_support_messages" ON support_messages;
CREATE POLICY "insert_support_messages" ON support_messages FOR INSERT TO anon, authenticated WITH CHECK (user_id IS NULL OR user_id = auth.uid());
DROP POLICY IF EXISTS "admin_select_support_messages" ON support_messages;
CREATE POLICY "admin_select_support_messages" ON support_messages FOR SELECT TO authenticated USING (auth.jwt() ->> 'email' = 'hakan1000gol@gmail.com');

-- Chat messages
CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_key text NOT NULL CHECK (room_key ~ '^(genel|turkiye|il-[0-9]+)$'),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 40),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_room_created_idx ON chat_messages (room_key, created_at DESC);
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON chat_messages TO authenticated;
GRANT INSERT (room_key, author_name, content) ON chat_messages TO authenticated;
DROP POLICY IF EXISTS "select_chat_messages" ON chat_messages;
CREATE POLICY "select_chat_messages" ON chat_messages FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "insert_own_chat_messages" ON chat_messages;
CREATE POLICY "insert_own_chat_messages" ON chat_messages FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'chat_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE chat_messages;
  END IF;
END $$;

-- Listing messages
CREATE TABLE IF NOT EXISTS listing_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listing_messages_thread_idx ON listing_messages (listing_id, buyer_id, created_at);
ALTER TABLE listing_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON listing_messages FROM anon, authenticated;
GRANT SELECT ON listing_messages TO authenticated;
GRANT INSERT (listing_id, buyer_id, body) ON listing_messages TO authenticated;
GRANT UPDATE (read_at) ON listing_messages TO authenticated;
DROP POLICY IF EXISTS "select_listing_messages" ON listing_messages;
CREATE POLICY "select_listing_messages" ON listing_messages FOR SELECT TO authenticated
USING (buyer_id = auth.uid() OR EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_messages.listing_id AND l.user_id = auth.uid()));
DROP POLICY IF EXISTS "insert_listing_messages" ON listing_messages;
CREATE POLICY "insert_listing_messages" ON listing_messages FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid() AND EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_messages.listing_id AND l.user_id IS NOT NULL AND l.user_id <> listing_messages.buyer_id AND (l.user_id = auth.uid() OR listing_messages.buyer_id = auth.uid())));
DROP POLICY IF EXISTS "mark_listing_messages_read" ON listing_messages;
CREATE POLICY "mark_listing_messages_read" ON listing_messages FOR UPDATE TO authenticated
USING (sender_id <> auth.uid() AND (buyer_id = auth.uid() OR EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_messages.listing_id AND l.user_id = auth.uid())))
WITH CHECK (sender_id <> auth.uid() AND (buyer_id = auth.uid() OR EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_messages.listing_id AND l.user_id = auth.uid())));
REVOKE ALL ON chat_messages FROM anon, authenticated;
GRANT SELECT ON chat_messages TO authenticated;
GRANT INSERT (room_key, author_name, content) ON chat_messages TO authenticated;
REVOKE ALL ON support_messages FROM anon, authenticated;
GRANT INSERT (category, message, contact_email) ON support_messages TO anon, authenticated;
GRANT SELECT ON support_messages TO authenticated;

-- Rejection reason + owner status
ALTER TABLE listings ADD COLUMN IF NOT EXISTS rejection_reason text;
GRANT SELECT (rejection_reason) ON listings TO authenticated;
DROP POLICY IF EXISTS "public_active_listings_read" ON listings;
CREATE POLICY "public_active_listings_read" ON listings FOR SELECT TO anon, authenticated
USING ((approval_status = 'approved' AND status = 'active') OR auth.uid() = user_id);
GRANT DELETE ON listings TO authenticated;
DROP FUNCTION IF EXISTS reject_listing(uuid);
CREATE OR REPLACE FUNCTION reject_listing(target_id uuid, reason text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(auth.jwt() ->> 'email', '') <> 'hakan1000gol@gmail.com' THEN RAISE EXCEPTION 'Bu işlem için yönetici yetkisi gerekir'; END IF;
  UPDATE listings SET approval_status = 'rejected', rejection_reason = NULLIF(LEFT(TRIM(COALESCE(reason, '')), 500), '') WHERE id = target_id;
END; $$;
REVOKE EXECUTE ON FUNCTION reject_listing(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION reject_listing(uuid, text) TO authenticated;

-- Recreate listing_comments with proper policies
DROP TABLE IF EXISTS listing_comments CASCADE;
CREATE TABLE IF NOT EXISTS listing_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listing_comments_listing_idx ON listing_comments (listing_id, created_at DESC);
ALTER TABLE listing_comments ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON listing_comments TO anon, authenticated;
GRANT INSERT (listing_id, body) ON listing_comments TO authenticated;
GRANT DELETE ON listing_comments TO authenticated;
DROP POLICY IF EXISTS "select_listing_comments" ON listing_comments;
CREATE POLICY "select_listing_comments" ON listing_comments FOR SELECT TO anon, authenticated
USING (EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_comments.listing_id AND ((l.approval_status = 'approved' AND l.status = 'active') OR l.user_id = auth.uid())));
DROP POLICY IF EXISTS "insert_listing_comments" ON listing_comments;
CREATE POLICY "insert_listing_comments" ON listing_comments FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_comments.listing_id AND l.approval_status = 'approved' AND l.status = 'active'));
DROP POLICY IF EXISTS "delete_listing_comments" ON listing_comments;
CREATE POLICY "delete_listing_comments" ON listing_comments FOR DELETE TO authenticated
USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM listings l WHERE l.id = listing_comments.listing_id AND l.user_id = auth.uid()));

-- Reset approval on owner edit
CREATE OR REPLACE FUNCTION public.reset_listing_approval_on_owner_edit() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.approval_status = 'approved' AND auth.uid() IS NOT NULL AND auth.uid() = OLD.user_id
     AND (NEW.title, NEW.description, NEW.property_type, NEW.city, NEW.district, NEW.neighborhood, NEW.price, NEW.area, NEW.rooms, NEW.floor, NEW.features, NEW.details, NEW.image_urls, NEW.latitude, NEW.longitude)
     IS DISTINCT FROM (OLD.title, OLD.description, OLD.property_type, OLD.city, OLD.district, OLD.neighborhood, OLD.price, OLD.area, OLD.rooms, OLD.floor, OLD.features, OLD.details, OLD.image_urls, OLD.latitude, NEW.longitude)
  THEN NEW.approval_status := 'pending'; NEW.rejection_reason := NULL; END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.reset_listing_approval_on_owner_edit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS listings_reset_approval_on_owner_edit ON public.listings;
CREATE TRIGGER listings_reset_approval_on_owner_edit BEFORE UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.reset_listing_approval_on_owner_edit();

-- Video support
ALTER TABLE listings ADD COLUMN IF NOT EXISTS video_url text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS video_file_size bigint;
UPDATE storage.buckets SET file_size_limit = 104857600, allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm','video/quicktime'] WHERE name = 'listing-photos';
GRANT UPDATE (video_url, video_file_size) ON listings TO authenticated;

-- Saved AI analyses
CREATE TABLE IF NOT EXISTS saved_ai_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL, city text NOT NULL, district text NOT NULL, neighborhood text,
  property_type text NOT NULL, area numeric NOT NULL, listing_mode text NOT NULL,
  low numeric NOT NULL, high numeric NOT NULL, price_per_square_meter numeric NOT NULL,
  unit text NOT NULL DEFAULT 'TL', confidence integer NOT NULL DEFAULT 0, summary text NOT NULL,
  report_json jsonb, signals_json jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE saved_ai_analyses ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_saved_ai_analyses_user_id ON saved_ai_analyses(user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_ai_analyses TO authenticated;
DROP POLICY IF EXISTS "select_own_saved_analyses" ON saved_ai_analyses;
CREATE POLICY "select_own_saved_analyses" ON saved_ai_analyses FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_saved_analyses" ON saved_ai_analyses;
CREATE POLICY "insert_own_saved_analyses" ON saved_ai_analyses FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_saved_analyses" ON saved_ai_analyses;
CREATE POLICY "update_own_saved_analyses" ON saved_ai_analyses FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_saved_analyses" ON saved_ai_analyses;
CREATE POLICY "delete_own_saved_analyses" ON saved_ai_analyses FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Views, presence, favoriters
ALTER TABLE listings ADD COLUMN IF NOT EXISTS views integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS user_presence (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_seen timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE user_presence ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON user_presence TO anon, authenticated;
GRANT INSERT, UPDATE ON user_presence TO authenticated;
DROP POLICY IF EXISTS "Anyone can read presence" ON user_presence;
CREATE POLICY "Anyone can read presence" ON user_presence FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Users can insert own presence" ON user_presence;
CREATE POLICY "Users can insert own presence" ON user_presence FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update own presence" ON user_presence;
CREATE POLICY "Users can update own presence" ON user_presence FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION increment_listing_views(p_listing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN UPDATE listings SET views = views + 1 WHERE id = p_listing_id; END; $$;
REVOKE EXECUTE ON FUNCTION increment_listing_views(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION increment_listing_views(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION get_site_stats() RETURNS TABLE(total_users bigint, online_users bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY SELECT (SELECT count(*)::bigint FROM profiles), (SELECT count(*)::bigint FROM user_presence WHERE last_seen > now() - interval '2 minutes');
END; $$;
REVOKE EXECUTE ON FUNCTION get_site_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_site_stats() TO anon, authenticated;

CREATE OR REPLACE FUNCTION get_favorite_counts() RETURNS TABLE(listing_key text, count bigint) LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT listing_key, count(*)::bigint FROM user_favorites GROUP BY listing_key $$;
REVOKE EXECUTE ON FUNCTION get_favorite_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_favorite_counts() TO anon, authenticated;

CREATE OR REPLACE FUNCTION get_listing_favoriters(p_listing_id text) RETURNS TABLE(user_id uuid, display_name text, favorited_at timestamptz) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM listings WHERE id::text = p_listing_id AND user_id = auth.uid()) THEN
    RETURN QUERY SELECT uf.user_id, p.display_name, uf.created_at FROM user_favorites uf LEFT JOIN profiles p ON p.id = uf.user_id WHERE uf.listing_key = p_listing_id ORDER BY uf.created_at DESC;
  END IF;
END; $$;
REVOKE EXECUTE ON FUNCTION get_listing_favoriters(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_listing_favoriters(text) TO authenticated;

-- Ada/parsel columns
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'listings' AND column_name = 'ada') THEN ALTER TABLE listings ADD COLUMN ada text; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'listings' AND column_name = 'parsel') THEN ALTER TABLE listings ADD COLUMN parsel text; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'listings' AND column_name = 'location_hidden') THEN ALTER TABLE listings ADD COLUMN location_hidden boolean NOT NULL DEFAULT false; END IF; END $$;

GRANT INSERT (video_url, ada, parsel, location_hidden) ON public.listings TO authenticated;
GRANT UPDATE (video_url, ada, parsel, location_hidden) ON public.listings TO authenticated;

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS parcel_geometry text;
GRANT INSERT (parcel_geometry) ON public.listings TO authenticated;
GRANT UPDATE (parcel_geometry) ON public.listings TO authenticated;
