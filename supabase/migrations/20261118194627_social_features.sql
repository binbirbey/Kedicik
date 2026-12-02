/*
# EMLAKTAKAZAN Social Features Migration
1. Profile enhancements: city, office_brand, office_sub_name
2. Follow requests, DM system, user blocks, stories + story_views
3. Functions: get_dm_or_create, get_unread_dm_count, get_user_stats_by_city
4. RLS on all new tables
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS office_brand text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS office_sub_name text;
GRANT UPDATE (city, office_brand, office_sub_name) ON profiles TO authenticated;

CREATE TABLE IF NOT EXISTS follow_requests (
  follower_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  followed_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  PRIMARY KEY (follower_id, followed_id),
  CHECK (follower_id <> followed_id)
);
CREATE INDEX IF NOT EXISTS follow_requests_followed_idx ON follow_requests (followed_id, status);
CREATE INDEX IF NOT EXISTS follow_requests_follower_idx ON follow_requests (follower_id, status);
ALTER TABLE follow_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON follow_requests TO authenticated;
DROP POLICY IF EXISTS "select_follow_requests" ON follow_requests;
CREATE POLICY "select_follow_requests" ON follow_requests FOR SELECT TO authenticated USING (follower_id = auth.uid() OR followed_id = auth.uid());
DROP POLICY IF EXISTS "insert_follow_requests" ON follow_requests;
CREATE POLICY "insert_follow_requests" ON follow_requests FOR INSERT TO authenticated WITH CHECK (follower_id = auth.uid());
DROP POLICY IF EXISTS "update_follow_requests" ON follow_requests;
CREATE POLICY "update_follow_requests" ON follow_requests FOR UPDATE TO authenticated USING (followed_id = auth.uid()) WITH CHECK (followed_id = auth.uid());

CREATE TABLE IF NOT EXISTS dm_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_b uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (participant_a <> participant_b)
);
CREATE INDEX IF NOT EXISTS dm_conversations_a_idx ON dm_conversations (participant_a);
CREATE INDEX IF NOT EXISTS dm_conversations_b_idx ON dm_conversations (participant_b);
ALTER TABLE dm_conversations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON dm_conversations TO authenticated;
DROP POLICY IF EXISTS "select_dm_conversations" ON dm_conversations;
CREATE POLICY "select_dm_conversations" ON dm_conversations FOR SELECT TO authenticated USING (participant_a = auth.uid() OR participant_b = auth.uid());
DROP POLICY IF EXISTS "insert_dm_conversations" ON dm_conversations;
CREATE POLICY "insert_dm_conversations" ON dm_conversations FOR INSERT TO authenticated WITH CHECK (participant_a = auth.uid() OR participant_b = auth.uid());

CREATE TABLE IF NOT EXISTS dm_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dm_messages_conv_idx ON dm_messages (conversation_id, created_at DESC);
ALTER TABLE dm_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON dm_messages TO authenticated;
GRANT UPDATE (read_at) ON dm_messages TO authenticated;
DROP POLICY IF EXISTS "select_dm_messages" ON dm_messages;
CREATE POLICY "select_dm_messages" ON dm_messages FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM dm_conversations c WHERE c.id = dm_messages.conversation_id AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())));
DROP POLICY IF EXISTS "insert_dm_messages" ON dm_messages;
CREATE POLICY "insert_dm_messages" ON dm_messages FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid() AND EXISTS (SELECT 1 FROM dm_conversations c WHERE c.id = dm_messages.conversation_id AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())));
DROP POLICY IF EXISTS "mark_dm_read" ON dm_messages;
CREATE POLICY "mark_dm_read" ON dm_messages FOR UPDATE TO authenticated
USING (sender_id <> auth.uid() AND EXISTS (SELECT 1 FROM dm_conversations c WHERE c.id = dm_messages.conversation_id AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())))
WITH CHECK (read_at IS NOT NULL);

CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON user_blocks TO authenticated;
DROP POLICY IF EXISTS "select_own_blocks" ON user_blocks;
CREATE POLICY "select_own_blocks" ON user_blocks FOR SELECT TO authenticated USING (blocker_id = auth.uid() OR blocked_id = auth.uid());
DROP POLICY IF EXISTS "insert_own_blocks" ON user_blocks;
CREATE POLICY "insert_own_blocks" ON user_blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = auth.uid());
DROP POLICY IF EXISTS "delete_own_blocks" ON user_blocks;
CREATE POLICY "delete_own_blocks" ON user_blocks FOR DELETE TO authenticated USING (blocker_id = auth.uid());

CREATE TABLE IF NOT EXISTS stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  caption text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);
CREATE INDEX IF NOT EXISTS stories_user_idx ON stories (user_id, created_at DESC);
ALTER TABLE stories ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON stories TO authenticated;
DROP POLICY IF EXISTS "select_active_stories" ON stories;
CREATE POLICY "select_active_stories" ON stories FOR SELECT TO authenticated USING (expires_at > now());
DROP POLICY IF EXISTS "insert_own_stories" ON stories;
CREATE POLICY "insert_own_stories" ON stories FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "delete_own_stories" ON stories;
CREATE POLICY "delete_own_stories" ON stories FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS story_views (
  story_id uuid NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);
ALTER TABLE story_views ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON story_views TO authenticated;
DROP POLICY IF EXISTS "select_story_views" ON story_views;
CREATE POLICY "select_story_views" ON story_views FOR SELECT TO authenticated
USING (viewer_id = auth.uid() OR EXISTS (SELECT 1 FROM stories s WHERE s.id = story_views.story_id AND s.user_id = auth.uid()));
DROP POLICY IF EXISTS "insert_story_views" ON story_views;
CREATE POLICY "insert_story_views" ON story_views FOR INSERT TO authenticated WITH CHECK (viewer_id = auth.uid());

CREATE OR REPLACE FUNCTION get_dm_or_create(p_a uuid, p_b uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE conv_id uuid;
BEGIN
  SELECT id INTO conv_id FROM dm_conversations WHERE (participant_a = p_a AND participant_b = p_b) OR (participant_a = p_b AND participant_b = p_a) LIMIT 1;
  IF conv_id IS NULL THEN INSERT INTO dm_conversations (participant_a, participant_b) VALUES (p_a, p_b) RETURNING id INTO conv_id; END IF;
  RETURN conv_id;
END; $$;
REVOKE EXECUTE ON FUNCTION get_dm_or_create(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_dm_or_create(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION get_unread_dm_count(p_user uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cnt integer;
BEGIN
  SELECT count(*)::integer INTO cnt FROM dm_messages m JOIN dm_conversations c ON c.id = m.conversation_id WHERE m.sender_id <> p_user AND m.read_at IS NULL AND (c.participant_a = p_user OR c.participant_b = p_user);
  RETURN cnt;
END; $$;
REVOKE EXECUTE ON FUNCTION get_unread_dm_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_unread_dm_count(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION get_user_stats_by_city()
RETURNS TABLE(city_name text, user_count bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN QUERY SELECT COALESCE(NULLIF(p.city, ''), 'Belirtilmemis') AS city_name, count(*)::bigint AS user_count FROM profiles p GROUP BY p.city ORDER BY user_count DESC;
END; $$;
REVOKE EXECUTE ON FUNCTION get_user_stats_by_city() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_user_stats_by_city() TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'dm_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE dm_messages;
  END IF;
END $$;