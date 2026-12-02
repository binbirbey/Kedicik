/*
# Emlakçı ortaklığı: referral, ortak çalışma ve havuz paylaşımı

1. Yeni tablo `listing_partnerships`
- Bir emlakçı (gönderen = ilan sahibi), onaylı ve aktif bir ilanını kayıtlı başka bir emlakçıya (alıcı) ortaklığa açar.
- Modeller: `referral` (gönderen %25, alıcı %75), `shared` (%50 - %50), `custom` (taraflarca belirlenen oran).
- Oranlar `hizmet bedeli`nin (komisyon) paylaşımını gösterir. `service_fee_percent` ilanda gösterilen hizmet bedeli yüzdesidir.
- Çift taraflı onay: teklifi yapan taraf `proposed_by` olur; yanıt vermesi gereken diğer taraftır.
  Karşı taraf oranı revize edebilir (`revise_partnership`); revize teklif bu kez ilk tarafın onayına gider.
  Onaylanınca durum `active` olur ve ilan, atanan emlakçı üzerinden devam eder (`listings.partner_agent_id`).

2. Güvenlik
- Tablo doğrudan yazılamaz; tüm işlemler SECURITY DEFINER fonksiyonlarla yapılır ve kuralları sunucuda zorlar.
- Yalnızca tarafların kendisi ortaklık satırlarını (oranlar dahil) okuyabilir. Herkese yalnızca aktif ortaklığın modeli,
  hizmet bedeli ve tarafların kimliği (`get_listing_partnership`) açıktır, yüzdeler açık değildir.
- Emlakçı araması (`search_agents`) yalnızca emlakçı hesaplarına açıktır. İlçe/mahalle eşleşmesi, üyenin haritada görünme (gizlilik)
  tercihine uyar; gizli konumlar yalnızca il ve uzmanlık bölgeleriyle bulunur.
- Atanan emlakçı ilanın teklif ve mesajlarını yönetebilir (teklif fonksiyonları ve mesaj politikaları güncellendi).
  İlanı düzenleme/silme yetkisi yalnızca ilan sahibinde kalır.
*/

-- ------------------------------------------------------------------ ilan sütunları
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS partner_agent_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS partnership_id uuid;
GRANT SELECT (partner_agent_id, partnership_id) ON public.listings TO anon, authenticated;

-- ------------------------------------------------------------------ yardımcı: Türkçe karakter duyarsız karşılaştırma
CREATE OR REPLACE FUNCTION public.tr_norm(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(translate(p_text, 'İIıŞşĞğÜüÖöÇç', 'iiissgguuoocc'));
$$;

-- ------------------------------------------------------------------ tablo
CREATE TABLE IF NOT EXISTS public.listing_partnerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  model text NOT NULL CHECK (model IN ('referral', 'shared', 'custom')),
  sender_percent numeric(5,2) NOT NULL CHECK (sender_percent BETWEEN 5 AND 95),
  receiver_percent numeric(5,2) NOT NULL,
  service_fee_percent numeric(4,2) CHECK (service_fee_percent IS NULL OR service_fee_percent BETWEEN 0 AND 20),
  message text CHECK (message IS NULL OR char_length(message) <= 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'declined', 'cancelled', 'ended')),
  proposed_by uuid NOT NULL,
  revision_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  ended_at timestamptz,
  CONSTRAINT partnership_parties_differ CHECK (sender_id <> receiver_id),
  CONSTRAINT partnership_percent_sum CHECK (sender_percent + receiver_percent = 100),
  CONSTRAINT partnership_referral_rate CHECK (model <> 'referral' OR sender_percent = 25),
  CONSTRAINT partnership_shared_rate CHECK (model <> 'shared' OR sender_percent = 50),
  CONSTRAINT partnership_proposer_is_party CHECK (proposed_by IN (sender_id, receiver_id))
);

CREATE UNIQUE INDEX IF NOT EXISTS one_open_partnership_per_listing
  ON public.listing_partnerships (listing_id) WHERE status IN ('pending', 'active');
