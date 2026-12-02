import { supabase } from '@/lib/supabase/client';
import { listings as sampleListings } from '@/lib/real-estate/listings';
import type { PropertyType } from '@/lib/real-estate/property-types';
import type { Listing, ListingComment } from '@/lib/real-estate/types';
import { fetchListingComments } from '@/lib/real-estate/comments';

const FEED_COLUMNS = 'id, user_id, title, description, property_type, city, district, neighborhood, price, area, rooms, floor, features, latitude, longitude, image_urls, seller_type, agent_office_name, agent_myk_number, video_url, views, ada, parsel, location_hidden, parcel_geometry, street, listing_mode, created_at, seller_source, open_to_swap, deed_cost_payer, partner_agent_id';

interface ListingRow {
  id: string;
  user_id: string | null;
  title: string;
  description: string;
  property_type: string;
  city: string;
  district: string;
  neighborhood: string;
  price: number;
  area: number;
  rooms: string;
  floor: string;
  features: string[] | null;
  latitude: number | null;
  longitude: number | null;
  image_urls: string[] | null;
  seller_type: 'owner' | 'agent';
  agent_office_name: string | null;
  agent_myk_number: string | null;
  video_url: string | null;
  views: number;
  ada: string | null;
  parsel: string | null;
  location_hidden: boolean;
  parcel_geometry: string | null;
  street: string | null;
  listing_mode: string | null;
  created_at: string | null;
  seller_source: string | null;
  open_to_swap: boolean | null;
  deed_cost_payer: string | null;
  partner_agent_id: string | null;
}

interface ProfileRow {
  id: string;
  display_name: string | null;
  office_name: string | null;
  avatar_url: string | null;
}

function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('tr-TR');
}

function toListing(row: ListingRow, profile: ProfileRow | undefined, comments: ListingComment[], partnerProfile?: ProfileRow): Listing {
  const isAgent = row.seller_type === 'agent';
  const name = profile?.display_name?.trim() || (isAgent ? 'Emlakçı' : 'İlan sahibi');
  const office = isAgent ? (row.agent_office_name || profile?.office_name || '') : '';
  const partnerName = partnerProfile?.display_name?.trim() || 'Emlakçı';
  const gallery = row.image_urls?.length ? row.image_urls : [sampleListings[0].image];
  return {
    id: row.id,
    title: row.title,
    city: row.city,
    district: row.district,
    neighborhood: row.neighborhood,
    type: row.property_type as PropertyType,
    price: Number(row.price),
    area: Number(row.area),
    rooms: row.rooms,
    floor: row.floor,
    image: gallery[0],
    gallery,
    views: row.views ?? 0,
    likes: 0,
    comments: comments.length,
    recentComments: comments.slice(0, 2),
    isFeatured: false,
    agent: partnerProfile
      ? { name: partnerName, office: partnerProfile.office_name || '', initials: initialsOf(partnerName), verified: true, avatarUrl: partnerProfile.avatar_url ?? null }
      : { name, office, initials: initialsOf(name), verified: isAgent, avatarUrl: profile?.avatar_url ?? null },
    coAgent: partnerProfile ? { name, office } : null,
    features: row.features ?? [],
    description: row.description,
    coordinates: row.latitude !== null && row.longitude !== null ? { lat: row.latitude, lng: row.longitude } : null,
    status: 'active',
    sellerType: row.seller_type,
    ownerId: row.user_id,
    mykNumber: isAgent ? row.agent_myk_number : null,
    videoUrl: row.video_url ?? null,
    ada: row.ada ?? null,
    parsel: row.parsel ?? null,
    locationHidden: row.location_hidden ?? false,
    parcelGeometry: row.parcel_geometry ?? null,
    street: row.street ?? null,
    listingMode: row.listing_mode as Listing['listingMode'] ?? null,
    createdAt: row.created_at ?? null,
    sellerSource: (row.seller_source ?? null) as Listing['sellerSource'],
    openToSwap: row.open_to_swap ?? false,
    deedCostPayer: row.deed_cost_payer ?? null,
    partnerAgentId: row.partner_agent_id ?? null,
  };
}

export async function fetchApprovedListings(): Promise<Listing[]> {
  const { data, error } = await supabase
    .from('listings')
    .select(FEED_COLUMNS)
    .eq('approval_status', 'approved')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;

  const rows = (data ?? []) as ListingRow[];
  const ownerIds = Array.from(new Set(rows.flatMap((row) => [row.user_id, row.partner_agent_id]).filter((id): id is string => Boolean(id))));
  const profiles = new Map<string, ProfileRow>();
  if (ownerIds.length) {
    const { data: profileRows, error: profileError } = await supabase
      .from('profiles')
      .select('id, display_name, office_name, avatar_url')
      .in('id', ownerIds);
    if (profileError) throw profileError;
    for (const profile of (profileRows ?? []) as ProfileRow[]) profiles.set(profile.id, profile);
  }

  const commentsByListing = new Map<string, ListingComment[]>();
  for (const comment of await fetchListingComments(rows.map((row) => row.id))) {
    commentsByListing.set(comment.listingId, [...(commentsByListing.get(comment.listingId) ?? []), comment]);
  }

  return rows.map((row) => toListing(row, row.user_id ? profiles.get(row.user_id) : undefined, commentsByListing.get(row.id) ?? [], row.partner_agent_id ? profiles.get(row.partner_agent_id) : undefined));
}
