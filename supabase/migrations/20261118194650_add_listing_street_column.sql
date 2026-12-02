/*
# Add street column to listings
- Adds `street` text column to listings table (nullable, optional street/cadde name).
- Column-level grants for SELECT, INSERT, UPDATE.
*/

ALTER TABLE listings ADD COLUMN IF NOT EXISTS street text;

GRANT SELECT (street) ON listings TO authenticated, anon;
GRANT INSERT (street) ON listings TO authenticated;
GRANT UPDATE (street) ON listings TO authenticated;