/*
# Tapu masrafını kimin ödeyeceği

1. Changes
- `listings.deed_cost_payer` (text, nullable): ilan sahibinin "Tapu masraflarını kim ödeyecek?" sorusuna cevabı.
- Geçerli değerler: Alıcı, Satıcı, Yarı yarıya, Pazarlıkla belirlenir.
- Kiralık ilanlarda boş (NULL) kalır.

2. Security
- Yeni tablo yok, politika değişikliği yok. Mevcut RLS politikaları geçerli.
- Kolon bazlı yetkiler: anon ve authenticated SELECT, authenticated INSERT/UPDATE.
*/

ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS deed_cost_payer text CHECK (
  deed_cost_payer IS NULL OR deed_cost_payer IN ('Alıcı', 'Satıcı', 'Yarı yarıya', 'Pazarlıkla belirlenir')
);

GRANT SELECT (deed_cost_payer) ON public.listings TO anon, authenticated;
GRANT INSERT (deed_cost_payer) ON public.listings TO authenticated;
GRANT UPDATE (deed_cost_payer) ON public.listings TO authenticated;
