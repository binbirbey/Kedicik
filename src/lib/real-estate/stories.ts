import { supabase } from '@/lib/supabase/client';

export interface Story {
  id: string;
  user_id: string;
  image_url: string;
  caption: string | null;
  created_at: string;
  expires_at: string;
}

export interface StoryWithUser extends Story {
  display_name: string;
  avatar_url: string | null;
  viewed: boolean;
}

export async function fetchActiveStories(): Promise<StoryWithUser[]> {
  const { data, error } = await supabase
    .from('stories')
    .select(`
      id, user_id, image_url, caption, created_at, expires_at,
      profiles!inner(display_name, avatar_url)
    `)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) throw error;
  if (!data || data.length === 0) return [];

  const { data: { user } } = await supabase.auth.getUser();
  let viewedIds = new Set<string>();
  if (user) {
    const { data: views } = await supabase
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', user.id);
    viewedIds = new Set((views ?? []).map((v: { story_id: string }) => v.story_id));
  }

  return (data as unknown as Array<Story & { profiles: { display_name: string; avatar_url: string | null } }>).map((s) => ({
    id: s.id,
    user_id: s.user_id,
    image_url: s.image_url,
    caption: s.caption,
    created_at: s.created_at,
    expires_at: s.expires_at,
    display_name: s.profiles.display_name,
    avatar_url: s.profiles.avatar_url,
    viewed: viewedIds.has(s.id),
  }));
}

export async function createStory(imageUrl: string, caption?: string): Promise<void> {
  const { error } = await supabase.from('stories').insert({ image_url: imageUrl, caption: caption ?? null });
  if (error) throw error;
}

export async function deleteStory(storyId: string): Promise<void> {
  const { error } = await supabase.from('stories').delete().eq('id', storyId);
  if (error) throw error;
}

export async function markStoryViewed(storyId: string): Promise<void> {
  const { error } = await supabase.from('story_views').upsert({ story_id: storyId });
  if (error && error.code !== '23505') throw error;
}

export async function fetchStoryViewers(storyId: string) {
  const { data, error } = await supabase
    .from('story_views')
    .select('viewer_id, viewed_at, profiles!inner(display_name, avatar_url)')
    .eq('story_id', storyId)
    .order('viewed_at', { ascending: false });
  if (error) return [];
  return (data as unknown as Array<{ viewer_id: string; viewed_at: string; profiles: { display_name: string; avatar_url: string | null } }>).map((v) => ({
    viewerId: v.viewer_id,
    viewedAt: v.viewed_at,
    displayName: v.profiles.display_name,
    avatarUrl: v.profiles.avatar_url,
  }));
}