CREATE INDEX IF NOT EXISTS listing_partnerships_sender_idx ON public.listing_partnerships (sender_id, status);
CREATE INDEX IF NOT EXISTS listing_partnerships_receiver_idx ON public.listing_partnerships (receiver_id, status);

ALTER TABLE public.listing_partnerships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_partnerships FROM anon, authenticated;
GRANT SELECT ON public.listing_partnerships TO authenticated;
DROP POLICY IF EXISTS "parties_select_partnerships" ON public.listing_partnerships;
CREATE POLICY "parties_select_partnerships" ON public.listing_partnerships FOR SELECT TO authenticated
  USING (auth.uid() IN (sender_id, receiver_id));

-- ------------------------------------------------------------------ emlakçı arama
CREATE OR REPLACE FUNCTION public.search_agents(
  p_query text DEFAULT NULL, p_city text DEFAULT NULL, p_district text DEFAULT NULL, p_neighborhood text DEFAULT NULL
)
RETURNS TABLE(id uuid, display_name text, avatar_url text, office text, city text, district text, neighborhood text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  q text := public.tr_norm(left(btrim(coalesce(p_query, '')), 60));
  c text := public.tr_norm(left(btrim(coalesce(p_city, '')), 60));
  d text := public.tr_norm(left(btrim(coalesce(p_district, '')), 60));
  n text := public.tr_norm(left(btrim(coalesce(p_neighborhood, '')), 80));
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = v_uid AND me.role = 'agent') THEN
    RAISE EXCEPTION 'Ortaklık araması yalnızca emlakçı hesapları içindir.';
  END IF;

  RETURN QUERY
  SELECT p.id, p.display_name, p.avatar_url,
         NULLIF(btrim(concat_ws(' ', COALESCE(p.office_brand, p.office_name), p.office_sub_name)), ''),
         p.city,
         CASE WHEN COALESCE(mp.show_on_map, true) THEN mp.district END,
         CASE WHEN COALESCE(mp.show_on_map, true) THEN mp.neighborhood END
  FROM public.profiles p
  LEFT JOIN public.member_privacy mp ON mp.user_id = p.id
  WHERE p.role = 'agent' AND p.id <> v_uid
    AND (q = '' OR public.tr_norm(coalesce(p.display_name, '')) LIKE '%' || q || '%'
         OR public.tr_norm(concat_ws(' ', p.office_name, p.office_brand, p.office_sub_name)) LIKE '%' || q || '%')
    AND (c = '' OR c IN (public.tr_norm(coalesce(p.city, '')), public.tr_norm(coalesce(p.expertise_city_1, '')),
                         public.tr_norm(coalesce(p.expertise_city_2, '')), public.tr_norm(coalesce(p.expertise_city_3, ''))))
    AND (d = '' OR d IN (CASE WHEN COALESCE(mp.show_on_map, true) THEN public.tr_norm(coalesce(mp.district, '')) ELSE '' END,
                         public.tr_norm(coalesce(p.expertise_district_1, '')), public.tr_norm(coalesce(p.expertise_district_2, '')),
                         public.tr_norm(coalesce(p.expertise_district_3, ''))))
    AND (n = '' OR n IN (CASE WHEN COALESCE(mp.show_on_map, true) THEN public.tr_norm(coalesce(mp.neighborhood, '')) ELSE '' END,
                         public.tr_norm(coalesce(p.expertise_neighborhood_1, '')), public.tr_norm(coalesce(p.expertise_neighborhood_2, '')),
                         public.tr_norm(coalesce(p.expertise_neighborhood_3, ''))))
  ORDER BY p.display_name
  LIMIT 40;
END;
$$;

