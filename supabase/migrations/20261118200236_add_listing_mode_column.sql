/*
# Add listing_mode column to listings

1. Changes
- Adds `listing_mode` text column to `listings` table (nullable, stores the transaction type).
- Valid values: Satılık, Kiralık, Devren Kiralık, Sezonluk Kiralık, Günlük Kiralık, Turizm & Konaklama, Ev Arkadaşı, Oda Kiralama, Ticari Kısmi Bölüm Kiralama.
- Grants INSERT and UPDATE on the new column to authenticated.
- Grants SELECT on the new column to anon and authenticated.

2. Security
- No new tables. No policy changes. Existing RLS policies still apply.
- Column-level grant added so authenticated users can write listing_mode on insert/update.
*/

ALTER TABLE listings ADD COLUMN IF NOT EXISTS listing_mode text CHECK (
  listing_mode IS NULL OR listing_mode IN (
    'Satılık', 'Kiralık', 'Devren Kiralık', 'Sezonluk Kiralık', 'Günlük Kiralık',
    'Turizm & Konaklama', 'Ev Arkadaşı', 'Oda Kiralama', 'Ticari Kısmi Bölüm Kiralama'
  )
);

GRANT SELECT (listing_mode) ON listings TO anon, authenticated;
GRANT INSERT (listing_mode) ON listings TO authenticated;
GRANT UPDATE (listing_mode) ON listings TO authenticated;