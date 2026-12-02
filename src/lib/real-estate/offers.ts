import { supabase } from '@/lib/supabase/client';

export interface ListingOffer {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  role: string | null;
  amount: number;
  expiresAt: string;
  /** 'active' | 'accepted' | 'rejected' | 'expired' */
  status: string;
  isExpired: boolean;
  message: string | null;
  createdAt: string;
  isSwap: boolean;
  swapKind: 'realestate' | 'other' | null;
  /** Takas ayrıntılarını yalnızca ilan sahibi ve teklifi veren görebilir (sunucuda zorlanır). */
  swapVisible: boolean;
  swapCity: string | null;
  swapDistrict: string | null;
  swapNeighborhood: string | null;
  swapAda: string | null;
  swapParsel: string | null;
  swapDescription: string | null;
  swapValue: number | null;
}

export interface OfferSummary {
  listingId: string;
  activeCount: number;
  topTotal: number;
  topName: string;
  topExpiresAt: string;
}

export interface NewOffer {
  listingId: string;
  amount: number;
  durationMinutes: number;
  message?: string;
  isSwap: boolean;
  swapKind?: 'realestate' | 'other';
  swapCity?: string;
  swapDistrict?: string;
  swapNeighborhood?: string;
  swapAda?: string;
  swapParsel?: string;
  swapDescription?: string;
  swapValue?: number;
}

export const OFFER_DURATIONS: Array<{ minutes: number; label: string }> = [
  { minutes: 60, label: '1 saat' },
  { minutes: 360, label: '6 saat' },
  { minutes: 1440, label: '24 saat' },
  { minutes: 4320, label: '3 gün' },
  { minutes: 10080, label: '7 gün' },
  { minutes: 20160, label: '14 gün' },
  { minutes: 43200, label: '30 gün' },
];

type OfferRow = {
  id: string; user_id: string; display_name: string | null; avatar_url: string | null; role: string | null;
  amount: number | string; expires_at: string; status: string; is_expired: boolean; message: string | null; created_at: string;
  is_swap: boolean; swap_kind: 'realestate' | 'other' | null; swap_visible: boolean;
  swap_city: string | null; swap_district: string | null; swap_neighborhood: string | null; swap_ada: string | null; swap_parsel: string | null;
  swap_description: string | null; swap_value: number | string | null;
};

/** Veritabanı hata metnini ("... Teklif tutarı ...") kullanıcıya gösterilecek hale getirir. */
function messageOf(error: { message?: string } | null): string {
  const text = error?.message ?? '';
  return text && !/^(?:PGRST|JWT|FetchError)/.test(text) ? text : 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
}

export async function fetchListingOffers(listingId: string): Promise<ListingOffer[]> {
  const { data, error } = await supabase.rpc('get_listing_offers', { p_listing_id: listingId });
  if (error) throw error;
  return ((data ?? []) as OfferRow[]).map((row) => ({
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name || 'EMLAKTAKAZAN kullanıcısı',
    avatarUrl: row.avatar_url,
    role: row.role,
    amount: Number(row.amount),
    expiresAt: row.expires_at,
    status: row.status,
    isExpired: row.is_expired,
    message: row.message,
    createdAt: row.created_at,
    isSwap: row.is_swap,
    swapKind: row.swap_kind,
    swapVisible: row.swap_visible,
    swapCity: row.swap_city,
    swapDistrict: row.swap_district,
    swapNeighborhood: row.swap_neighborhood,
    swapAda: row.swap_ada,
    swapParsel: row.swap_parsel,
    swapDescription: row.swap_description,
    swapValue: row.swap_value === null ? null : Number(row.swap_value),
  }));
}

export async function fetchOfferSummaries(listingIds: string[]): Promise<Map<string, OfferSummary>> {
  const result = new Map<string, OfferSummary>();
  const ids = listingIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return result;
  const { data, error } = await supabase.rpc('get_offer_summaries', { p_listing_ids: ids });
  if (error || !data) return result;
  for (const row of data as Array<{ listing_id: string; active_count: number; top_total: number | string; top_name: string | null; top_expires_at: string }>) {
    result.set(row.listing_id, {
      listingId: row.listing_id,
      activeCount: row.active_count,
      topTotal: Number(row.top_total),
      topName: row.top_name || 'Bir üye',
      topExpiresAt: row.top_expires_at,
    });
  }
  return result;
}

export async function createOffer(offer: NewOffer): Promise<void> {
  const { error } = await supabase.rpc('create_listing_offer', {
    p_listing_id: offer.listingId,
    p_amount: offer.amount,
    p_duration_minutes: offer.durationMinutes,
    p_message: offer.message ?? null,
    p_is_swap: offer.isSwap,
    p_swap_kind: offer.isSwap ? offer.swapKind ?? null : null,
    p_swap_city: offer.swapCity ?? null,
    p_swap_district: offer.swapDistrict ?? null,
    p_swap_neighborhood: offer.swapNeighborhood ?? null,
    p_swap_ada: offer.swapAda ?? null,
    p_swap_parsel: offer.swapParsel ?? null,
    p_swap_description: offer.swapDescription ?? null,
    p_swap_value: offer.isSwap ? offer.swapValue ?? null : null,
  });
  if (error) throw new Error(messageOf(error));
}

export async function withdrawOffer(offerId: string): Promise<void> {
  const { error } = await supabase.rpc('withdraw_listing_offer', { p_offer_id: offerId });
  if (error) throw new Error(messageOf(error));
}

export async function respondToOffer(offerId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('respond_listing_offer', { p_offer_id: offerId, p_accept: accept });
  if (error) throw new Error(messageOf(error));
}

export interface OfferNotification {
  offerId: string;
  listingId: string;
  listingTitle: string;
  kind: 'received' | 'accepted' | 'rejected';
  otherName: string;
  total: number;
  isSwap: boolean;
  expiresAt: string;
  createdAt: string;
}

export async function fetchOfferNotifications(): Promise<OfferNotification[]> {
  const { data, error } = await supabase.rpc('get_offer_notifications');
  if (error || !data) return [];
  return (data as Array<{ offer_id: string; listing_id: string; listing_title: string; kind: OfferNotification['kind']; other_name: string | null; total: number | string; is_swap: boolean; expires_at: string; created_at: string }>).map((row) => ({
    offerId: row.offer_id,
    listingId: row.listing_id,
    listingTitle: row.listing_title,
    kind: row.kind,
    otherName: row.other_name || 'Bir üye',
    total: Number(row.total),
    isSwap: row.is_swap,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  }));
}

/** Kalan süre: "2 sa 14 dk", "3 gün 4 sa", "45 sn". Süre dolduysa null. */
export function formatRemaining(expiresAt: string, now: number = Date.now()): string | null {
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return null;
  const sec = Math.floor(ms / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days} gün ${hours} sa`;
  if (hours > 0) return `${hours} sa ${minutes} dk`;
  if (minutes > 0) return `${minutes} dk ${sec % 60} sn`;
  return `${sec} sn`;
}
