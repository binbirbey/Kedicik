/*
# Create user_buy_requests table (Kullanıcı arayışları)

## Amac
Her kullanıcı kendi profilinde "arayış" (aradığı gayrimenkul kriterleri) oluşturabilir.
Diğer tüm kullanıcılar bu arayışları görebilir. Her kullanıcı en fazla 3 arayış girebilir.
Süre dolduğunda arayış otomatik olarak silinir.

## Yeni Tablo
- `user_buy_requests`
  - `id` (uuid, PK)
  - `user_id` (uuid, NOT NULL, DEFAULT auth.uid(), FK -> auth.users)
  - `scope_type` (text) — "turkiye", "region", "city" — arayış kapsamı
  - `regions` (text[]) — seçilen coğrafi bölgeler (scope_type=region ise)
  - `cities` (text[]) — seçilen iller (scope_type=city ise)
  - `city` (text) — seçilen il (tek il seçimi)
  - `district` (text) — seçilen ilçe
  - `neighborhood` (text) — seçilen mahalle
  - `street` (text) — sokak/cadde adı (isteğe bağlı)
  - `listing_mode` (text) — emlak tipi (Satılık, Kiralık, vb.)
  - `max_budget` (numeric) — maksimum bütçe
  - `target_duration_value` (int) — hedef süre miktarı
  - `target_duration_unit` (text) — 'week' | 'month' | 'year'
  - `expires_at` (timestamptz) — otomatik silinme tarihi
  - `created_at` (timestamptz, default now())

## Güvenlik
- RLS açık
- authenticated kullanıcılar kendi arayışlarını insert/update/delete edebilir
- Tüm authenticated kullanıcılar tüm arayışları görebilir (SELECT TO authenticated)
- service_role grubuna SELECT/INSERT/UPDATE/DELETE yetkisi (edge function otomatik silme için)

## Önemli Notlar
1. Kullanıcı başına en fazla 3 arayış kuralı uygulama katmanında + trigger ile uygulanır
2. Süre dolduğunda otomatik silme pg_cron veya uygulama kontrolü ile yapılır
3. expires_at, kayıt oluşturulurken hesaplanır
*/

CREATE TABLE IF NOT EXISTS user_buy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  scope_type text NOT NULL DEFAULT 'turkiye',
  regions text[] DEFAULT '{}',
  cities text[] DEFAULT '{}',
  city text DEFAULT '',
  district text DEFAULT '',
  neighborhood text DEFAULT '',
  street text DEFAULT '',
  listing_mode text NOT NULL,
  max_budget numeric DEFAULT 0,
  target_duration_value int NOT NULL DEFAULT 1,
  target_duration_unit text NOT NULL DEFAULT 'month',
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 month'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_buy_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON user_buy_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_buy_requests TO service_role;

DROP POLICY IF EXISTS "select_all_buy_requests" ON user_buy_requests;
CREATE POLICY "select_all_buy_requests"
  ON user_buy_requests FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_buy_request" ON user_buy_requests;
CREATE POLICY "insert_own_buy_request"
  ON user_buy_requests FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_buy_request" ON user_buy_requests;
CREATE POLICY "update_own_buy_request"
  ON user_buy_requests FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_buy_request" ON user_buy_requests;
CREATE POLICY "delete_own_buy_request"
  ON user_buy_requests FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_buy_requests_user_id ON user_buy_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_buy_requests_expires_at ON user_buy_requests(expires_at);
