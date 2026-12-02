/*
# Add property type to user buy requests (Arayış)

1. Summary
- The "Arayış" (buy request) form currently stores one combined field (`listing_mode`) that mixes the search type (Satılık, Kiralık, ...) with the property type. Users should pick these separately.

2. Modified Tables
- `user_buy_requests`: add nullable column `property_type text` holding the chosen property type (Daire, Villa, Arsa, ...). Nullable so existing arayış rows remain valid; no backfill needed since the field is optional context.

3. Security
- No RLS or grant changes: the table already has RLS enabled with owner-scoped policies for `authenticated`, and `authenticated` already holds table-level INSERT/UPDATE privileges, which cover the new column.
*/

ALTER TABLE user_buy_requests ADD COLUMN IF NOT EXISTS property_type text;
