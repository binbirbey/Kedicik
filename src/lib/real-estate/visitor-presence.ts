import { supabase } from '@/lib/supabase/client';

const VISITOR_ID_KEY = 'emlaktakazan-visitor-id';

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function getVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing) return existing;
    const created = newId();
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return newId();
  }
}

/** Kayıtsız ziyaretçi "buradayım" sinyali (yaklaşık konum sunucuda IP'den çıkarılır, IP saklanmaz). */
export async function pingVisitor(): Promise<void> {
  await supabase.functions.invoke('visitor-ping', { body: { visitorId: getVisitorId() } });
}
