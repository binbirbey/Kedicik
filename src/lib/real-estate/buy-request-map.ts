import { supabase } from '@/lib/supabase/client';
import { geocodeLocation } from '@/lib/locations/turkiye';
import { fetchActiveBuyRequests, describeScope, type BuyRequest } from '@/lib/real-estate/buy-requests';
import { jitter, readGeoCache, writeGeoCache } from '@/lib/real-estate/member-map';

export interface Seeker {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
}

export interface SeekerPoint {
  key: string;
  request: BuyRequest;
  seeker: Seeker;
  place: string;
  lat: number;
  lng: number;
}

export interface SeekerMapData {
  points: SeekerPoint[];
  /** Konum belirtmeyen (Tüm Türkiye / coğrafi bölge) arayışlar haritaya konamaz; liste olarak gösterilir. */
  unplaced: Array<{ request: BuyRequest; seeker: Seeker }>;
}

const MAX_NEW_GEOCODES = 25;
const MAX_CITIES_PER_REQUEST = 6;
const PROFILE_CHUNK = 80;

async function fetchSeekers(userIds: string[]): Promise<Map<string, Seeker>> {
  const result = new Map<string, Seeker>();
  for (let i = 0; i < userIds.length; i += PROFILE_CHUNK) {
    const chunk = userIds.slice(i, i + PROFILE_CHUNK);
    const { data } = await supabase.from('profiles').select('id, display_name, avatar_url, role').in('id', chunk);
    for (const row of (data ?? []) as Array<{ id: string; display_name: string | null; avatar_url: string | null; role: string | null }>) {
      result.set(row.id, { id: row.id, displayName: row.display_name || 'EMLAKTAKAZAN kullanıcısı', avatarUrl: row.avatar_url, role: row.role ?? 'owner' });
    }
  }
  return result;
}

/** Aktif arayışları, arayış sahibinin profiliyle birlikte harita noktalarına çevirir. */
export async function fetchSeekerMap(): Promise<SeekerMapData> {
  const requests = await fetchActiveBuyRequests();
  const seekers = await fetchSeekers(Array.from(new Set(requests.map((request) => request.user_id))));
  const cache = readGeoCache();
  let newGeocodes = 0;

  async function locate(parts: { city: string; district: string; neighborhood: string }): Promise<{ lat: number; lng: number } | null> {
    const key = [parts.city, parts.district, parts.neighborhood].join('|');
    if (key in cache) return cache[key];
    if (newGeocodes >= MAX_NEW_GEOCODES) return null;
    newGeocodes++;
    const point = await geocodeLocation(parts).catch(() => null);
    cache[key] = point ? { lat: point.lat, lng: point.lng } : null;
    return cache[key];
  }

  const points: SeekerPoint[] = [];
  const unplaced: SeekerMapData['unplaced'] = [];

  for (const request of requests) {
    const seeker = seekers.get(request.user_id) ?? { id: request.user_id, displayName: 'EMLAKTAKAZAN kullanıcısı', avatarUrl: null, role: 'owner' };
    const spread = request.neighborhood ? 0.0016 : request.district ? 0.012 : 0.04;
    const places: Array<{ label: string; base: { lat: number; lng: number } | null }> = [];

    if (typeof request.latitude === 'number' && typeof request.longitude === 'number') {
      places.push({ label: describeScope(request), base: { lat: request.latitude, lng: request.longitude } });
    } else if (request.scope_type === 'city' && request.city) {
      places.push({ label: describeScope(request), base: await locate({ city: request.city, district: request.district, neighborhood: request.neighborhood }) });
    } else if (request.scope_type === 'city' && request.cities.length > 0) {
      for (const city of request.cities.slice(0, MAX_CITIES_PER_REQUEST)) {
        places.push({ label: city, base: await locate({ city, district: '', neighborhood: '' }) });
      }
    }

    const placed = places.filter((place): place is { label: string; base: { lat: number; lng: number } } => place.base !== null);
    if (placed.length === 0) { unplaced.push({ request, seeker }); continue; }
    for (const place of placed) {
      const multi = placed.length > 1 ? place.label : '';
      const { dLat, dLng } = jitter(request.id + multi, multi ? 0.04 : spread);
      points.push({ key: `${request.id}|${multi}`, request, seeker, place: place.label, lat: place.base.lat + dLat, lng: place.base.lng + dLng });
    }
  }

  writeGeoCache(cache);
  return { points, unplaced };
}
