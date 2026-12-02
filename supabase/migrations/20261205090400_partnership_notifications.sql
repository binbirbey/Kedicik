/*
# Ortaklık bildirimleri

1. Yeni fonksiyon `get_partnership_notifications()`
- `request`: Yanıtınızı bekleyen ortaklık isteği veya karşı tarafın revize ettiği oran (bekleyen ve teklifi yapan siz değilsiniz).
- `accepted`: Gönderdiğiniz ortaklık teklifi onaylandı (son 14 gün).
- `declined`: Gönderdiğiniz ortaklık teklifi reddedildi (son 14 gün).

2. Güvenlik
- SECURITY DEFINER, yalnızca çağıran kullanıcının taraf olduğu ortaklıkları döndürür. Anonim erişim kapalıdır.
*/

CREATE OR REPLACE FUNCTION public.get_partnership_notifications()
RETURNS TABLE(partnership_id uuid, listing_id uuid, listing_title text, kind text, other_name text, model text,
              my_percent numeric, is_revision boolean, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT lp.id, lp.listing_id, l.title,
         CASE WHEN lp.status = 'pending' THEN 'request' WHEN lp.status = 'active' THEN 'accepted' ELSE 'declined' END,
         o.display_name, lp.model,
         CASE WHEN lp.sender_id = auth.uid() THEN lp.sender_percent ELSE lp.receiver_percent END,
         lp.revision_count > 0,
         CASE WHEN lp.status = 'pending' THEN lp.updated_at WHEN lp.status = 'active' THEN COALESCE(lp.activated_at, lp.updated_at) ELSE COALESCE(lp.ended_at, lp.updated_at) END
  FROM public.listing_partnerships lp
  JOIN public.listings l ON l.id = lp.listing_id
  JOIN public.profiles o ON o.id = CASE WHEN lp.sender_id = auth.uid() THEN lp.receiver_id ELSE lp.sender_id END
  WHERE auth.uid() IS NOT NULL AND auth.uid() IN (lp.sender_id, lp.receiver_id)
    AND (
      (lp.status = 'pending' AND lp.proposed_by <> auth.uid())
      OR (lp.status = 'active' AND lp.proposed_by = auth.uid() AND COALESCE(lp.activated_at, lp.updated_at) > now() - interval '14 days')
      OR (lp.status = 'declined' AND lp.proposed_by = auth.uid() AND COALESCE(lp.ended_at, lp.updated_at) > now() - interval '14 days')
    )
  ORDER BY 9 DESC
  LIMIT 30;
$$;

REVOKE ALL ON FUNCTION public.get_partnership_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_partnership_notifications() TO authenticated;
