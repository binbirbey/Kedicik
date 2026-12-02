import { supabase } from '@/lib/supabase/client';

export interface CompetitorListing {
  source: string;
  m2: number | null;
  unitPrice: number;
  url: string;
}

export interface CompetitorTier {
  label: string;
  price: number;
}

export interface CompetitorAnalysis {
  isRent: boolean;
  basis: 'emsal' | 'model';
  count: number;
  reliable: boolean;
  rank: number;
  total: number;
  rawRank: number;
  askingUnit: number;
  adjustedAskingUnit: number;
  medianUnit: number;
  p25Unit: number;
  p75Unit: number;
  ratio: number;
  performanceLabel: string;
  action: 'keep' | 'lower' | 'raise';
  recommendedPrice: number;
  recommendedUnit: number;
  tiers: CompetitorTier[];
  verdict: string;
  note: string;
  listings: CompetitorListing[];
}

export interface CompetitorAnalysisInput {
  city: string;
  district: string;
  neighborhood: string;
  street?: string;
  propertyType: string;
  area: number;
  price: number;
  listingMode: 'satilik' | 'kiralik';
  features: string[];
  details: Record<string, string>;
}

/** Bölgedeki rakip ilanları web'de tarar; girilen fiyatın sırasını ve önerilen fiyatı döndürür. */
export async function analyzeCompetition(input: CompetitorAnalysisInput): Promise<CompetitorAnalysis> {
  const { data, error } = await supabase.functions.invoke('property-market-analysis', {
    body: {
      city: input.city,
      district: input.district,
      neighborhood: input.neighborhood,
      street: input.street ?? '',
      propertyType: input.propertyType,
      area: input.area,
      listingMode: input.listingMode,
      features: input.features,
      details: input.details,
      askingPrice: input.price,
    },
  });
  if (error) throw error;
  if (!data || typeof data !== 'object' || 'error' in data) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Rakip analizi yanıtı geçersiz.');
  }
  const competitive = (data as { competitive?: CompetitorAnalysis | null }).competitive;
  if (!competitive || !Number.isFinite(competitive.rank) || !Number.isFinite(competitive.recommendedPrice)) {
    throw new Error('Rakip analizi eksik veya geçersiz veri döndürdü.');
  }
  return competitive;
}
