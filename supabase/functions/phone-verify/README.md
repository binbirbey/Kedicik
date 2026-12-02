# phone-verify

Kayıt sonrası cep telefonu SMS doğrulaması. İki işlem: `send` (kod gönder) ve `confirm` (kodu doğrula).

## Gizli değişkenler (Supabase secrets)
```
supabase secrets set SMS_PROVIDER=vatansms
supabase secrets set VATANSMS_API_ID=<api id>
supabase secrets set VATANSMS_API_KEY=<api key>
supabase secrets set VATANSMS_SENDER=<onaylı SMS başlığı>
supabase secrets set PHONE_OTP_PEPPER=<uzun rastgele metin>
supabase functions deploy phone-verify
```
Test için `SMS_PROVIDER=console`: SMS gönderilmez, kod fonksiyon loguna yazılır (canlıda kullanma).

## Güvenlik
- Kod sunucuda üretilir, veritabanında yalnızca hash'i tutulur; 5 dk geçerli, en fazla 5 hatalı deneme.
- Aynı hesaba 60 sn arayla, saatte en fazla 5; aynı numaraya saatte en fazla 3 kod gönderilir.
- Numara sistem genelinde tekil (bir numara bir hesapta doğrulanabilir).
- Doğrulanmış numara `user_phones` tablosunda, yalnızca sahibine okunabilir (profil tablosu herkese açıktır, oraya konmadı).
