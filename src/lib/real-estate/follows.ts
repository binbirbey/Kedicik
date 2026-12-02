import { supabase } from '@/lib/supabase/client';

export interface FollowRequest {
  follower_id: string;
  followed_id: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
  responded_at: string | null;
}

export async function sendFollowRequest(followedId: string): Promise<void> {
  const { error } = await supabase
    .from('follow_requests')
    .upsert({ followed_id: followedId, status: 'pending' }, { onConflict: 'follower_id,followed_id' });
  if (error) throw error;
}

export async function cancelFollowRequest(followedId: string): Promise<void> {
  const { error } = await supabase
    .from('follow_requests')
    .delete()
    .eq('followed_id', followedId);
  if (error) throw error;
}

export async function respondToFollowRequest(followerId: string, accept: boolean): Promise<void> {
  const { error } = await supabase
    .from('follow_requests')
    .update({ status: accept ? 'accepted' : 'rejected', responded_at: new Date().toISOString() })
    .eq('follower_id', followerId)
    .eq('followed_id', (await supabase.auth.getUser()).data.user?.id ?? '');
  if (error) throw error;
}

export async function unfollowUser(followedId: string): Promise<void> {
  const { error } = await supabase
    .from('follow_requests')
    .delete()
    .eq('followed_id', followedId)
    .eq('status', 'accepted');
  if (error) throw error;
}

export async function fetchFollowStatus(targetUserId: string): Promise<{ status: string | null }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { status: null };
  const { data, error } = await supabase
    .from('follow_requests')
    .select('status')
    .eq('follower_id', user.id)
    .eq('followed_id', targetUserId)
    .maybeSingle();
  if (error) throw error;
  return { status: data?.status ?? null };
}

export async function fetchFollowers(userId: string) {
  const { data, error } = await supabase
    .from('follow_requests')
    .select('follower_id, created_at')
    .eq('followed_id', userId)
    .eq('status', 'accepted');
  if (error) throw error;
  return data ?? [];
}

export async function fetchFollowing(userId: string) {
  const { data, error } = await supabase
    .from('follow_requests')
    .select('followed_id, created_at')
    .eq('follower_id', userId)
    .eq('status', 'accepted');
  if (error) throw error;
  return data ?? [];
}

export async function fetchPendingRequests(): Promise<FollowRequest[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('follow_requests')
    .select('*')
    .eq('followed_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as FollowRequest[];
}

export async function fetchFollowerCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('follow_requests')
    .select('*', { count: 'exact', head: true })
    .eq('followed_id', userId)
    .eq('status', 'accepted');
  if (error) return 0;
  return count ?? 0;
}

export async function fetchFollowingCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('follow_requests')
    .select('*', { count: 'exact', head: true })
    .eq('follower_id', userId)
    .eq('status', 'accepted');
  if (error) return 0;
  return count ?? 0;
}