-- ------------------------------------------------------------------ ortaklık isteği gönder
CREATE OR REPLACE FUNCTION public.create_partnership(
  p_listing_id uuid, p_receiver_id uuid, p_model text,
  p_sender_percent numeric DEFAULT NULL, p_service_fee_percent numeric DEFAULT NULL, p_message text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_listing public.listings%ROWTYPE;
  v_sender numeric(5,2);
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = v_uid AND me.role = 'agent') THEN
    RAISE EXCEPTION 'Ortaklık kurmak için emlakçı hesabı gerekir.';
  END IF;
  IF p_receiver_id IS NULL OR p_receiver_id = v_uid THEN RAISE EXCEPTION 'Geçerli bir emlakçı seçin.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles r WHERE r.id = p_receiver_id AND r.role = 'agent') THEN
    RAISE EXCEPTION 'Seçilen kullanıcı bir emlakçı değil.';
  END IF;

  SELECT * INTO v_listing FROM public.listings WHERE id = p_listing_id;
  IF NOT FOUND OR v_listing.user_id <> v_uid THEN RAISE EXCEPTION 'Yalnızca kendi ilanınız için ortaklık kurabilirsiniz.'; END IF;
  IF v_listing.seller_type <> 'agent' THEN RAISE EXCEPTION 'Ortaklık yalnızca emlakçı olarak girilen ilanlarda kurulabilir.'; END IF;
  IF v_listing.approval_status <> 'approved' OR v_listing.status <> 'active' THEN
    RAISE EXCEPTION 'Ortaklık için ilanınızın onaylanmış ve yayında olması gerekir.';
  END IF;
  IF v_listing.partner_agent_id IS NOT NULL THEN RAISE EXCEPTION 'Bu ilan zaten bir ortaklık üzerinden yürütülüyor.'; END IF;

  IF p_model = 'referral' THEN v_sender := 25;
  ELSIF p_model = 'shared' THEN v_sender := 50;
  ELSIF p_model = 'custom' THEN
    IF p_sender_percent IS NULL OR p_sender_percent < 5 OR p_sender_percent > 95 THEN
      RAISE EXCEPTION 'Oran %%5 ile %%95 arasında olmalıdır.';
    END IF;
    v_sender := round(p_sender_percent, 2);
  ELSE RAISE EXCEPTION 'Geçersiz ortaklık modeli.'; END IF;

  IF p_service_fee_percent IS NOT NULL AND (p_service_fee_percent < 0 OR p_service_fee_percent > 20) THEN
    RAISE EXCEPTION 'Hizmet bedeli %%0 ile %%20 arasında olmalıdır.';
  END IF;
  IF (SELECT count(*) FROM public.listing_partnerships WHERE sender_id = v_uid AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'Çok fazla ortaklık isteği gönderdiniz. Lütfen biraz sonra tekrar deneyin.';
  END IF;

  BEGIN
    INSERT INTO public.listing_partnerships (listing_id, sender_id, receiver_id, model, sender_percent, receiver_percent, service_fee_percent, message, proposed_by)
    VALUES (p_listing_id, v_uid, p_receiver_id, p_model, v_sender, 100 - v_sender, round(p_service_fee_percent, 2), NULLIF(btrim(left(p_message, 500)), ''), v_uid)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'Bu ilan için zaten bekleyen veya aktif bir ortaklık var.';
  END;
  RETURN v_id;
END;
$$;

-- ------------------------------------------------------------------ karşı taraf oranı revize eder
CREATE OR REPLACE FUNCTION public.revise_partnership(p_id uuid, p_sender_percent numeric, p_service_fee_percent numeric DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.listing_partnerships%ROWTYPE;
  v_sender numeric(5,2);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  SELECT * INTO v_row FROM public.listing_partnerships WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_uid NOT IN (v_row.sender_id, v_row.receiver_id) THEN RAISE EXCEPTION 'Ortaklık bulunamadı.'; END IF;
  IF v_row.status <> 'pending' THEN RAISE EXCEPTION 'Yalnızca bekleyen ortaklık istekleri revize edilebilir.'; END IF;
  IF v_row.proposed_by = v_uid THEN RAISE EXCEPTION 'Kendi teklifinizi revize edemezsiniz; karşı tarafın yanıtını bekleyin veya isteği geri çekin.'; END IF;
  IF v_row.revision_count >= 10 THEN RAISE EXCEPTION 'Revize sayısı sınırına ulaşıldı.'; END IF;
  IF p_sender_percent IS NULL OR p_sender_percent < 5 OR p_sender_percent > 95 THEN RAISE EXCEPTION 'Oran %%5 ile %%95 arasında olmalıdır.'; END IF;
  IF p_service_fee_percent IS NOT NULL AND (p_service_fee_percent < 0 OR p_service_fee_percent > 20) THEN
    RAISE EXCEPTION 'Hizmet bedeli %%0 ile %%20 arasında olmalıdır.';
  END IF;
  v_sender := round(p_sender_percent, 2);

  UPDATE public.listing_partnerships SET
    sender_percent = v_sender, receiver_percent = 100 - v_sender,
    model = CASE WHEN v_sender = 50 THEN 'shared' ELSE 'custom' END,
    service_fee_percent = COALESCE(round(p_service_fee_percent, 2), service_fee_percent),
    proposed_by = v_uid, revision_count = revision_count + 1, updated_at = now()
  WHERE id = p_id;
END;
$$;

-- ------------------------------------------------------------------ onayla / reddet (teklifi yapan taraf dışındaki taraf)
CREATE OR REPLACE FUNCTION public.respond_partnership(p_id uuid, p_accept boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.listing_partnerships%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  SELECT * INTO v_row FROM public.listing_partnerships WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_uid NOT IN (v_row.sender_id, v_row.receiver_id) THEN RAISE EXCEPTION 'Ortaklık bulunamadı.'; END IF;
  IF v_row.status <> 'pending' THEN RAISE EXCEPTION 'Bu ortaklık isteği zaten yanıtlanmış.'; END IF;
  IF v_row.proposed_by = v_uid THEN RAISE EXCEPTION 'Kendi teklifinizi onaylayamazsınız; karşı tarafın onayı gerekir.'; END IF;

  IF NOT p_accept THEN
    UPDATE public.listing_partnerships SET status = 'declined', updated_at = now(), ended_at = now() WHERE id = p_id;
    RETURN;
  END IF;

  UPDATE public.listings SET partner_agent_id = v_row.receiver_id, partnership_id = v_row.id
  WHERE id = v_row.listing_id AND user_id = v_row.sender_id AND approval_status = 'approved' AND status = 'active' AND partner_agent_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'İlan artık ortaklığa uygun değil (yayında değil ya da başka bir ortaklıkta).'; END IF;

  UPDATE public.listing_partnerships SET status = 'active', activated_at = now(), updated_at = now() WHERE id = p_id;
END;
$$;

-- ------------------------------------------------------------------ geri çek (bekleyen, teklifi yapan) / ortaklığı bitir (aktif, iki taraf)
CREATE OR REPLACE FUNCTION public.end_partnership(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.listing_partnerships%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  SELECT * INTO v_row FROM public.listing_partnerships WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR v_uid NOT IN (v_row.sender_id, v_row.receiver_id) THEN RAISE EXCEPTION 'Ortaklık bulunamadı.'; END IF;

  IF v_row.status = 'pending' THEN
    IF v_row.proposed_by <> v_uid THEN RAISE EXCEPTION 'Bekleyen isteği yalnızca teklifi yapan geri çekebilir; siz reddedebilirsiniz.'; END IF;
    UPDATE public.listing_partnerships SET status = 'cancelled', updated_at = now(), ended_at = now() WHERE id = p_id;
  ELSIF v_row.status = 'active' THEN
    UPDATE public.listing_partnerships SET status = 'ended', updated_at = now(), ended_at = now() WHERE id = p_id;
    UPDATE public.listings SET partner_agent_id = NULL, partnership_id = NULL WHERE id = v_row.listing_id AND partnership_id = v_row.id;
  ELSE
    RAISE EXCEPTION 'Bu ortaklık zaten sona ermiş.';
  END IF;
END;
$$;

-- ------------------------------------------------------------------ benim ortaklıklarım
CREATE OR REPLACE FUNCTION public.get_my_partnerships()
RETURNS TABLE(
  id uuid, listing_id uuid, listing_title text, listing_city text, listing_district text, role text, status text, model text,
  sender_percent numeric, receiver_percent numeric, service_fee_percent numeric, message text, proposed_by_me boolean,
  revision_count integer, other_id uuid, other_name text, other_avatar text, other_office text, created_at timestamptz, updated_at timestamptz
)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT lp.id, lp.listing_id, l.title, l.city, l.district,
         CASE WHEN lp.sender_id = auth.uid() THEN 'sender' ELSE 'receiver' END,
         lp.status, lp.model, lp.sender_percent, lp.receiver_percent, lp.service_fee_percent, lp.message,
         lp.proposed_by = auth.uid(), lp.revision_count,
         o.id, o.display_name, o.avatar_url,
         NULLIF(btrim(concat_ws(' ', COALESCE(o.office_brand, o.office_name), o.office_sub_name)), ''),
         lp.created_at, lp.updated_at
  FROM public.listing_partnerships lp
  JOIN public.listings l ON l.id = lp.listing_id
  JOIN public.profiles o ON o.id = CASE WHEN lp.sender_id = auth.uid() THEN lp.receiver_id ELSE lp.sender_id END
  WHERE auth.uid() IS NOT NULL AND auth.uid() IN (lp.sender_id, lp.receiver_id)
  ORDER BY lp.updated_at DESC
  LIMIT 100;
$$;

-- ------------------------------------------------------------------ ilanda herkese görünen ortaklık bilgisi (yüzdeler hariç)
CREATE OR REPLACE FUNCTION public.get_listing_partnership(p_listing_id uuid)
RETURNS TABLE(model text, service_fee_percent numeric, sender_id uuid, sender_name text, sender_avatar text, sender_office text,
              receiver_id uuid, receiver_name text, receiver_avatar text, receiver_office text, activated_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT lp.model, lp.service_fee_percent,
         s.id, s.display_name, s.avatar_url, NULLIF(btrim(concat_ws(' ', COALESCE(s.office_brand, s.office_name), s.office_sub_name)), ''),
         r.id, r.display_name, r.avatar_url, NULLIF(btrim(concat_ws(' ', COALESCE(r.office_brand, r.office_name), r.office_sub_name)), ''),
         lp.activated_at
  FROM public.listing_partnerships lp
  JOIN public.profiles s ON s.id = lp.sender_id
  JOIN public.profiles r ON r.id = lp.receiver_id
  WHERE lp.listing_id = p_listing_id AND lp.status = 'active';
$$;

-- ------------------------------------------------------------------ yetkiler
REVOKE ALL ON FUNCTION public.search_agents(text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_partnership(uuid, uuid, text, numeric, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revise_partnership(uuid, numeric, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_partnership(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.end_partnership(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_partnerships() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_listing_partnership(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_agents(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_partnership(uuid, uuid, text, numeric, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revise_partnership(uuid, numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_partnership(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_partnership(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_partnerships() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_listing_partnership(uuid) TO anon, authenticated;

-- ------------------------------------------------------------------ atanan emlakçı: teklif fonksiyonları (mevcut tanımlardan türetildi)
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
  IF v_listing.user_id = v_uid OR v_listing.partner_agent_id = v_uid THEN RAISE EXCEPTION 'Kendi ilanınıza teklif veremezsiniz.'; END IF;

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
    (o.is_swap AND (auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)))),
    CASE WHEN auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)) THEN o.swap_city END,
    CASE WHEN auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)) THEN o.swap_district END,
    CASE WHEN auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)) THEN o.swap_neighborhood END,
    CASE WHEN auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)) THEN o.swap_ada END,
    CASE WHEN auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)) THEN o.swap_parsel END,
    CASE WHEN auth.uid() = o.user_id OR (auth.uid() = l.user_id OR COALESCE(auth.uid() = l.partner_agent_id, false)) THEN o.swap_description END,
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

CREATE OR REPLACE FUNCTION public.respond_listing_offer(p_offer_id uuid, p_accept boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Giriş yapmalısınız.'; END IF;
  UPDATE public.listing_offers o
  SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END, responded_at = now()
  FROM public.listings l
  WHERE o.id = p_offer_id AND l.id = o.listing_id AND (l.user_id = auth.uid() OR COALESCE(l.partner_agent_id = auth.uid(), false))
    AND o.status = 'active' AND o.expires_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'Teklif bulunamadı, süresi dolmuş ya da zaten yanıtlanmış.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_offer_notifications()
RETURNS TABLE(offer_id uuid, listing_id uuid, listing_title text, kind text, other_name text, total numeric, is_swap boolean, expires_at timestamptz, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT o.id, o.listing_id, l.title,
         CASE WHEN (l.user_id = auth.uid() OR COALESCE(l.partner_agent_id = auth.uid(), false)) THEN 'received' WHEN o.status = 'accepted' THEN 'accepted' ELSE 'rejected' END,
         p.display_name, (o.amount + COALESCE(o.swap_value, 0)), o.is_swap, o.expires_at,
         COALESCE(o.responded_at, o.created_at)
  FROM public.listing_offers o
  JOIN public.listings l ON l.id = o.listing_id
  LEFT JOIN public.profiles p ON p.id = CASE WHEN (l.user_id = auth.uid() OR COALESCE(l.partner_agent_id = auth.uid(), false)) THEN o.user_id ELSE l.user_id END
  WHERE auth.uid() IS NOT NULL
    AND (
      ((l.user_id = auth.uid() OR COALESCE(l.partner_agent_id = auth.uid(), false)) AND o.status = 'active' AND o.expires_at > now())
      OR (o.user_id = auth.uid() AND o.status IN ('accepted', 'rejected'))
    )
  ORDER BY COALESCE(o.responded_at, o.created_at) DESC
  LIMIT 30;
$$;

-- ------------------------------------------------------------------ atanan emlakçı: ilan mesajları
DROP POLICY IF EXISTS "select_listing_messages" ON public.listing_messages;
CREATE POLICY "select_listing_messages" ON public.listing_messages FOR SELECT TO authenticated
USING (buyer_id = auth.uid() OR EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_messages.listing_id AND (l.user_id = auth.uid() OR l.partner_agent_id = auth.uid())));

DROP POLICY IF EXISTS "insert_listing_messages" ON public.listing_messages;
CREATE POLICY "insert_listing_messages" ON public.listing_messages FOR INSERT TO authenticated
WITH CHECK (sender_id = auth.uid() AND EXISTS (
  SELECT 1 FROM public.listings l WHERE l.id = listing_messages.listing_id AND l.user_id IS NOT NULL
    AND l.user_id <> listing_messages.buyer_id AND (l.partner_agent_id IS NULL OR l.partner_agent_id <> listing_messages.buyer_id)
    AND (l.user_id = auth.uid() OR l.partner_agent_id = auth.uid() OR listing_messages.buyer_id = auth.uid())));

DROP POLICY IF EXISTS "mark_listing_messages_read" ON public.listing_messages;
CREATE POLICY "mark_listing_messages_read" ON public.listing_messages FOR UPDATE TO authenticated
USING (sender_id <> auth.uid() AND (buyer_id = auth.uid() OR EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_messages.listing_id AND (l.user_id = auth.uid() OR l.partner_agent_id = auth.uid()))))
WITH CHECK (sender_id <> auth.uid() AND (buyer_id = auth.uid() OR EXISTS (SELECT 1 FROM public.listings l WHERE l.id = listing_messages.listing_id AND (l.user_id = auth.uid() OR l.partner_agent_id = auth.uid()))));
