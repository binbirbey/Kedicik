import type { PropertyType } from './property-types';
import type { ListingMode } from './listing-mode';

export type ListingStatus = 'active' | 'passive';
export type SellerType = 'owner' | 'agent';

export const SELLER_SOURCES = [
  'sahibinden',
  'emlakci',
  'insaat_firmasi',
  'banka',
  'icra',
  'ihale',
] as const;

export type SellerSource = (typeof SELLER_SOURCES)[number];

export const SELLER_SOURCE_LABELS: Record<SellerSource, string> = {
  sahibinden: 'Sahibinden',
  emlakci: 'Emlakçıdan',
  insaat_firmasi: 'İnşaat Firmasından',
  banka: 'Bankadan',
  icra: 'İcradan',
  ihale: 'İhaleden',
};

export interface SellerDetails {
  sellerType: SellerType;
  propertyNumber: string;
  agentOfficeName: string;
  agentAuthorityNumber: string;
  agentMykNumber: string;
  authorityDocumentPath: string;
}

export interface ListingComment {
  id: string;
  listingId: string;
  userId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface Listing {
  id: string;
  title: string;
  city: string;
  district: string;
  neighborhood: string;
  type: PropertyType;
  price: number;
  area: number;
  rooms: string;
  floor: string;
  image: string;
  gallery: string[];
  views: number;
  likes: number;
  comments: number;
  recentComments?: ListingComment[];
  isFeatured: boolean;
  agent: { name: string; office: string; initials: string; verified: boolean; avatarUrl?: string | null };
  features: string[];
  description: string;
  coordinates: { lat: number; lng: number } | null;
  status: ListingStatus;
  sellerType: SellerType;
  ownerId?: string | null;
  mykNumber?: string | null;
  videoUrl?: string | null;
  ada?: string | null;
  parsel?: string | null;
  locationHidden?: boolean;
  parcelGeometry?: string | null;
  street?: string | null;
  listingMode?: ListingMode | null;
  /** İlan sahibi takasa açık dedi mi? (takaslı teklif verilebilir) */
  openToSwap?: boolean;
  /** Tapu masraflarını kimin ödeyeceği (yalnızca satılık ilanlarda) */
  deedCostPayer?: string | null;
  /** Ortaklıkla atanan emlakçı; ilan onun üzerinden yürütülür (agent alanı atanan emlakçıyı gösterir). */
  partnerAgentId?: string | null;
  /** İlanı giren (gönderen) emlakçı; yalnızca ortaklıklı ilanlarda dolu. */
  coAgent?: { name: string; office: string } | null;
  createdAt?: string | null;
  sellerSource?: SellerSource | null;
}

export interface ListingFilters {
  search: string;
  location: string;
  type: 'Tümü' | PropertyType;
  minPrice: string;
  maxPrice: string;
  ada?: string;
  parsel?: string;
  street?: string;
  listingMode: 'Tümü' | ListingMode;
  sellerSource: 'Tümü' | SellerSource;
  proximity?: { lat: number; lng: number; meters: number } | null;
}
