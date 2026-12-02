import { supabase } from '@/lib/supabase/client';
import type { SellerDetails } from '@/lib/real-estate/types';

export async function createListing(input: {
  title: string;
  description: string;
  propertyType: string;
  city: string;
  district: string;
  neighborhood: string;
  price: number;
  area: number;
  rooms: string;
  floor: string;
  features: string[];
  details: Record<string, string>;
  latitude?: number;
  longitude?: number;
  imageUrls?: string[];
  videoUrl?: string | null;
  seller: SellerDetails;
  ada?: string;
  parsel?: string;
  locationHidden?: boolean;
  parcelGeometry?: string | null;
  street?: string | null;
  listingMode?: string | null;
  openToSwap?: boolean;
  deedCostPayer?: string | null;
}) {
  const isAgent = input.seller.sellerType === 'agent';
  return supabase.from('listings').insert({
    title: input.title,
    description: input.description,
    property_type: input.propertyType,
    city: input.city,
    district: input.district,
    neighborhood: input.neighborhood,
    price: input.price,
    area: input.area,
    rooms: input.rooms,
    floor: input.floor,
    features: input.features,
    details: input.details,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    image_urls: input.imageUrls ?? [],
    video_url: input.videoUrl ?? null,
    ada: input.ada ?? null,
    parsel: input.parsel ?? null,
    location_hidden: input.locationHidden ?? false,
    parcel_geometry: input.parcelGeometry ?? null,
    street: input.street ?? null,
    listing_mode: input.listingMode ?? null,
    open_to_swap: input.openToSwap ?? false,
    deed_cost_payer: input.deedCostPayer ?? null,
    seller_type: input.seller.sellerType,
    property_number: input.seller.propertyNumber.trim(),
    agent_office_name: isAgent ? input.seller.agentOfficeName.trim() : null,
    agent_authority_number: isAgent ? input.seller.agentAuthorityNumber.trim() : null,
    agent_myk_number: isAgent ? input.seller.agentMykNumber.trim() : null,
    authority_document_path: isAgent ? input.seller.authorityDocumentPath : null,
  }).select('id').maybeSingle();
}

export interface PropertyAnalysis {
  score: 'Fırsat' | 'Dengeli' | 'Yüksek';
  low: number;
  high: number;
  pricePerSquareMeter: number;
  estimatedMonthlyRent: number;
  annualYield: number;
  confidence: number;
  note: string;
  suggestions: string[];
}

interface MarketAnalysisResponse {
  summary: string;
  low: number;
  high: number;
  pricePerSquareMeter: number;
  confidence: number;
  sourceCount: number;
  monthlyRent: number | null;
  maxSaleValue: number | null;
}

export async function analyzeListingPrice(input: {
  city: string;
  district: string;
  propertyType: string;
  area: number;
  price: number;
}): Promise<PropertyAnalysis> {
  const { data, error } = await supabase.functions.invoke('property-market-analysis', {
    body: {
      city: input.city,
      district: input.district,
      propertyType: input.propertyType,
      area: input.area,
      listingMode: 'satilik',
      features: [],
      details: {},
    },
  });

  if (error) throw error;
  if (!data || typeof data !== 'object' || 'error' in data) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Piyasa analizi yanıtı geçersiz.');
  }

  const result = data as MarketAnalysisResponse;
  if (![result.low, result.high, result.pricePerSquareMeter, result.confidence].every(Number.isFinite)) {
    throw new Error('Piyasa analizi eksik veya geçersiz veri döndürdü.');
  }

  const referencePrice = result.maxSaleValue ?? Math.round((result.low + result.high) / 2);
  const ratio = input.price > 0 && referencePrice > 0 ? input.price / referencePrice : 1;
  const score: PropertyAnalysis['score'] = ratio < 0.9 ? 'Fırsat' : ratio > 1.15 ? 'Yüksek' : 'Dengeli';
  const estimatedMonthlyRent = result.monthlyRent ?? Math.round(input.area * result.pricePerSquareMeter * 0.0045);
  const annualYield = input.price > 0 ? (estimatedMonthlyRent * 12 / input.price) * 100 : 0;
  const suggestions = score === 'Yüksek'
    ? ['Fiyatı canlı emsal aralığıyla karşılaştırın.', 'İlan açıklaması ve fotoğraf kalitesini artırın.']
    : score === 'Fırsat'
      ? ['Bölgedeki güncel ilanlarla fiyatı tekrar doğrulayın.', 'Talep oluşursa pazarlık payını gözden geçirin.']
      : ['Benzer ilanları takip ederek fiyatınızı güncel tutun.'];

  return {
    score,
    low: result.low,
    high: result.high,
    pricePerSquareMeter: Math.round(input.price > 0 ? input.price / input.area : result.pricePerSquareMeter),
    estimatedMonthlyRent,
    annualYield: Math.round(annualYield * 10) / 10,
    confidence: result.confidence,
    note: `${result.summary} (${result.sourceCount} canlı web kaynağı tarandı.)`,
    suggestions,
  };
}
