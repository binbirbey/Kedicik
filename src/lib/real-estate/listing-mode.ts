export const listingModes = [
  'Satılık',
  'Kiralık',
  'Devren Kiralık',
  'Sezonluk Kiralık',
  'Günlük Kiralık',
  'Turizm & Konaklama',
  'Ev Arkadaşı',
  'Oda Kiralama',
  'Ticari Kısmi Bölüm Kiralama',
] as const;

export type ListingMode = (typeof listingModes)[number];

export const ALL_LISTING_MODES: ListingMode[] = [...listingModes];

export function isListingMode(value: string): value is ListingMode {
  return (listingModes as readonly string[]).includes(value);
}

export function modeForAnalysis(mode: ListingMode): 'satilik' | 'kiralik' {
  if (mode === 'Satılık') return 'satilik';
  return 'kiralik';
}
