/*
# Chat system enhancements: guest access, photos, daily limits

1. Modified Tables
- `chat_messages`: Added `image_url` (text, nullable) for photo messages
- `chat_messages`: Added `is_guest` (boolean, default false) to identify guest users
- `chat_messages`: Added `guest_ip` (text, nullable) to track guest IP for rate limiting
- `chat_messages`: Added `guest_nick` (text, nullable) for guest display name
- `chat_messages`: Made `user_id` nullable to allow guest messages without auth

2. Security
- Grant SELECT to anon role (guests can read chat)
- Grant INSERT to anon role (guests can send messages via RPC)
- Grant EXECUTE on send_chat_message to anon, authenticated
- Anon SELECT policy: anyone can read all chat messages
- Anon INSERT policy: guests can only insert with is_guest = true and user_id IS NULL
- Existing authenticated INSERT policy preserved for member messages

3. New Functions
- `send_chat_message`: SECURITY DEFINER function that enforces:
  - Guest daily limit: max 10 messages per day per IP
  - Photo limit: max 5 photos total per user or guest IP
  - Inserts message and returns the new row
  - Authenticated users get unlimited text messages
*/

-- Add new columns
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_guest boolean NOT NULL DEFAULT false;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS guest_ip text;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS guest_nick text;

-- Make user_id nullable for guest messages
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'chat_messages' AND column_name = 'user_id' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE chat_messages ALTER COLUMN user_id DROP NOT NULL;
  END IF;
END $$;

-- Grant access to anon role for guest chat
GRANT SELECT ON chat_messages TO anon;
GRANT INSERT ON chat_messages TO anon;

-- Anon can read all chat messages
DROP POLICY IF EXISTS "anon_select_chat_messages" ON chat_messages;
CREATE POLICY "anon_select_chat_messages"
ON chat_messages FOR SELECT
TO anon, authenticated
USING (true);

-- Anon can insert only guest messages (no user_id)
DROP POLICY IF EXISTS "anon_insert_chat_messages" ON chat_messages;
CREATE POLICY "anon_insert_chat_messages"
ON chat_messages FOR INSERT
TO anon
WITH CHECK (is_guest = true AND user_id IS NULL);

-- SECURITY DEFINER function for sending chat messages with rate limiting
CREATE OR REPLACE FUNCTION send_chat_message(
  p_room_key text,
  p_content text,
  p_author_name text,
  p_image_url text DEFAULT NULL,
  p_guest_ip text DEFAULT NULL,
  p_guest_nick text DEFAULT NULL
) RETURNS chat_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_today_count integer;
  v_photo_count integer;
  v_insert_row chat_messages;
BEGIN
  IF v_user_id IS NULL THEN
    -- Guest user: enforce 10 messages per day
    IF p_guest_ip IS NULL THEN
      RAISE EXCEPTION 'Misafir IP bilgisi gerekli.';
    END IF;

    SELECT COUNT(*) INTO v_today_count
    FROM chat_messages
    WHERE guest_ip = p_guest_ip
      AND created_at >= CURRENT_DATE;

    IF v_today_count >= 10 THEN
      RAISE EXCEPTION 'Günlük mesaj limitiniz doldu (10/gün). Üye olarak sınırsız mesaj gönderebilirsiniz.';
    END IF;

    -- Guest photo limit: 5 total
    IF p_image_url IS NOT NULL THEN
      SELECT COUNT(*) INTO v_photo_count
      FROM chat_messages
      WHERE guest_ip = p_guest_ip
        AND image_url IS NOT NULL;

      IF v_photo_count >= 5 THEN
        RAISE EXCEPTION 'Fotoğraf limitiniz doldu (en fazla 5 adet).';
      END IF;
    END IF;

    INSERT INTO chat_messages (room_key, content, author_name, image_url, is_guest, guest_ip, guest_nick, user_id)
    VALUES (p_room_key, p_content, p_author_name, p_image_url, true, p_guest_ip, p_guest_nick, NULL)
    RETURNING * INTO v_insert_row;
  ELSE
    -- Authenticated user: unlimited text, 5 photo limit
    IF p_image_url IS NOT NULL THEN
      SELECT COUNT(*) INTO v_photo_count
      FROM chat_messages
      WHERE user_id = v_user_id
        AND image_url IS NOT NULL;

      IF v_photo_count >= 5 THEN
        RAISE EXCEPTION 'Fotoğraf limitiniz doldu (en fazla 5 adet).';
      END IF;
    END IF;

    INSERT INTO chat_messages (room_key, content, author_name, image_url, is_guest, user_id)
    VALUES (p_room_key, p_content, p_author_name, p_image_url, false, v_user_id)
    RETURNING * INTO v_insert_row;
  END IF;

  RETURN v_insert_row;
END;
$$;

-- Grant execute on the send function to both roles
REVOKE EXECUTE ON FUNCTION send_chat_message(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION send_chat_message(text, text, text, text, text, text) TO anon, authenticated;

-- Add index for guest IP lookups (rate limiting)
CREATE INDEX IF NOT EXISTS idx_chat_messages_guest_ip ON chat_messages(guest_ip);
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created ON chat_messages(room_key, created_at DESC);
