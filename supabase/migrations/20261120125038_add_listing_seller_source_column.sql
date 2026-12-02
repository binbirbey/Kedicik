/*
# Add seller_source column to listings

## Amac
İlanların "kimden" (satış kaynağı) bilgisini saklamak ve filtrelemek için
yeni bir `seller_source` kolonu eklenir. Mevcut satıcı türü (owner/agent)
aynı kalır; bu kolon satıcının/ilanın kaynağını daha detaylı sınıflandırır.

## Değişiklikler
1. `listings` tablosuna `seller_source` text kolonu eklendi (nullable, default null)
2. Varsayılan değer: mevcut satıcı türüne göre `owner` -> 'sahibinden', 'agent' -> 'emlakci'

## Güvenlik
- Mevcut RLS politikaları değiştirilmez; kolon SELECT'e zaten dahil edilir.
- authenticated rolüne UPDATE yetkisi zaten mevcuttur (mevcut policy kapsamında).
*/

ALTER TABLE listings ADD COLUMN IF NOT EXISTS seller_source text DEFAULT null;

UPDATE listings
  SET seller_source = CASE
    WHEN seller_type = 'agent' THEN 'emlakci'
    WHEN seller_type = 'owner' THEN 'sahibinden'
    ELSE 'sahibinden'
  END
  WHERE seller_source IS null;
