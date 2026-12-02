/*
# Arayış haritası: açıklama ve konum

1. Değişiklikler (`user_buy_requests`)
- `description` (text, en fazla 500 karakter): kullanıcının arayışını anlattığı açıklama. Haritada ve listelerde gösterilir.
- `latitude`, `longitude` (double precision): arayışın seçilen yeri (il/ilçe/mahalle) için kayıt sırasında bulunan koordinat.
  Boş olabilir; harita bu durumda yeri istemci tarafında bulup önbelleğe alır.

2. Güvenlik
- Yeni tablo veya politika yok. Mevcut RLS: giriş yapmış herkes aktif arayışları görebilir, yalnızca sahibi yazabilir.
- Tablo bazlı INSERT/UPDATE yetkisi olduğundan yeni kolonlar için ek yetki gerekmez.
- Açıklama herkese açık olduğundan arayüzde "telefon/e-posta yazmayın" uyarısı gösterilir.
*/

ALTER TABLE public.user_buy_requests ADD COLUMN IF NOT EXISTS description text
  CHECK (description IS NULL OR char_length(description) <= 500);
ALTER TABLE public.user_buy_requests ADD COLUMN IF NOT EXISTS latitude double precision
  CHECK (latitude IS NULL OR latitude BETWEEN 34 AND 44);
ALTER TABLE public.user_buy_requests ADD COLUMN IF NOT EXISTS longitude double precision
  CHECK (longitude IS NULL OR longitude BETWEEN 24 AND 46);
