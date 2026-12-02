import { type Listing, type ListingFilters } from './types';
import { commercialPropertyTypes, GENERAL_COMMERCIAL_TYPE } from './property-types';

export const listings: Listing[] = [];

function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const LOCATION_NOISE = new Set(['mah', 'mah.', 'mahallesi', 'cad', 'cad.', 'caddesi', 'sok', 'sok.', 'sokak', 'sk', 'sk.', 'bulvarı', 'blv', 'blv.']);

/** "İzmir / Konak / Alsancak" gibi seçimleri kelimelere ayırır; sıralama ve ek kelimeler (Mah., Cad.) önemsizdir. */
function locationTokens(value: string): string[] {
  return value
    .toLocaleLowerCase('tr-TR')
    .split(/[\s/,]+/)
    .filter((token) => token && !LOCATION_NOISE.has(token));
}

export function filterListings(items: Listing[], filters: ListingFilters): Listing[] {
  const min = Number(filters.minPrice) || 0;
  const max = Number(filters.maxPrice) || Number.POSITIVE_INFINITY;
  const query = filters.search.trim().toLocaleLowerCase('tr-TR');
  const locationParts = locationTokens(filters.location);
  return items.filter((item) => {
    const matchesQuery = !query || `${item.title} ${item.city} ${item.district} ${item.neighborhood} ${item.street ?? ''}`.toLocaleLowerCase('tr-TR').includes(query);
    const addressText = `${item.city} ${item.district} ${item.neighborhood} ${item.street ?? ''}`.toLocaleLowerCase('tr-TR');
    const matchesLocation = locationParts.every((token) => addressText.includes(token));
    const matchesAda = !filters.ada || (item.ada ?? '') === filters.ada;
    const matchesParsel = !filters.parsel || (item.parsel ?? '') === filters.parsel;
    const matchesCommercial = filters.type === GENERAL_COMMERCIAL_TYPE && commercialPropertyTypes.includes(item.type as typeof commercialPropertyTypes[number]);
    const matchesType = filters.type === 'Tümü' || item.type === filters.type || matchesCommercial;
    const matchesMode = filters.listingMode === 'Tümü' || !filters.listingMode || item.listingMode === filters.listingMode;
    const matchesSource = filters.sellerSource === 'Tümü' || !filters.sellerSource || item.sellerSource === filters.sellerSource;
    const matchesProximity = !filters.proximity || (item.coordinates !== null && distanceMeters(item.coordinates, filters.proximity) <= filters.proximity.meters);
    return matchesQuery && matchesLocation && matchesType && matchesMode && matchesSource && matchesAda && matchesParsel && matchesProximity && item.price >= min && item.price <= max;
  });
}

export async function uploadPropertyImage(file: File): Promise<string> {
  return URL.createObjectURL(file);
}

export async function fetchListingsByBounds(bounds: { north: number; south: number; east: number; west: number }): Promise<Listing[]> {
  return listings.filter(({ coordinates }) => coordinates !== null && coordinates.lat <= bounds.north && coordinates.lat >= bounds.south && coordinates.lng <= bounds.east && coordinates.lng >= bounds.west);
}
