/*
  # Üye gizlilik ayarları

  Üyeler kendilerini haritadan gizleyebilir, telefonlarını ve e-postalarını saklayabilir.
  Ayarlar SUNUCUDA zorlanır: gizlenen bilgi, tabloya doğrudan sorgu atılsa bile dönmez.

  - member_privacy: ayarlar + ilçe/mahalle + yaklaşık koordinat. Yalnızca sahibi okuyup yazabilir.
  - profiles: telefon/ilçe/mahalle/koordinat sütunları herkese açık okunmaz hale getirildi
    (ilçe, mahalle ve koordinat member_privacy'ye taşındı; eski telefonlar contact_phone'a kopyalandı).
  - get_map_members(): yalnızca haritada görünmeyi kabul eden üyeleri döner (herkes çağırabilir).
  - get_member_details(): e-posta/telefon/ilçe/mahalle; yalnızca GİRİŞ YAPMIŞ üyeler çağırabilir ve
    kişinin gizlilik ayarlarına uyar (kişi kendi profilinde hepsini görür).

  DİKKAT (gelecek migration'lar): profiles artık sütun bazlı SELECT yetkisiyle çalışır. Bundan sonra profiles'a
  eklenen her sütun herkese açık olacaksa şu satırla ayrıca verilmelidir:
    GRANT SELECT (yeni_sutun) ON public.profiles TO anon, authenticated;
*/

CREATE TABLE IF NOT EXISTS public.member_privacy (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  show_on_map boolean NOT NULL DEFAULT true,
  show_phone boolean NOT NULL DEFAULT true,
  show_email boolean NOT NULL DEFAULT true,
  district text,
  neighborhood text,
  reg_lat double precision,
  reg_lng double precision,
  contact_phone text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.member_privacy ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_privacy_select" ON public.member_privacy;
CREATE POLICY "own_privacy_select" ON public.member_privacy FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_privacy_insert" ON public.member_privacy;
CREATE POLICY "own_privacy_insert" ON public.member_privacy FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_privacy_update" ON public.member_privacy;
CREATE POLICY "own_privacy_update" ON public.member_privacy FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON public.member_privacy FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.member_privacy TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_privacy TO service_role;

-- Önceki sürümde profiles'a eklenen konum sütunları ve eski telefonlar özel tabloya taşınır.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS neighborhood text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reg_lat double precision;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS reg_lng double precision;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;

INSERT INTO public.member_privacy (user_id, district, neighborhood, reg_lat, reg_lng)
SELECT p.id, p.district, p.neighborhood, p.reg_lat, p.reg_lng
FROM public.profiles p
WHERE p.district IS NOT NULL OR p.neighborhood IS NOT NULL OR p.reg_lat IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.member_privacy (user_id, contact_phone)
SELECT p.id, p.phone FROM public.profiles p WHERE p.phone IS NOT NULL
ON CONFLICT (user_id) DO UPDATE SET contact_phone = EXCLUDED.contact_phone;

UPDATE public.profiles SET phone = NULL WHERE phone IS NOT NULL;

ALTER TABLE public.profiles DROP COLUMN IF EXISTS district;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS neighborhood;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS reg_lat;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS reg_lng;

-- profiles.phone artık kimseye açık değil: tablo düzeyindeki SELECT kaldırılıp, phone hariç tüm sütunlar yeniden verilir.
DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name <> 'phone';

  EXECUTE 'REVOKE SELECT ON public.profiles FROM anon, authenticated';
  EXECUTE format('GRANT SELECT (%s) ON public.profiles TO anon, authenticated', cols);
END $$;

CREATE OR REPLACE FUNCTION public.get_map_members()
RETURNS TABLE(id uuid, display_name text, avatar_url text, role text, city text, district text, neighborhood text, lat double precision, lng double precision, last_seen timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.display_name, p.avatar_url, p.role, p.city, mp.district, mp.neighborhood, mp.reg_lat, mp.reg_lng, pr.last_seen
  FROM public.profiles p
  LEFT JOIN public.member_privacy mp ON mp.user_id = p.id
  LEFT JOIN public.user_presence pr ON pr.user_id = p.id
  WHERE COALESCE(mp.show_on_map, true)
  ORDER BY p.created_at DESC
  LIMIT 500;
$$;

REVOKE ALL ON FUNCTION public.get_map_members() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_map_members() TO anon, authenticated;

DROP FUNCTION IF EXISTS public.get_member_contact(uuid);

CREATE OR REPLACE FUNCTION public.get_member_details(p_user_id uuid)
RETURNS TABLE(email text, phone text, phone_verified boolean, district text, neighborhood text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  is_self boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Giriş yapmanız gerekiyor.';
  END IF;
  is_self := auth.uid() = p_user_id;

  RETURN QUERY
  SELECT
    CASE WHEN is_self OR COALESCE(mp.show_email, true) THEN u.email::text END,
    CASE WHEN is_self OR COALESCE(mp.show_phone, true) THEN COALESCE(up.phone, mp.contact_phone)::text END,
    (up.user_id IS NOT NULL AND (is_self OR COALESCE(mp.show_phone, true))),
    CASE WHEN is_self OR COALESCE(mp.show_on_map, true) THEN mp.district END,
    CASE WHEN is_self OR COALESCE(mp.show_on_map, true) THEN mp.neighborhood END
  FROM auth.users u
  LEFT JOIN public.member_privacy mp ON mp.user_id = u.id
  LEFT JOIN public.user_phones up ON up.user_id = u.id
  WHERE u.id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_member_details(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_details(uuid) TO authenticated;
