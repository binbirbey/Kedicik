import { supabase } from '@/lib/supabase/client';
import { geocodeLocation } from '@/lib/locations/turkiye';

export interface MapMember {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  city: string;
  district: string;
  neighborhood: string;
  lat: number;
  lng: number;
  lastSeen: string | null;
  online: boolean;
}

export interface MapVisitor {
  id: string;
  lat: number;
  lng: number;
  city: string | null;
}

export interface MemberContact {
  email: string | null;
  phone: string | null;
  phoneVerified: boolean;
  district: string | null;
  neighborhood: string | null;
}

const MEMBER_ONLINE_MS = 2 * 60 * 1000;
const VISITOR_ONLINE_MS = 3 * 60 * 1000;
const GEO_CACHE_KEY = 'emlaktakazan-geo-cache-v1';
const MAX_NEW_GEOCODES = 30;

export function readGeoCache(): Record<string, { lat: number; lng: number } | null> {
  try { return JSON.parse(localStorage.getItem(GEO_CACHE_KEY) ?? '{}'); } catch { return {}; }
}

export function writeGeoCache(cache: Record<string, { lat: number; lng: number } | null>) {
  try { localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache)); } catch { /* depolama dolu/kapalı */ }
}

/** Aynı mahalledeki üyeler üst üste binmesin diye, kimlikten türetilen sabit küçük kaydırma. */
export function jitter(id: string, spread: number): { dLat: number; dLng: number } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  const a = ((h >>> 0) % 3600) / 3600 * Math.PI * 2;
  const r = (((h >>> 8) >>> 0) % 1000) / 1000;
  return { dLat: Math.sin(a) * spread * Math.sqrt(r), dLng: Math.cos(a) * spread * Math.sqrt(r) };
}

type MapRow = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string | null;
  city: string | null;
  district: string | null;
  neighborhood: string | null;
  lat: number | null;
  lng: number | null;
  last_seen: string | null;
};

/** Yalnızca haritada görünmeyi kabul eden üyeler gelir (gizleme sunucuda uygulanır). */
export async function fetchMapMembers(): Promise<MapMember[]> {
  const { data, error } = await supabase.rpc('get_map_members');
  if (error || !data) return [];

  const cache = readGeoCache();
  let newGeocodes = 0;
  const members: MapMember[] = [];

  for (const p of data as MapRow[]) {
    const city = (p.city ?? '').trim();
    if (!city) continue;
    const district = (p.district ?? '').trim();
    const neighborhood = (p.neighborhood ?? '').trim();

    let base: { lat: number; lng: number } | null = null;
    if (typeof p.lat === 'number' && typeof p.lng === 'number') {
      base = { lat: p.lat, lng: p.lng };
    } else {
      const key = [city, district, neighborhood].join('|');
      if (key in cache) base = cache[key];
      else if (newGeocodes < MAX_NEW_GEOCODES) {
        newGeocodes++;
        const point = await geocodeLocation({ city, district, neighborhood }).catch(() => null);
        base = point ? { lat: point.lat, lng: point.lng } : null;
        cache[key] = base;
      }
    }
    if (!base) continue;

    const spread = neighborhood ? 0.0016 : district ? 0.012 : 0.04;
    const { dLat, dLng } = jitter(p.id, spread);
    members.push({
      id: p.id,
      displayName: p.display_name || 'EMLAKTAKAZAN kullanıcısı',
      avatarUrl: p.avatar_url,
      role: p.role ?? 'visitor',
      city, district, neighborhood,
      lat: base.lat + dLat,
      lng: base.lng + dLng,
      lastSeen: p.last_seen,
      online: p.last_seen ? Date.now() - new Date(p.last_seen).getTime() < MEMBER_ONLINE_MS : false,
    });
  }
  if (newGeocodes > 0) writeGeoCache(cache);
  return members;
}

export async function fetchOnlineVisitors(): Promise<MapVisitor[]> {
  const since = new Date(Date.now() - VISITOR_ONLINE_MS).toISOString();
  const { data, error } = await supabase
    .from('visitor_presence')
    .select('visitor_id, city, lat, lng')
    .gt('last_seen', since)
    .not('lat', 'is', null)
    .limit(500);
  if (error) return [];
  return ((data ?? []) as Array<{ visitor_id: string; city: string | null; lat: number; lng: number }>).map((row) => {
    const { dLat, dLng } = jitter(row.visitor_id, 0.06);
    return { id: row.visitor_id, city: row.city, lat: row.lat + dLat, lng: row.lng + dLng };
  });
}

/** E-posta, telefon ve ilçe/mahalle yalnızca giriş yapmış üyelere döner ve kişinin gizlilik ayarlarına uyar. */
export async function fetchMemberContact(userId: string): Promise<MemberContact | null> {
  const { data, error } = await supabase.rpc('get_member_details', { p_user_id: userId });
  if (error || !data) return null;
  const row = (Array.isArray(data) ? data[0] : data) as { email?: string | null; phone?: string | null; phone_verified?: boolean; district?: string | null; neighborhood?: string | null } | undefined;
  if (!row) return null;
  return {
    email: row.email ?? null,
    phone: row.phone ?? null,
    phoneVerified: Boolean(row.phone_verified),
    district: row.district ?? null,
    neighborhood: row.neighborhood ?? null,
  };
}

export async function fetchLastSeen(userId: string): Promise<string | null> {
  const { data } = await supabase.from('user_presence').select('last_seen').eq('user_id', userId).maybeSingle();
  return (data as { last_seen: string } | null)?.last_seen ?? null;
}

export function isOnline(lastSeen: string | null): boolean {
  return lastSeen ? Date.now() - new Date(lastSeen).getTime() < MEMBER_ONLINE_MS : false;
}

/** "Şu an çevrimiçi" / "12 dk önce · 29 Kas 2026 14:05" */
export function formatLastSeen(lastSeen: string | null): string {
  if (!lastSeen) return 'Henüz giriş kaydı yok';
  if (isOnline(lastSeen)) return 'Şu an çevrimiçi';
  const date = new Date(lastSeen);
  const minutes = Math.max(1, Math.round((Date.now() - date.getTime()) / 60000));
  const relative = minutes < 60 ? `${minutes} dk önce`
    : minutes < 60 * 24 ? `${Math.floor(minutes / 60)} saat önce`
    : `${Math.floor(minutes / (60 * 24))} gün önce`;
  const absolute = date.toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `${relative} · ${absolute}`;
}
