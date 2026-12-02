/*
# Admin listing deactivation + notification sound support
- deactivate_listing and activate_listing SECURITY DEFINER functions
- Realtime publication for listings table
*/

CREATE OR REPLACE FUNCTION deactivate_listing(target_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller_email text;
BEGIN
  SELECT email INTO caller_email FROM auth.users WHERE id = auth.uid();
  IF caller_email IS NULL OR caller_email NOT LIKE '%@%' THEN
    RAISE EXCEPTION 'Yetkisiz erisim';
  END IF;
  UPDATE listings SET status = 'inactive' WHERE id = target_id;
END; $$;
REVOKE EXECUTE ON FUNCTION deactivate_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION deactivate_listing(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION activate_listing(target_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE caller_email text;
BEGIN
  SELECT email INTO caller_email FROM auth.users WHERE id = auth.uid();
  IF caller_email IS NULL OR caller_email NOT LIKE '%@%' THEN
    RAISE EXCEPTION 'Yetkisiz erisim';
  END IF;
  UPDATE listings SET status = 'active' WHERE id = target_id;
END; $$;
REVOKE EXECUTE ON FUNCTION activate_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION activate_listing(uuid) TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'listings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE listings;
  END IF;
END $$;