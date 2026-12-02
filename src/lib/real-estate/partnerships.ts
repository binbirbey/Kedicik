import { supabase } from '@/lib/supabase/client';

export type PartnershipModel = 'referral' | 'shared' | 'custom';
export type PartnershipStatus = 'pending' | 'active' | 'declined' | 'cancelled' | 'ended';

export const MODEL_LABELS: Record<PartnershipModel, string> = {
  referral: 'Referral (yönlendirme)',
  shared: 'Ortak çalışma %50 - %50',
  custom: 'Özel oran',
};

export const MODEL_HINTS: Record<PartnershipModel, string> = {
  referral: 'İlanı gönderen yalnızca %25 pay alır. İlanı yürüten emlakçı %75 alır.',
  shared: 'Hizmet bedeli iki emlakçı arasında yarı yarıya paylaşılır.',
  custom: 'Payı siz belirlersiniz. Karşı taraf kendine sunulan oranı revize edebilir.',
};

export interface AgentSearchFilters {
  query: string;
  city: string;
  district: string;
  neighborhood: string;
}

export interface AgentSearchResult {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  office: string | null;
  city: string | null;
  district: string | null;
  neighborhood: string | null;
}

export interface Partnership {
  id: string;
  listingId: string;
  listingTitle: string;
  listingCity: string;
  listingDistrict: string;
  role: 'sender' | 'receiver';
  status: PartnershipStatus;
  model: PartnershipModel;
  senderPercent: number;
  receiverPercent: number;
  /** Bu kullanıcının payı (%) */
  myPercent: number;
  serviceFeePercent: number | null;
  message: string | null;
  proposedByMe: boolean;
  /** Yanıt bekleyen taraf bu kullanıcı mı? */
  awaitingMe: boolean;
  revisionCount: number;
  otherId: string;
  otherName: string;
  otherAvatar: string | null;
  otherOffice: string | null;
  updatedAt: string;
}

export interface ListingPartnershipInfo {
  model: PartnershipModel;
  serviceFeePercent: number | null;
  senderId: string;
  senderName: string;
  senderOffice: string | null;
  receiverId: string;
  receiverName: string;
  receiverOffice: string | null;
}

/** Sunucunun Türkçe hata mesajını (RAISE EXCEPTION) kullanıcıya gösterilebilir metne çevirir. */
export function partnershipErrorMessage(error: unknown, fallback: string): string {
  const message = typeof error === 'object' && error !== null && 'message' in error ? String((error as { message: unknown }).message) : '';
  return message && /[ğüşöçıİĞÜŞÖÇ]|ortaklık|ilan|emlakçı/i.test(message) ? message : fallback;
}

export async function searchAgents(filters: AgentSearchFilters): Promise<AgentSearchResult[]> {
  const { data, error } = await supabase.rpc('search_agents', {
    p_query: filters.query.trim() || null,
    p_city: filters.city || null,
    p_district: filters.district || null,
    p_neighborhood: filters.neighborhood || null,
  });
  if (error) throw error;
  return ((data ?? []) as Array<{ id: string; display_name: string | null; avatar_url: string | null; office: string | null; city: string | null; district: string | null; neighborhood: string | null }>).map((row) => ({
    id: row.id, displayName: row.display_name || 'Emlakçı', avatarUrl: row.avatar_url, office: row.office, city: row.city, district: row.district, neighborhood: row.neighborhood,
  }));
}

export interface CreatePartnershipInput {
  listingId: string;
  receiverId: string;
  model: PartnershipModel;
  /** Yalnızca özel oranda: gönderenin (ilan sahibinin) payı */
  senderPercent?: number;
  serviceFeePercent?: number | null;
  message?: string;
}

export async function createPartnership(input: CreatePartnershipInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_partnership', {
    p_listing_id: input.listingId,
    p_receiver_id: input.receiverId,
    p_model: input.model,
    p_sender_percent: input.model === 'custom' ? input.senderPercent ?? null : null,
    p_service_fee_percent: input.serviceFeePercent ?? null,
    p_message: input.message?.trim() || null,
  });
  if (error) throw error;
  return data as string;
}

export async function revisePartnership(id: string, senderPercent: number, serviceFeePercent?: number | null): Promise<void> {
  const { error } = await supabase.rpc('revise_partnership', { p_id: id, p_sender_percent: senderPercent, p_service_fee_percent: serviceFeePercent ?? null });
  if (error) throw error;
}

