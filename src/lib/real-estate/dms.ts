import { supabase } from '@/lib/supabase/client';

export interface DMConversation {
  id: string;
  otherUserId: string;
  otherUserName: string;
  otherUserAvatar: string | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface DMMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export async function getOrCreateConversation(otherUserId: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await supabase.rpc('get_dm_or_create', { p_a: user.id, p_b: otherUserId });
  if (error) throw error;
  return data as string;
}

export async function fetchDMThreads(): Promise<DMConversation[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: conversations, error } = await supabase
    .from('dm_conversations')
    .select('id, participant_a, participant_b, created_at')
    .or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`)
    .order('created_at', { ascending: false });

  if (error) throw error;
  if (!conversations || conversations.length === 0) return [];

  const result: DMConversation[] = [];
  for (const conv of conversations) {
    const otherUserId = conv.participant_a === user.id ? conv.participant_b : conv.participant_a;
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', otherUserId)
      .maybeSingle();

    const { data: messages } = await supabase
      .from('dm_messages')
      .select('body, sender_id, read_at, created_at')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: false })
      .limit(1);

    const { count } = await supabase
      .from('dm_messages')
      .select('*', { count: 'exact', head: true })
      .eq('conversation_id', conv.id)
      .neq('sender_id', user.id)
      .is('read_at', null);

    result.push({
      id: conv.id,
      otherUserId,
      otherUserName: profile?.display_name ?? 'Bilinmeyen',
      otherUserAvatar: profile?.avatar_url ?? null,
      lastMessage: messages?.[0]?.body ?? null,
      lastMessageAt: messages?.[0]?.created_at ?? conv.created_at,
      unreadCount: count ?? 0,
    });
  }

  result.sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
  return result;
}

export async function fetchDMMessages(conversationId: string): Promise<DMMessage[]> {
  const { data, error } = await supabase
    .from('dm_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as DMMessage[];
}

export async function sendDMMessage(conversationId: string, body: string): Promise<void> {
  const { error } = await supabase
    .from('dm_messages')
    .insert({ conversation_id: conversationId, body });
  if (error) throw error;
}

export async function markDMsRead(conversationId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase
    .from('dm_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .neq('sender_id', user.id)
    .is('read_at', null);
  if (error) throw error;
}

export async function getUnreadDMCount(): Promise<number> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 0;
  const { data, error } = await supabase.rpc('get_unread_dm_count', { p_user: user.id });
  if (error) return 0;
  return (data as number) ?? 0;
}

export async function blockUser(blockedId: string): Promise<void> {
  const { error } = await supabase.from('user_blocks').insert({ blocked_id: blockedId });
  if (error) throw error;
}

export async function unblockUser(blockedId: string): Promise<void> {
  const { error } = await supabase.from('user_blocks').delete().eq('blocked_id', blockedId);
  if (error) throw error;
}

export async function fetchBlockedUsers(): Promise<string[]> {
  const { data, error } = await supabase.from('user_blocks').select('blocked_id');
  if (error) return [];
  return (data ?? []).map((r: { blocked_id: string }) => r.blocked_id);
}
