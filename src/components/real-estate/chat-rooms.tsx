import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, CheckCheck, ChevronDown, ImagePlus, Loader2, MessageCircle, Send, Volume2, VolumeX, X } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { getProvinces } from '@/lib/locations/turkiye';
import { playNotificationSound, playTickSound, unlockAudio } from '@/lib/real-estate/sound';

type Room = { key: string; label: string };
type ChatMessage = {
  id: string;
  author_name: string;
  content: string;
  created_at: string;
  user_id: string | null;
  image_url: string | null;
  is_guest: boolean;
  guest_nick: string | null;
};

const MESSAGE_COLUMNS = 'id, author_name, content, created_at, user_id, image_url, is_guest, guest_nick';
const MESSAGE_LIMIT = 80;
const MAX_MESSAGE_LENGTH = 500;
const FIXED_ROOMS: Room[] = [
  { key: 'genel', label: 'Genel Sohbet' },
  { key: 'turkiye', label: 'Tüm Türkiye' },
];
const GUEST_DAILY_LIMIT = 10;
const SOUND_PREF_KEY = 'emlaktakazan-chat-sound';
const INCOMING_SOUND_GAP_MS = 1500;

interface GuestInfo {
  ip: string;
  nick: string;
}

async function fetchGuestInfo(): Promise<GuestInfo | null> {
  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-guest-info`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.ip !== 'string') return null;
    return { ip: data.ip, nick: data.nick ?? 'Misafir' };
  } catch {
    return null;
  }
}

export function ChatRooms({
  authorName,
  currentUserId,
  onRequireAuth,
  openSignal = 0,
}: {
  authorName: string;
  currentUserId: string | null;
  onRequireAuth: () => void;
  /** Değer her arttığında sohbet paneli açılır (Eklentiler menüsünden). */
  openSignal?: number;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openSignal > 0) setOpen(true); }, [openSignal]);
  const [provinceRooms, setProvinceRooms] = useState<Room[]>([]);
  const [roomKey, setRoomKey] = useState('genel');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [guestInfo, setGuestInfo] = useState<GuestInfo | null>(null);
  const [uploading, setUploading] = useState(false);
  const [guestMsgCount, setGuestMsgCount] = useState(0);
  const [userEnteredNotified, setUserEnteredNotified] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [deliveredIds, setDeliveredIds] = useState<Set<string>>(new Set());
  const deliveredRef = useRef(new Set<string>());
  const ownIdsRef = useRef(new Set<string>());
  const pendingAcksRef = useRef(new Set<string>());
  const identityRef = useRef<{ userId: string | null; guestNick: string | null }>({ userId: null, guestNick: null });
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem(SOUND_PREF_KEY) !== 'off'; } catch { return true; }
  });
  const soundOnRef = useRef(soundOn);
  const lastIncomingSoundRef = useRef(0);
  soundOnRef.current = soundOn;

  const rooms = useMemo(() => [...FIXED_ROOMS, ...provinceRooms], [provinceRooms]);
  const activeRoom = rooms.find((room) => room.key === roomKey) ?? FIXED_ROOMS[0];
  const isGuest = !currentUserId;
  const displayName = isGuest ? (guestInfo?.nick ?? 'Misafir') : authorName.slice(0, 40);
  const guestRemaining = isGuest ? Math.max(0, GUEST_DAILY_LIMIT - guestMsgCount) : null;
  identityRef.current = { userId: currentUserId, guestNick: guestInfo?.nick ?? null };

  // Tarayıcılar ilk dokunuşa kadar sesi engeller; ilk etkileşimde ses iznini aç.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  function toggleSound() {
    setSoundOn((current) => {
      const next = !current;
      try { localStorage.setItem(SOUND_PREF_KEY, next ? 'on' : 'off'); } catch { /* tercih kaydedilemedi */ }
      if (next) unlockAudio();
      return next;
    });
  }

  // Teslim bilgisi: karşı taraf mesajı alınca gönderen "tık" sesi duyar ve ✓✓ görür.
  const markDelivered = useCallback((id: string) => {
    if (deliveredRef.current.has(id)) return;
    deliveredRef.current.add(id);
    setDeliveredIds((current) => new Set(current).add(id));
    if (soundOnRef.current) playTickSound();
  }, []);

  const registerOwn = useCallback((id: string) => {
    ownIdsRef.current.add(id);
    if (pendingAcksRef.current.delete(id)) markDelivered(id);
  }, [markDelivered]);

  const handleAck = useCallback((id: string) => {
    if (ownIdsRef.current.has(id)) {
      markDelivered(id);
      return;
    }
    // Onay, mesajın kaydı sunucudan dönmeden önce gelebilir; kısa süre bekletilir.
    pendingAcksRef.current.add(id);
    if (pendingAcksRef.current.size > 200) {
      const oldest = pendingAcksRef.current.values().next().value;
      if (oldest) pendingAcksRef.current.delete(oldest);
    }
  }, [markDelivered]);

  // Fetch guest info on mount if not logged in
  useEffect(() => {
    if (!currentUserId && !guestInfo) {
      void fetchGuestInfo().then((info) => setGuestInfo(info));
    }
  }, [currentUserId, guestInfo]);

  // Load province rooms
  useEffect(() => {
    let mounted = true;
    getProvinces()
      .then((items) => {
        if (!mounted) return;
        setProvinceRooms(
          items
            .map((province) => ({ key: `il-${province.id}`, label: province.name }))
            .sort((a, b) => a.label.localeCompare(b.label, 'tr')),
        );
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Load message history when the chat panel is open
  useEffect(() => {
    if (!open) return;
    let mounted = true;
    setMessages([]);
    setLoading(true);
    supabase
      .from('chat_messages')
      .select(MESSAGE_COLUMNS)
      .eq('room_key', roomKey)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_LIMIT)
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setLoading(false);
          return;
        }
        const loaded = ((data ?? []) as ChatMessage[]).reverse();
        setMessages(loaded);
        setLoading(false);
        requestAnimationFrame(() => scrollToBottom(false));
      });
    return () => { mounted = false; };
  }, [roomKey, open, scrollToBottom]);

  // Realtime: panel kapalıyken de bağlı kalır ki mesaj siteye düştüğünde gönderene "ulaştı" sinyali gitsin
  useEffect(() => {
    const channel = supabase
      .channel(`chat-room-${roomKey}`)
      .on('broadcast', { event: 'delivered' }, ({ payload }) => {
        const id = (payload as { id?: string } | null)?.id;
        if (id) handleAck(id);
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_key=eq.${roomKey}` },
        (payload) => {
          const row = payload.new as ChatMessage;
          const me = identityRef.current;
          const isOwn = me.userId ? row.user_id === me.userId : Boolean(row.is_guest && me.guestNick && row.guest_nick === me.guestNick);
          if (isOwn) {
            registerOwn(row.id);
          } else if (row.author_name !== 'Sistem') {
            // Mesaj bu ekrana ulaştı: gönderene teslim bilgisi yolla.
            void channel.send({ type: 'broadcast', event: 'delivered', payload: { id: row.id } });
            // Karşı taraftan yeni mesaj geldi: bildirim sesi (yoğun odalarda sık çalmasın diye aralıklı).
            const now = Date.now();
            if (soundOnRef.current && now - lastIncomingSoundRef.current > INCOMING_SOUND_GAP_MS) {
              lastIncomingSoundRef.current = now;
              playNotificationSound('message');
            }
          }
          setMessages((current) =>
            current.some((message) => message.id === row.id) ? current : [...current, row],
          );
          requestAnimationFrame(() => scrollToBottom());
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomKey, scrollToBottom, handleAck, registerOwn]);

  // Notify user entry to chat (once per open)
  useEffect(() => {
    if (!open || userEnteredNotified) return;
    setUserEnteredNotified(true);
    // Show a system-style message in the UI
    setMessages((current) => [
      ...current,
      {
        id: `sys-enter-${Date.now()}`,
        author_name: 'Sistem',
        content: `${displayName} sohbete katıldı.`,
        created_at: new Date().toISOString(),
        user_id: null,
        image_url: null,
        is_guest: false,
        guest_nick: null,
      },
    ]);
    return () => {
      // Reset on close so re-entering shows the notification again
    };
  }, [open, userEnteredNotified, displayName]);

  // Reset entry notification when chat closes
  useEffect(() => {
    if (!open) setUserEnteredNotified(false);
  }, [open]);

  // Fetch guest's today message count
  useEffect(() => {
    if (!open || !isGuest || !guestInfo) return;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    supabase
      .from('chat_messages')
      .select('id', { count: 'exact', head: true })
      .eq('guest_ip', guestInfo.ip)
      .gte('created_at', startOfDay.toISOString())
      .then(({ count }) => setGuestMsgCount(count ?? 0));
  }, [open, isGuest, guestInfo]);

  async function handlePhotoUpload(file: File): Promise<string | null> {
    if (!file.type.startsWith('image/')) {
      setSendError('Lütfen bir görsel dosyası seçin.');
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSendError('Fotoğraf 5 MB\'dan büyük olamaz.');
      return null;
    }

    // Guests use a public path with their IP hash; members use their user id
    let path: string;
    if (currentUserId) {
      path = `${currentUserId}/chat-${crypto.randomUUID()}.${file.name.split('.').pop()?.toLowerCase() ?? 'jpg'}`;
    } else if (guestInfo) {
      path = `guest-${guestInfo.nick}/chat-${crypto.randomUUID()}.${file.name.split('.').pop()?.toLowerCase() ?? 'jpg'}`;
    } else {
      setSendError('Konuk bilgisi alınamadı. Sayfayı yenileyin.');
      return null;
    }

    setUploading(true);
    setSendError('');
    try {
      const { error: uploadError } = await supabase.storage
        .from('listing-photos')
        .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
      if (uploadError) {
        setSendError('Fotoğraf yüklenemedi.');
        return null;
      }
      return supabase.storage.from('listing-photos').getPublicUrl(path).data.publicUrl;
    } catch {
      setSendError('Fotoğraf yüklenirken hata oluştu.');
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    unlockAudio();

    if (isGuest && guestRemaining !== null && guestRemaining <= 0) {
      setSendError('Günlük mesaj limitiniz doldu (10/gün). Üye olarak sınırsız mesaj gönderebilirsiniz.');
      return;
    }

    setSending(true);
    setSendError('');

    try {
      const { data, error } = await supabase.rpc('send_chat_message', {
        p_room_key: roomKey,
        p_content: content.slice(0, MAX_MESSAGE_LENGTH),
        p_author_name: displayName,
        p_image_url: null,
        p_guest_ip: isGuest ? guestInfo?.ip ?? null : null,
        p_guest_nick: isGuest ? guestInfo?.nick ?? null : null,
      });

      if (error) {
        const msg = error.message || 'Mesaj gönderilemedi.';
        setSendError(msg.includes('limit') ? msg : 'Mesaj gönderilemedi. Lütfen tekrar deneyin.');
      } else if (data) {
        const row = data as unknown as ChatMessage;
        registerOwn(row.id);
        setMessages((current) =>
          current.some((message) => message.id === row.id) ? current : [...current, row],
        );
        setDraft('');
        if (isGuest) setGuestMsgCount((c) => c + 1);
        requestAnimationFrame(() => scrollToBottom());
      }
    } catch {
      setSendError('Mesaj gönderilemedi. Lütfen tekrar deneyin.');
    } finally {
      setSending(false);
    }
  }

  async function sendPhoto(file: File) {
    unlockAudio();
    if (isGuest && guestRemaining !== null && guestRemaining <= 0) {
      setSendError('Günlük mesaj limitiniz doldu (10/gün). Üye olarak sınırsız mesaj gönderebilirsiniz.');
      return;
    }

    const imageUrl = await handlePhotoUpload(file);
    if (!imageUrl) return;

    setSending(true);
    setSendError('');
    try {
      const { data, error } = await supabase.rpc('send_chat_message', {
        p_room_key: roomKey,
        p_content: '[Fotoğraf]',
        p_author_name: displayName,
        p_image_url: imageUrl,
        p_guest_ip: isGuest ? guestInfo?.ip ?? null : null,
        p_guest_nick: isGuest ? guestInfo?.nick ?? null : null,
      });

      if (error) {
        const msg = error.message || 'Fotoğraf gönderilemedi.';
        setSendError(msg.includes('limit') ? msg : 'Fotoğraf gönderilemedi. Lütfen tekrar deneyin.');
      } else if (data) {
        const row = data as unknown as ChatMessage;
        registerOwn(row.id);
        setMessages((current) =>
          current.some((message) => message.id === row.id) ? current : [...current, row],
        );
        if (isGuest) setGuestMsgCount((c) => c + 1);
        requestAnimationFrame(() => scrollToBottom());
      }
    } catch {
      setSendError('Fotoğraf gönderilemedi.');
    } finally {
      setSending(false);
    }
  }

  function formatDateTime(iso: string): string {
    return new Date(iso).toLocaleString('tr-TR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  function formatDateLabel(iso: string): string {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return 'Bugün';
    if (d.toDateString() === yesterday.toDateString()) return 'Dün';
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Canlı sohbeti aç"
        className="fixed bottom-24 left-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#f43f68] text-white shadow-2xl shadow-[#f43f68]/30 transition hover:-translate-y-1 hover:bg-[#d82e57]"
      >
        <MessageCircle size={26} />
        <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#0d0d13] bg-[#22c55e] text-[10px] font-bold text-white">
          !
        </span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-0 left-0 z-50 flex h-[85vh] w-full flex-col rounded-t-3xl border border-white/10 bg-[#171720] shadow-2xl sm:bottom-6 sm:left-6 sm:h-[640px] sm:w-[440px] sm:rounded-3xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f43f68]/15 text-[#f43f68]">
            <MessageCircle size={20} />
          </span>
          <div>
            <p className="text-sm font-bold text-white">Canlı Sohbet</p>
            <p className="text-[10px] text-[#22c55e]">● Çevrimiçi</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Sohbet seslerini kapat' : 'Sohbet seslerini aç'}
            aria-pressed={soundOn}
            title={soundOn ? 'Sesler açık' : 'Sesler kapalı'}
            className={`rounded-full p-2 transition hover:bg-white/10 ${soundOn ? 'text-[#22c55e]' : 'text-[#777687]'}`}
          >
            {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <select
            value={roomKey}
            onChange={(e) => setRoomKey(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#20202c] px-2 py-1.5 text-xs text-white outline-none focus:border-[#f43f68]"
          >
            {rooms.map((room) => (
              <option key={room.key} value={room.key}>{room.label}</option>
            ))}
          </select>
          <button
            onClick={() => setOpen(false)}
            aria-label="Sohbeti kapat"
            className="rounded-full p-2 text-[#777687] transition hover:bg-white/10 hover:text-white"
          >
            <ChevronDown size={18} />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#aaa9b6]">
            <Loader2 size={16} className="animate-spin" /> Mesajlar yükleniyor...
          </div>
        )}
        {!loading && messages.length === 0 && (
          <p className="py-8 text-center text-sm text-[#777687]">
            Bu odada henüz mesaj yok. İlk mesajı siz yazın.
          </p>
        )}
        {messages.map((message, idx) => {
          const isSystem = message.author_name === 'Sistem';
          const own = currentUserId ? message.user_id === currentUserId : false;
          const isMine = isGuest && message.is_guest && message.guest_nick === guestInfo?.nick;
          const prevMsg = messages[idx - 1];
          const showDateDivider = !prevMsg || new Date(prevMsg.created_at).toDateString() !== new Date(message.created_at).toDateString();

          return (
            <div key={message.id}>
              {showDateDivider && (
                <div className="my-2 flex justify-center">
                  <span className="rounded-full bg-white/5 px-3 py-1 text-[10px] font-semibold text-[#777687]">
                    {formatDateLabel(message.created_at)}
                  </span>
                </div>
              )}
              {isSystem ? (
                <div className="flex justify-center">
                  <span className="rounded-full bg-white/5 px-3 py-1 text-[10px] text-[#777687]">
                    {message.content} · {formatDateTime(message.created_at)}
                  </span>
                </div>
              ) : (
                <div className={`flex flex-col ${own || isMine ? 'items-end' : 'items-start'}`}>
                  <span className="mb-1 flex items-center gap-1 text-[10px] text-[#777687]">
                    {own || isMine ? 'Siz' : message.author_name} · {formatDateTime(message.created_at)}
                    {(own || isMine) && (deliveredIds.has(message.id)
                      ? <CheckCheck size={14} className="text-[#38bdf8]" aria-label="İletildi" />
                      : <Check size={14} className="text-[#777687]" aria-label="Gönderildi" />)}
                  </span>
                  <div
                    className={`max-w-[85%] overflow-hidden rounded-2xl px-3 py-2 text-sm leading-5 ${
                      own || isMine ? 'bg-[#f43f68] text-white' : 'bg-[#20202c] text-[#f7f7fa]'
                    }`}
                  >
                    {message.image_url && (
                      <img
                        src={message.image_url}
                        alt="Gönderilen fotoğraf"
                        className="mb-1 max-h-48 w-full rounded-lg object-cover"
                        loading="lazy"
                      />
                    )}
                    {message.content !== '[Fotoğraf]' && (
                      <span className="whitespace-pre-wrap break-words">{message.content}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Guest limit notice */}
      {isGuest && (
        <div className="border-t border-white/10 px-4 py-1.5 text-center text-[10px] text-[#777687]">
          {guestRemaining !== null && guestRemaining > 0
            ? `Misafir olarak gün içinde ${guestRemaining} mesaj hakkınız kaldı. `
            : 'Günlük mesaj limitiniz doldu. '}
          <button onClick={onRequireAuth} className="font-semibold text-[#f43f68] underline">
            Üye olarak sınırsız yazın.
          </button>
        </div>
      )}

      {/* Input */}
      <form onSubmit={(event) => void send(event)} className="flex items-center gap-2 border-t border-white/10 p-3">
        <label className="cursor-pointer shrink-0 rounded-2xl bg-white/5 p-2.5 text-[#aaa9b6] transition hover:bg-white/10 hover:text-white" aria-label="Fotoğraf gönder">
          {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = (e.target.files ?? [])[0];
              if (file) void sendPhoto(file);
              e.target.value = '';
            }}
            disabled={uploading || sending}
          />
        </label>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={`${activeRoom.label} odasına yazın...`}
          className="min-w-0 flex-1 rounded-2xl border border-white/10 bg-[#20202c] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#89938c] focus:border-[#f43f68]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Gönder"
          className="shrink-0 rounded-2xl bg-[#f43f68] p-2.5 text-white transition hover:bg-[#d82e57] disabled:opacity-40"
        >
          {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
        </button>
      </form>

      {sendError && <p className="px-4 pb-3 text-xs text-[#f43f68]">{sendError}</p>}
    </div>
  );
}
