import { supabase } from '@/lib/supabase/client';
import { allPropertyTypeOptions, type PropertyType } from '@/lib/real-estate/property-types';

export type ScopeType = 'turkiye' | 'region' | 'city';
export type DurationUnit = 'week' | 'month' | 'year';

export interface BuyRequest {
  id: string;
  user_id: string;
  scope_type: ScopeType;
  regions: string[];
  cities: string[];
  city: string;
  district: string;
  neighborhood: string;
  street: string;
  listing_mode: string;
  property_type: string | null;
  max_budget: number;
  target_duration_value: number;
  target_duration_unit: DurationUnit;
  expires_at: string;
  created_at: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
}

export const GEOGRAPHIC_REGIONS = [
  'Marmara',
  'Ege',
  'Akdeniz',
  'Karadeniz',
  'İç Anadolu',
  'Doğu Anadolu',
  'Güneydoğu Anadolu',
] as const;

export const BUY_REQUEST_MODES = [
  'Satılık',
  'Kiralık',
  'Günlük Kiralık',
  'Turizm & Konaklama',
  'Ev Arkadaşı',
  'Oda Kiralama',
  'Ticari Kısmi Bölüm Kiralama',
] as const;

export const DURATION_UNITS: Array<{ value: DurationUnit; label: string }> = [
  { value: 'week', label: 'Hafta' },
  { value: 'month', label: 'Ay' },
  { value: 'year', label: 'Yıl' },
];

export const MAX_BUY_REQUESTS = 3;

function computeExpiresAt(value: number, unit: DurationUnit): string {
  const now = new Date();
  if (unit === 'week') now.setDate(now.getDate() + value * 7);
  else if (unit === 'month') now.setMonth(now.getMonth() + value);
  else now.setFullYear(now.getFullYear() + value);
  return now.toISOString();
}

export interface NewBuyRequestInput {
  scope_type: ScopeType;
  regions: string[];
  cities: string[];
  city: string;
  district: string;
  neighborhood: string;
  street?: string;
  listing_mode: string;
  property_type?: string | null;
  max_budget: number;
  target_duration_value: number;
  target_duration_unit: DurationUnit;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export const MAX_DESCRIPTION_LENGTH = 300;

export async function fetchBuyRequests(userId: string): Promise<BuyRequest[]> {
  const { data, error } = await supabase
    .from('user_buy_requests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as BuyRequest[];
}

export async function fetchActiveBuyRequests(): Promise<BuyRequest[]> {
  const { data, error } = await supabase
    .from('user_buy_requests')
    .select('*')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as BuyRequest[];
}

export async function createBuyRequest(input: NewBuyRequestInput): Promise<BuyRequest> {
  const expiresAt = computeExpiresAt(input.target_duration_value, input.target_duration_unit);
  const { data, error } = await supabase
    .from('user_buy_requests')
    .insert({
      scope_type: input.scope_type,
      regions: input.regions,
      cities: input.cities,
      city: input.city,
      district: input.district,
      neighborhood: input.neighborhood,
      street: input.street,
      listing_mode: input.listing_mode,
      property_type: input.property_type || null,
      max_budget: input.max_budget,
      target_duration_value: input.target_duration_value,
      target_duration_unit: input.target_duration_unit,
      expires_at: expiresAt,
      description: input.description?.trim().slice(0, MAX_DESCRIPTION_LENGTH) || null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
    })
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Arayış oluşturulamadı.');
  return data as BuyRequest;
}

export async function deleteBuyRequest(id: string): Promise<void> {
  const { error } = await supabase.from('user_buy_requests').delete().eq('id', id);
  if (error) throw error;
}

export async function getBuyRequestCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('user_buy_requests')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) throw error;
  return count ?? 0;
}

export function formatBudget(value: number): string {
  return `${new Intl.NumberFormat('tr-TR').format(value)} TL`;
}

export function formatDuration(value: number, unit: DurationUnit): string {
  const unitLabel = DURATION_UNITS.find((u) => u.value === unit)?.label ?? '';
  return `${value} ${unitLabel}`;
}

export function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function describeScope(req: BuyRequest): string {
  if (req.scope_type === 'turkiye') return 'Tüm Türkiye';
  if (req.scope_type === 'region') return req.regions.join(', ');
  if (req.scope_type === 'city') {
    const parts = [req.city, req.district, req.neighborhood, req.street].filter(Boolean);
    return parts.join(' / ') || req.cities.join(', ');
  }
  return '';
}
