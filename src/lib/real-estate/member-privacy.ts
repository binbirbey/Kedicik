import { supabase } from '@/lib/supabase/client';

export interface PrivacySettings {
  showOnMap: boolean;
  showPhone: boolean;
  showEmail: boolean;
}

export const DEFAULT_PRIVACY: PrivacySettings = { showOnMap: true, showPhone: true, showEmail: true };

export async function fetchMyPrivacy(userId: string): Promise<PrivacySettings> {
  const { data, error } = await supabase
    .from('member_privacy')
    .select('show_on_map, show_phone, show_email')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  const row = data as { show_on_map: boolean; show_phone: boolean; show_email: boolean } | null;
  return row ? { showOnMap: row.show_on_map, showPhone: row.show_phone, showEmail: row.show_email } : DEFAULT_PRIVACY;
}

export async function saveMyPrivacy(userId: string, settings: PrivacySettings): Promise<void> {
  const { error } = await supabase.from('member_privacy').upsert({
    user_id: userId,
    show_on_map: settings.showOnMap,
    show_phone: settings.showPhone,
    show_email: settings.showEmail,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export interface RegistrationPlace {
  district: string;
  neighborhood: string;
  lat: number | null;
  lng: number | null;
}

const PENDING_PLACE_KEY = 'emlaktakazan-pending-place';

/** İlçe/mahalle/koordinat gizli tabloda (member_privacy) tutulur; profiles tablosu herkese açık olduğu için oraya yazılmaz. */
export async function saveRegistrationPlace(userId: string, place: RegistrationPlace): Promise<void> {
  const { error } = await supabase.from('member_privacy').upsert({
    user_id: userId,
    district: place.district || null,
    neighborhood: place.neighborhood || null,
    reg_lat: place.lat,
    reg_lng: place.lng,
  });
  if (error) throw error;
}

/** E-posta onayı gerekiyorsa kayıt anında oturum olmaz; yer bilgisi ilk girişe kadar bekletilir. */
export function rememberPendingPlace(place: RegistrationPlace) {
  try { sessionStorage.setItem(PENDING_PLACE_KEY, JSON.stringify(place)); } catch { /* depolama kapalı */ }
}

export async function flushPendingPlace(userId: string): Promise<void> {
  let place: RegistrationPlace | null = null;
  try {
    const raw = sessionStorage.getItem(PENDING_PLACE_KEY);
    place = raw ? (JSON.parse(raw) as RegistrationPlace) : null;
  } catch { place = null; }
  if (!place) return;
  await saveRegistrationPlace(userId, place);
  try { sessionStorage.removeItem(PENDING_PLACE_KEY); } catch { /* yok say */ }
}
