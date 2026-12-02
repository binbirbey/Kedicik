/*
# Add share_count column to listings
- share_count integer column (default 0) to track DM shares
- SELECT grant for anon+authenticated, UPDATE for authenticated
*/

ALTER TABLE listings ADD COLUMN IF NOT EXISTS share_count integer NOT NULL DEFAULT 0;

GRANT SELECT (share_count) ON listings TO anon, authenticated;
GRANT UPDATE (share_count) ON listings TO authenticated;