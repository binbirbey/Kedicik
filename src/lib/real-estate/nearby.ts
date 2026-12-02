import { supabase } from '@/lib/supabase/client';

export interface NearbyItem {
  key: string;
  label: string;
  name: string | null;
  km: number;
}

export interface NearbyResult {
  main: NearbyItem[];
  extra: NearbyItem[];
}

const cache = new Map<string, Promise<NearbyResult>>();

/** İlan konumundan şehir merkezi, plaj, hastane, okul, AVM vb. yerlere kuş uçuşu km. Sonuç oturum boyunca önbelleğe alınır. */
export function fetchNearby(lat: number, lng: number): Promise<NearbyResult> {
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const request = (async () => {
    const { data, error } = await supabase.functions.invoke('nearby-distances', { body: { lat, lng } });
    if (error || !data || typeof data !== 'object' || 'error' in data) throw new Error('Çevre bilgisi alınamadı.');
    const result = data as NearbyResult;
    return { main: result.main ?? [], extra: result.extra ?? [] };
  })();
  request.catch(() => cache.delete(key));
  cache.set(key, request);
  return request;
}

export function formatKm(km: number, approximate: boolean): string {
  if (approximate) return `≈ ${Math.max(1, Math.round(km))} km`;
  return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: km < 10 ? 1 : 0, maximumFractionDigits: 1 }).format(km)} km`;
}
