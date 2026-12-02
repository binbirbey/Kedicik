export interface TurkeyLocation { id: number; name: string; provinceId?: number; districtId?: number; }

import { supabase } from '@/lib/supabase/client';

async function tkgmRequest(body: Record<string, unknown>): Promise<TurkeyLocation[]> {
  const { data, error } = await supabase.functions.invoke('parcel-lookup', { body });
  if (error || data?.error) throw new Error(data?.error ?? 'TKGM istek hatası');
  return (data as { locations: TurkeyLocation[] }).locations ?? [];
}

export function getProvinces(): Promise<TurkeyLocation[]> {
  return tkgmRequest({ mode: 'ilListe' });
}

export function getDistricts(provinceId: number): Promise<TurkeyLocation[]> {
  return tkgmRequest({ mode: 'ilceListe', ilId: provinceId });
}

export function getNeighborhoods(districtId: number): Promise<TurkeyLocation[]> {
  return tkgmRequest({ mode: 'mahalleListe', ilceId: districtId });
}

interface GeocodePoint { lat: number; lng: number }

async function photonSearchLocal(query: string): Promise<GeocodePoint | null> {
  try {
    const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=tr`);
    if (!response.ok) return null;
    const data = await response.json();
    const feature = data?.features?.[0];
    const coords = feature?.geometry?.coordinates;
    if (Array.isArray(coords) && typeof coords[0] === 'number' && typeof coords[1] === 'number') return { lat: coords[1], lng: coords[0] };
    return null;
  } catch {
    return null;
  }
}

async function nominatimSearchLocal(query: string): Promise<GeocodePoint | null> {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=tr`);
    if (!response.ok) return null;
    const data = await response.json();
    if (Array.isArray(data) && data.length > 0) {
      const lat = Number(data[0].lat);
      const lng = Number(data[0].lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    return null;
  } catch {
    return null;
  }
}

export async function geocodeLocation(parts: { city: string; district: string; neighborhood: string; street?: string; streetNo?: string }): Promise<GeocodePoint | null> {
  try {
    const { data, error } = await supabase.functions.invoke('parcel-lookup', { body: { mode: 'geocode', ...parts } });
    if (!error && !data?.error) {
      const result = data as { coordinates: GeocodePoint | null };
      if (result.coordinates) return result.coordinates;
    }
  } catch {
    // fall through to direct browser-side geocoders
  }
  const { city, district, neighborhood } = parts;
  const street = [parts.street, parts.streetNo].filter(Boolean).join(' ');
  const attempts = [
    [neighborhood, street, district, city],
    [neighborhood, district, city],
    [district, city],
    [city],
  ];
  for (const segments of attempts) {
    const query = segments.filter(Boolean).join(' ').trim();
    if (!query) continue;
    const hit = await photonSearchLocal(query);
    if (hit) return hit;
    const fallback = await nominatimSearchLocal(query);
    if (fallback) return fallback;
  }
  return null;
}
