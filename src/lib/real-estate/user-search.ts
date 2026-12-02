import { supabase } from '@/lib/supabase/client';
import type { SocialProfile } from './social';

export async function searchUsers(query: string): Promise<SocialProfile[]> {
  if (!query.trim()) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url, bio, city, role, office_name, office_brand, office_sub_name, created_at')
    .ilike('display_name', `%${query}%`)
    .limit(20);
  if (error) throw error;
  return (data ?? []) as SocialProfile[];
}

export async function fetchAllUsers(): Promise<SocialProfile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url, bio, city, role, office_name, office_brand, office_sub_name, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as SocialProfile[];
}

export async function fetchUserStatsByCity(): Promise<Array<{ city: string; user_count: number }>> {
  const { data, error } = await supabase.rpc('get_user_stats_by_city');
  if (error) return [];
  return ((data as Array<{ city_name: string; user_count: number }>) ?? []).map((r) => ({ city: r.city_name, user_count: r.user_count }));
}
