/*
  # Süreli teklifler ve takas

  - listings.open_to_swap: ilan sahibi ilanı girerken "takasa açık mı?" sorusunun cevabı.
  - listing_offers: üyelerin ilanlara verdiği SÜRELİ teklifler (nakit tutar, bitiş zamanı, isteğe bağlı takas).
    Tabloya doğrudan erişim yoktur; tüm işlemler aşağıdaki fonksiyonlarla yapılır ve doğrulamalar sunucuda zorlanır
    (süre sunucu saatine göre hesaplanır, tarayıcı saatine güvenilmez).
  - Herkes ilanın altında teklif sahibini, nakit tutarı, takas için biçilen değeri ve kalan süreyi görür.
    Takasa konu varlığın ayrıntıları (il/ilçe/mahalle, ada/parsel, açıklama) yalnızca ilan sahibine ve teklifi verene gösterilir.
*/

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS open_to_swap boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.listing_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(16,2) NOT NULL CHECK (amount >= 0),
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'accepted', 'rejected', 'withdrawn')),
  message text,
  is_swap boolean NOT NULL DEFAULT false,
  swap_kind text CHECK (swap_kind IN ('realestate', 'other')),
  swap_city text,
  swap_district text,
  swap_neighborhood text,
  swap_ada text,
  swap_parsel text,
  swap_description text,
  swap_value numeric(16,2) CHECK (swap_value IS NULL OR swap_value > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

CREATE INDEX IF NOT EXISTS listing_offers_listing_idx ON public.listing_offers (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS listing_offers_user_idx ON public.listing_offers (user_id, created_at DESC);

ALTER TABLE public.listing_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_offers FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.listing_offers TO service_role;

-- ------------------------------------------------------------------ teklif ver
CREATE OR REPLACE FUNCTION public.create_listing_offer(
  p_listing_id uuid,
  p_amount numeric,
  p_duration_minutes integer,
  p_message text DEFAULT NULL,
  p_is_swap boolean DEFAULT false,
  p_swap_kind text DEFAULT NULL,
  p_swap_city text DEFAULT NULL,
  p_swap_district text DEFAULT NULL,
  p_swap_neighborhood text DEFAULT NULL,
  p_swap_ada text DEFAULT NULL,
  p_swap_parsel text DEFAULT NULL,
  p_swap_description text DEFAULT NULL,
  p_swap_value numeric DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_listing public.listings%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Teklif vermek için giriş yapmalısınız.'; END IF;

  SELECT * INTO v_listing FROM public.listings WHERE id = p_listing_id;
  IF NOT FOUND OR v_listing.approval_status <> 'approved' OR v_listing.status <> 'active' THEN
    RAISE EXCEPTION 'Bu ilan şu anda teklife açık değil.';
  END IF;
  IF v_listing.user_id = v_uid THEN RAISE EXCEPTION 'Kendi ilanınıza teklif veremezsiniz.'; END IF;

  IF p_duration_minutes IS NULL OR p_duration_minutes < 15 OR p_duration_minutes > 43200 THEN
    RAISE EXCEPTION 'Teklif süresi 15 dakika ile 30 gün arasında olmalıdır.';
  END IF;
  IF (SELECT count(*) FROM public.listing_offers WHERE user_id = v_uid AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'Çok fazla teklif verdiniz. Lütfen biraz sonra tekrar deneyin.';
  END IF;

  IF p_message IS NOT NULL AND char_length(p_message) > 500 THEN RAISE EXCEPTION 'Not en fazla 500 karakter olabilir.'; END IF;

  IF NOT COALESCE(p_is_swap, false) THEN
    IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Teklif tutarı sıfırdan büyük olmalıdır.'; END IF;
  ELSE
    IF NOT v_listing.open_to_swap THEN RAISE EXCEPTION 'Bu ilan takasa açık değil.'; END IF;
    IF p_amount IS NULL OR p_amount < 0 THEN RAISE EXCEPTION 'Nakit tutar geçersiz.'; END IF;
    IF p_swap_value IS NULL OR p_swap_value <= 0 THEN RAISE EXCEPTION 'Takas için biçilen değeri girin.'; END IF;
    IF p_swap_kind = 'realestate' THEN
      IF COALESCE(btrim(p_swap_city), '') = '' OR COALESCE(btrim(p_swap_district), '') = ''
         OR COALESCE(btrim(p_swap_neighborhood), '') = '' OR COALESCE(btrim(p_swap_ada), '') = '' OR COALESCE(btrim(p_swap_parsel), '') = '' THEN
        RAISE EXCEPTION 'Takas edilecek gayrimenkul için il, ilçe, mahalle, ada ve parsel zorunludur.';
      END IF;
    ELSIF p_swap_kind = 'other' THEN
      IF COALESCE(char_length(btrim(p_swap_description)), 0) < 3 THEN RAISE EXCEPTION 'Takas edilecek şeyi yazın.'; END IF;
    ELSE
      RAISE EXCEPTION 'Takas türünü seçin.';
    END IF;
  END IF;

  -- Aynı ilana bir üyenin tek aktif teklifi olur: yenisi öncekini geri çeker.
  UPDATE public.listing_offers SET status = 'withdrawn'
  WHERE listing_id = p_listing_id AND user_id = v_uid AND status = 'active';

  INSERT INTO public.listing_offers (
    listing_id, user_id, amount, expires_at, message, is_swap, swap_kind,
    swap_city, swap_district, swap_neighborhood, swap_ada, swap_parsel, swap_description, swap_value
  ) VALUES (
    p_listing_id, v_uid, COALESCE(p_amount, 0), now() + make_interval(mins => p_duration_minutes), NULLIF(btrim(p_message), ''),
    COALESCE(p_is_swap, false), CASE WHEN COALESCE(p_is_swap, false) THEN p_swap_kind END,
    CASE WHEN p_swap_kind = 'realestate' AND p_is_swap THEN btrim(p_swap_city) END,
    CASE WHEN p_swap_kind = 'realestate' AND p_is_swap THEN btrim(p_swap_district) END,
    CASE WHEN p_swap_kind = 'realestate' AND p_is_swap THEN btrim(p_swap_neighborhood) END,
    CASE WHEN p_swap_kind = 'realestate' AND p_is_swap THEN btrim(p_swap_ada) END,
    CASE WHEN p_swap_kind = 'realestate' AND p_is_swap THEN btrim(p_swap_parsel) END,
    CASE WHEN p_swap_kind = 'other' AND p_is_swap THEN btrim(p_swap_description) END,
    CASE WHEN p_is_swap THEN p_swap_value END
  ) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- ------------------------------------------------------- ilanın tekliflerini listele
CREATE OR REPLACE FUNCTION public.get_listing_offers(p_listing_id uuid)
RETURNS TABLE(
  id uuid, user_id uuid, display_name text, avatar_url text, role text,
  amount numeric, expires_at timestamptz, status text, is_expired boolean, message text, created_at timestamptz,
  is_swap boolean, swap_kind text, swap_visible boolean,
  swap_city text, swap_district text, swap_neighborhood text, swap_ada text, swap_parsel text, swap_description text, swap_value numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id, o.user_id, p.display_name, p.avatar_url, p.role,
    o.amount, o.expires_at,
    CASE WHEN o.status = 'active' AND o.expires_at <= now() THEN 'expired' ELSE o.status END,
    (o.status = 'active' AND o.expires_at <= now()),
    o.message, o.created_at,
    o.is_swap, o.swap_kind,
    (o.is_swap AND (auth.uid() = o.user_id OR auth.uid() = l.user_id)),
    CASE WHEN auth.uid() = o.user_id OR auth.uid() = l.user_id THEN o.swap_city END,
    CASE WHEN auth.uid() = o.user_id OR auth.uid() = l.user_id THEN o.swap_district END,
    CASE WHEN auth.uid() = o.user_id OR auth.uid() = l.user_id THEN o.swap_neighborhood END,
    CASE WHEN auth.uid() = o.user_id OR auth.uid() = l.user_id THEN o.swap_ada END,
    CASE WHEN auth.uid() = o.user_id OR auth.uid() = l.user_id THEN o.swap_parsel END,
    CASE WHEN auth.uid() = o.user_id OR auth.uid() = l.user_id THEN o.swap_description END,
    o.swap_value
  FROM public.listing_offers o
  JOIN public.listings l ON l.id = o.listing_id
  LEFT JOIN public.profiles p ON p.id = o.user_id
  WHERE o.listing_id = p_listing_id AND o.status <> 'withdrawn'
  ORDER BY
    (o.status = 'active' AND o.expires_at > now()) DESC,
    CASE WHEN o.status = 'active' AND o.expires_at > now() THEN (o.amount + COALESCE(o.swap_value, 0)) END DESC NULLS LAST,
    o.created_at DESC
  LIMIT 50;
$$;

-- --------------------------------------------- akış kartları için toplu özet (aktif teklifler)
CREATE OR REPLACE FUNCTION public.get_offer_summaries(p_listing_ids uuid[])
RETURNS TABLE(listing_id uuid, active_count integer, top_total numeric, top_name text, top_expires_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.listing_id, s.cnt::integer, s.top_total, s.top_name, s.top_expires_at
  FROM (
    SELECT
      o.listing_id,
      count(*) OVER (PARTITION BY o.listing_id) AS cnt,
      (o.amount + COALESCE(o.swap_value, 0)) AS top_total,
      p.display_name AS top_name,
      o.expires_at AS top_expires_at,
      row_number() OVER (PARTITION BY o.listing_id ORDER BY (o.amount + COALESCE(o.swap_value, 0)) DESC, o.created_at ASC) AS rn
    FROM public.listing_offers o
    LEFT JOIN public.profiles p ON p.id = o.user_id
    WHERE o.listing_id = ANY (p_listing_ids) AND o.status = 'active' AND o.expires_at > now()
  ) s
  WHERE s.rn = 1;
$$;

-- ------------------------------------------------------------ geri çek / yanıtla
CREATE OR REPLACE FUNCTION public.withdraw_listing_offer(p_offer_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  UPDATE public.listing_offers SET status = 'withdrawn' WHERE id = p_offer_id AND user_id = auth.uid() AND status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION 'Teklif bulunamadı veya geri çekilemez.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_listing_offer(p_offer_id uuid, p_accept boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  UPDATE public.listing_offers o
  SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END, responded_at = now()
  FROM public.listings l
  WHERE o.id = p_offer_id AND l.id = o.listing_id AND l.user_id = auth.uid()
    AND o.status = 'active' AND o.expires_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'Teklif bulunamadı, süresi dolmuş ya da zaten yanıtlanmış.'; END IF;
END;
$$;

-- ------------------------------------------------------------------- bildirimler
CREATE OR REPLACE FUNCTION public.get_offer_notifications()
RETURNS TABLE(offer_id uuid, listing_id uuid, listing_title text, kind text, other_name text, total numeric, is_swap boolean, expires_at timestamptz, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT o.id, o.listing_id, l.title,
         CASE WHEN l.user_id = auth.uid() THEN 'received' WHEN o.status = 'accepted' THEN 'accepted' ELSE 'rejected' END,
         p.display_name, (o.amount + COALESCE(o.swap_value, 0)), o.is_swap, o.expires_at,
         COALESCE(o.responded_at, o.created_at)
  FROM public.listing_offers o
  JOIN public.listings l ON l.id = o.listing_id
  LEFT JOIN public.profiles p ON p.id = CASE WHEN l.user_id = auth.uid() THEN o.user_id ELSE l.user_id END
  WHERE auth.uid() IS NOT NULL
    AND (
      (l.user_id = auth.uid() AND o.status = 'active' AND o.expires_at > now())
      OR (o.user_id = auth.uid() AND o.status IN ('accepted', 'rejected'))
    )
  ORDER BY COALESCE(o.responded_at, o.created_at) DESC
  LIMIT 30;
$$;

REVOKE ALL ON FUNCTION public.create_listing_offer(uuid, numeric, integer, text, boolean, text, text, text, text, text, text, text, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.withdraw_listing_offer(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_listing_offer(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_offer_notifications() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_listing_offers(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_offer_summaries(uuid[]) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_listing_offer(uuid, numeric, integer, text, boolean, text, text, text, text, text, text, text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_listing_offer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_listing_offer(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_offer_notifications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_listing_offers(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_offer_summaries(uuid[]) TO anon, authenticated;
