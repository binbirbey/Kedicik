/*
  # Cep telefonu SMS doğrulaması

  - `user_phones`: doğrulanmış cep telefonu (kullanıcı başına bir tane, numara tüm sistemde tekil).
    Yalnızca kullanıcının kendisi okuyabilir; yazma sadece Edge Function (service_role) ile yapılır.
    Bilerek `profiles` tablosuna konmadı: `profiles.phone` herkese açık okunabilir.
  - `phone_otps`: tek kullanımlık kodların HASH'i (kodun kendisi saklanmaz), süre ve deneme sayacı.
    RLS açık, hiçbir politika yok: yalnızca service_role erişir.
*/

CREATE TABLE IF NOT EXISTS public.user_phones (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL UNIQUE,
  verified_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_phones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_own_verified_phone" ON public.user_phones;
CREATE POLICY "read_own_verified_phone"
  ON public.user_phones FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON public.user_phones FROM anon, authenticated;
GRANT SELECT ON public.user_phones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_phones TO service_role;

CREATE TABLE IF NOT EXISTS public.phone_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS phone_otps_user_created_idx ON public.phone_otps (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS phone_otps_phone_created_idx ON public.phone_otps (phone, created_at DESC);

ALTER TABLE public.phone_otps ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.phone_otps FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.phone_otps TO service_role;
