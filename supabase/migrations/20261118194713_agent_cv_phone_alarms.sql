/*
# Agent CV, expertise regions, phone number, and listing alarm preferences
- Profile enhancements: agent_cv, phone, 3 expertise regions (city/district/neighborhood)
- listing_alarms table for up to 3 saved alert criteria per user
- RLS on listing_alarms with owner-scoped CRUD
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS agent_cv text CHECK (char_length(coalesce(agent_cv, '')) <= 150);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_city_1 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_district_1 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_neighborhood_1 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_city_2 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_district_2 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_neighborhood_2 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_city_3 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_district_3 text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS expertise_neighborhood_3 text;

GRANT SELECT (agent_cv, phone, expertise_city_1, expertise_district_1, expertise_neighborhood_1, expertise_city_2, expertise_district_2, expertise_neighborhood_2, expertise_city_3, expertise_district_3, expertise_neighborhood_3) ON profiles TO anon, authenticated;
GRANT UPDATE (agent_cv, phone, expertise_city_1, expertise_district_1, expertise_neighborhood_1, expertise_city_2, expertise_district_2, expertise_neighborhood_2, expertise_city_3, expertise_district_3, expertise_neighborhood_3) ON profiles TO authenticated;

CREATE TABLE IF NOT EXISTS public.listing_alarms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Alarm',
  city text NOT NULL,
  district text,
  neighborhood text,
  street text,
  property_type text,
  min_price numeric,
  max_price numeric,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.listing_alarms ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.listing_alarms TO authenticated;

DROP POLICY IF EXISTS "select_own_alarms" ON public.listing_alarms;
CREATE POLICY "select_own_alarms" ON public.listing_alarms FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_alarms" ON public.listing_alarms;
CREATE POLICY "insert_own_alarms" ON public.listing_alarms FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_alarms" ON public.listing_alarms;
CREATE POLICY "update_own_alarms" ON public.listing_alarms FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_alarms" ON public.listing_alarms;
CREATE POLICY "delete_own_alarms" ON public.listing_alarms FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS listing_alarms_user_idx ON public.listing_alarms (user_id, is_active);