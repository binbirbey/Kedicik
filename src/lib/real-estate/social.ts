import { supabase } from '@/lib/supabase/client';

export async function fetchUserActiveStories(userId: string) {
  const { data, error } = await supabase
    .from('stories')
    .select('id, user_id, image_url, caption, created_at, expires_at')
    .eq('user_id', userId)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) return [];
  return data ?? [];
}

export interface SocialProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  city: string | null;
  district?: string | null;
  neighborhood?: string | null;
  role: string;
  office_name: string | null;
  office_brand: string | null;
  office_sub_name: string | null;
  created_at: string;
  agent_cv: string | null;
  expertise_city_1: string | null;
  expertise_district_1: string | null;
  expertise_neighborhood_1: string | null;
  expertise_city_2: string | null;
  expertise_district_2: string | null;
  expertise_neighborhood_2: string | null;
  expertise_city_3: string | null;
  expertise_district_3: string | null;
  expertise_neighborhood_3: string | null;
}

export async function fetchProfile(userId: string): Promise<SocialProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url, bio, city, role, office_name, office_brand, office_sub_name, created_at, agent_cv, expertise_city_1, expertise_district_1, expertise_neighborhood_1, expertise_city_2, expertise_district_2, expertise_neighborhood_2, expertise_city_3, expertise_district_3, expertise_neighborhood_3')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as SocialProfile | null;
}

export async function updateMyProfile(updates: { display_name?: string; bio?: string; city?: string; office_brand?: string; office_sub_name?: string; avatar_url?: string }) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { error } = await supabase.from('profiles').update(updates).eq('id', user.id);
  if (error) throw error;
}

export async function fetchUserListings(userId: string) {
  const { data, error } = await supabase
    .from('listings')
    .select('id, title, city, district, neighborhood, price, area, image_urls, property_type, rooms, status, approval_status, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
