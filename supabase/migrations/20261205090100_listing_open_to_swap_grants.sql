/*
# open_to_swap kolon yetkileri (düzeltme)

1. Sorun
- `listings` tablosunda authenticated rolü için INSERT/UPDATE yetkileri kolon bazlıdır.
- 20261204090000_listing_offers.sql `open_to_swap` kolonunu ekledi ama bu kolon için yetki vermedi.
- İlan formu `open_to_swap` değerini her kayıtta gönderdiği için ilan oluşturma ve düzenleme
  "permission denied for column open_to_swap" hatasıyla başarısız olabilir.

2. Çözüm
- `open_to_swap` için authenticated INSERT ve UPDATE yetkisi verilir (SELECT zaten tablo bazlı verilmiş).
- İşlem tekrar çalıştırılabilir (idempotent).
*/

GRANT INSERT (open_to_swap) ON public.listings TO authenticated;
GRANT UPDATE (open_to_swap) ON public.listings TO authenticated;
