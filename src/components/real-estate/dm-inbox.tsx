import { useEffect, useState, useRef, useCallback } from 'react';
import { ArrowLeft, Ban, Send, X } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { fetchDMThreads, fetchDMMessages, sendDMMessage, markDMsRead, blockUser, type DMConversation, type DMMessage } from '@/lib/real-estate/dms';
import { playNotificationSound } from '@/lib/real-estate/sound';

interface DMInboxProps {
  onClose: () => void;
  initialConversationId?: string | null;
  initialOtherUserName?: string | null;
}

export function DMInbox({ onClose, initialConversationId, initialOtherUserName }: DMInboxProps) {
  const [threads, setThreads] = useState<DMConversation[]>([]);
  const [activeThread, setActiveThread] = useState<DMConversation | null>(null);
  const [messages, setMessages] = useState<DMMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const currentUserId = useRef<string>('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { currentUserId.current = data.user?.id ?? ''; });
  }, []);

  const loadThreads = useCallback(async () => {
    setLoading(true);
    try {
      const t = await fetchDMThreads();
      setThreads(t);
      if (initialConversationId) {
        const found = t.find((x) => x.id === initialConversationId);
        if (found) setActiveThread(found);
        else setActiveThread({ id: initialConversationId, otherUserId: '', otherUserName: initialOtherUserName ?? 'Kullanici', otherUserAvatar: null, lastMessage: null, lastMessageAt: null, unreadCount: 0 });
      }
    } catch { } finally { setLoading(false); }
  }, [initialConversationId, initialOtherUserName]);

  useEffect(() => { loadThreads(); }, [loadThreads]);

  useEffect(() => {
    if (!activeThread) return;
    let mounted = true;
    fetchDMMessages(activeThread.id).then((msgs) => { if (mounted) setMessages(msgs); }).catch(() => {});
    markDMsRead(activeThread.id).then(() => loadThreads()).catch(() => {});
    const channel = supabase
      .channel(`dm_${activeThread.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages', filter: `conversation_id=eq.${activeThread.id}` },
        (payload) => {
          const newMsg = payload.new as DMMessage;
          if (newMsg.sender_id !== currentUserId.current) playNotificationSound('message');
          fetchDMMessages(activeThread.id).then((msgs) => { if (mounted) setMessages(msgs); }).catch(() => {});
        })
      .subscribe();
    return () => { mounted = false; supabase.removeChannel(channel); };
  }, [activeThread]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  async function handleSend() {
    if (!input.trim() || !activeThread) return;
    const body = input.trim();
    setInput('');
    try {
      await sendDMMessage(activeThread.id, body);
    } catch {
      setInput(body);
    }
  }

  async function handleBlock() {
    if (!activeThread) return;
    try {
      await blockUser(activeThread.otherUserId);
      setShowBlockConfirm(false);
      setActiveThread(null);
      loadThreads();
    } catch { }
  }

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[#08080d]/85 backdrop-blur-md">
      <div className="relative flex h-[88vh] w-full max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-[#14141d] shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 z-20 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] transition hover:border-[#f43f68] hover:text-white"><X size={17} /></button>

        {/* Thread list */}
        <div className={`w-full border-r border-white/10 sm:w-80 ${activeThread ? 'hidden sm:flex' : 'flex'} flex-col`}>
          <div className="border-b border-white/10 p-5"><h2 className="text-lg font-bold text-white">Mesajlar</h2></div>
          <div className="flex-1 overflow-y-auto">
            {loading ? <div className="p-5 text-sm text-[#aaa9b6]">Yukleniyor...</div> : threads.length === 0 ? <div className="p-5 text-sm text-[#89938c]">Henuz mesaj yok.</div> : threads.map((t) => (
              <button key={t.id} onClick={() => setActiveThread(t)} className={`flex w-full items-center gap-3 border-b border-white/5 p-4 text-left transition hover:bg-white/5 ${activeThread?.id === t.id ? 'bg-white/5' : ''}`}>
                {t.otherUserAvatar ? <img src={t.otherUserAvatar} alt={t.otherUserName} className="h-11 w-11 rounded-full object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#20202c] text-sm font-bold text-[#f43f68]">{t.otherUserName.slice(0, 2).toUpperCase()}</div>}
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{t.otherUserName}</p><p className="truncate text-xs text-[#89938c]">{t.lastMessage ?? 'Mesaj yok'}</p></div>
                {t.unreadCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f43f68] px-1 text-[10px] font-bold text-white">{t.unreadCount}</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Chat area */}
        {activeThread ? (
          <div className="flex flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <div className="flex items-center gap-3">
                <button onClick={() => setActiveThread(null)} className="sm:hidden"><ArrowLeft size={20} className="text-[#aaa9b6]" /></button>
                {activeThread.otherUserAvatar ? <img src={activeThread.otherUserAvatar} alt={activeThread.otherUserName} className="h-9 w-9 rounded-full object-cover" /> : <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#20202c] text-xs font-bold text-[#f43f68]">{activeThread.otherUserName.slice(0, 2).toUpperCase()}</div>}
                <span className="text-sm font-semibold text-white">{activeThread.otherUserName}</span>
              </div>
              <button onClick={() => setShowBlockConfirm(true)} className="rounded-full p-2 text-[#aaa9b6] transition hover:bg-[#f43f68]/10 hover:text-[#f43f68]" title="Engelle"><Ban size={16} /></button>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4">
              {messages.length === 0 ? <div className="flex h-full items-center justify-center text-sm text-[#89938c]">Mesajlasmayi baslat</div> : messages.map((m) => {
                const isMine = m.sender_id === currentUserId.current;
                return (
                  <div key={m.id} className={`mb-3 flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${isMine ? 'bg-[#f43f68] text-white' : 'bg-[#20202c] text-[#e0e0e8]'}`}>{m.body}</div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-3 border-t border-white/10 p-4">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend(); } }}
                placeholder="Mesaj yaz..."
                className="flex-1 rounded-full border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none placeholder:text-[#6f6e7b] focus:border-[#f43f68]"
              />
              <button onClick={handleSend} className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f43f68] text-white transition hover:bg-[#d82e57]"><Send size={18} /></button>
            </div>
          </div>
        ) : (
          <div className="hidden flex-1 items-center justify-center text-sm text-[#89938c] sm:flex">Bir konusma sec</div>
        )}
      </div>

      {showBlockConfirm && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50 p-4">
          <div className="rounded-2xl border border-white/10 bg-[#1c1c28] p-6 text-center">
            <p className="text-sm font-semibold text-white">Kullaniciyi engellemek istiyor musun?</p>
            <p className="mt-2 text-xs text-[#aaa9b6]">Engellenen kullanici sana mesaj gonderemez.</p>
            <div className="mt-5 flex gap-3">
              <button onClick={() => setShowBlockConfirm(false)} className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-white">Vazgec</button>
              <button onClick={handleBlock} className="rounded-full bg-[#f43f68] px-5 py-2.5 text-sm font-semibold text-white">Engelle</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
