/*
  # Site haritası: üye konumu, iletişim bilgisi ve ziyaretçi takibi

  - profiles: kayıt yeri (il zaten `city`; ilçe, mahalle ve yaklaşık koordinat eklendi).
  - get_member_contact(): e-posta ve telefon yalnızca GİRİŞ YAPMIŞ üyelere döner (auth.users doğrudan açılmaz).
  - visitor_presence: kayıtsız ziyaretçilerin yaklaşık (≈11 km hassasiyetli) konumu. IP saklanmaz.
    Yazma yalnızca Edge Function (service_role) ile yapılır; herkes okuyabilir.
*/

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS neighborhood text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reg_lat double precision;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reg_lng double precision;

CREATE OR REPLACE FUNCTION public.get_member_contact(p_user_id uuid)
RETURNS TABLE(email text, phone text, phone_verified boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Giriş yapmanız gerekiyor.';
  END IF;

  RETURN QUERY
  SELECT
    u.email::text,
    COALESCE(up.phone, p.phone)::text,
    (up.user_id IS NOT NULL)
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  LEFT JOIN public.user_phones up ON up.user_id = u.id
  WHERE u.id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_member_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_contact(uuid) TO authenticated;

CREATE TABLE IF NOT EXISTS public.visitor_presence (
  visitor_id uuid PRIMARY KEY,
  city text,
  region text,
  lat double precision,
  lng double precision,
  last_seen timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visitor_presence_last_seen_idx ON public.visitor_presence (last_seen DESC);

ALTER TABLE public.visitor_presence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_reads_visitor_presence" ON public.visitor_presence;
CREATE POLICY "anyone_reads_visitor_presence"
  ON public.visitor_presence FOR SELECT
  TO anon, authenticated USING (true);

REVOKE ALL ON public.visitor_presence FROM anon, authenticated;
GRANT SELECT ON public.visitor_presence TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visitor_presence TO service_role;