export async function respondPartnership(id: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('respond_partnership', { p_id: id, p_accept: accept });
  if (error) throw error;
}

export async function endPartnership(id: string): Promise<void> {
  const { error } = await supabase.rpc('end_partnership', { p_id: id });
  if (error) throw error;
}

interface PartnershipRow {
  id: string; listing_id: string; listing_title: string; listing_city: string; listing_district: string;
  role: 'sender' | 'receiver'; status: PartnershipStatus; model: PartnershipModel;
  sender_percent: number | string; receiver_percent: number | string; service_fee_percent: number | string | null;
  message: string | null; proposed_by_me: boolean; revision_count: number;
  other_id: string; other_name: string | null; other_avatar: string | null; other_office: string | null; updated_at: string;
}

export async function fetchMyPartnerships(): Promise<Partnership[]> {
  const { data, error } = await supabase.rpc('get_my_partnerships');
  if (error) throw error;
  return ((data ?? []) as PartnershipRow[]).map((row) => {
    const senderPercent = Number(row.sender_percent);
    const receiverPercent = Number(row.receiver_percent);
    return {
      id: row.id, listingId: row.listing_id, listingTitle: row.listing_title, listingCity: row.listing_city, listingDistrict: row.listing_district,
      role: row.role, status: row.status, model: row.model, senderPercent, receiverPercent,
      myPercent: row.role === 'sender' ? senderPercent : receiverPercent,
      serviceFeePercent: row.service_fee_percent === null ? null : Number(row.service_fee_percent),
      message: row.message, proposedByMe: row.proposed_by_me, awaitingMe: row.status === 'pending' && !row.proposed_by_me,
      revisionCount: row.revision_count, otherId: row.other_id, otherName: row.other_name || 'Emlakçı', otherAvatar: row.other_avatar,
      otherOffice: row.other_office, updatedAt: row.updated_at,
    };
  });
}

export async function fetchListingPartnership(listingId: string): Promise<ListingPartnershipInfo | null> {
  const { data, error } = await supabase.rpc('get_listing_partnership', { p_listing_id: listingId });
  if (error) throw error;
  const row = ((data ?? []) as Array<{ model: PartnershipModel; service_fee_percent: number | string | null; sender_id: string; sender_name: string | null; sender_office: string | null; receiver_id: string; receiver_name: string | null; receiver_office: string | null }>)[0];
  if (!row) return null;
  return {
    model: row.model, serviceFeePercent: row.service_fee_percent === null ? null : Number(row.service_fee_percent),
    senderId: row.sender_id, senderName: row.sender_name || 'Emlakçı', senderOffice: row.sender_office,
    receiverId: row.receiver_id, receiverName: row.receiver_name || 'Emlakçı', receiverOffice: row.receiver_office,
  };
}

export interface PartnershipNotification {
  partnershipId: string;
  listingId: string;
  listingTitle: string;
  kind: 'request' | 'accepted' | 'declined';
  otherName: string;
  model: PartnershipModel;
  myPercent: number;
  isRevision: boolean;
  createdAt: string;
}

/** Zil panelindeki ortaklık bildirimleri: gelen istek/revize, onaylanan ve reddedilen teklifler. */
export async function fetchPartnershipNotifications(): Promise<PartnershipNotification[]> {
  const { data, error } = await supabase.rpc('get_partnership_notifications');
  if (error || !data) return [];
  return (data as Array<{ partnership_id: string; listing_id: string; listing_title: string; kind: PartnershipNotification['kind']; other_name: string | null; model: PartnershipModel; my_percent: number | string; is_revision: boolean; created_at: string }>).map((row) => ({
    partnershipId: row.partnership_id, listingId: row.listing_id, listingTitle: row.listing_title, kind: row.kind,
    otherName: row.other_name || 'Bir emlakçı', model: row.model, myPercent: Number(row.my_percent), isRevision: row.is_revision, createdAt: row.created_at,
  }));
}

/** Yanıtınızı bekleyen ortaklık isteği sayısı (zil rozetine eklenir). */
export async function countPendingPartnershipRequests(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('listing_partnerships')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending')
    .neq('proposed_by', userId);
  return error ? 0 : count ?? 0;
}
