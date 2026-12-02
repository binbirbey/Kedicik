/*
# Create public site visitor counter
- site_metrics table with single fixed row (id=1) for total_visits count
- increment_site_visits() SECURITY DEFINER function
- RLS enabled, read-only for anon+authenticated, increments via RPC only
*/

CREATE TABLE IF NOT EXISTS public.site_metrics (
  id integer PRIMARY KEY CHECK (id = 1),
  total_visits bigint NOT NULL DEFAULT 0 CHECK (total_visits >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_metrics ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.site_metrics TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read site metrics" ON public.site_metrics;
CREATE POLICY "Anyone can read site metrics"
ON public.site_metrics FOR SELECT
TO anon, authenticated
USING (true);

INSERT INTO public.site_metrics (id, total_visits)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.increment_site_visits()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_total bigint;
BEGIN
  UPDATE public.site_metrics
  SET total_visits = total_visits + 1, updated_at = now()
  WHERE id = 1
  RETURNING total_visits INTO next_total;

  RETURN next_total;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_site_visits() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_site_visits() TO anon, authenticated;