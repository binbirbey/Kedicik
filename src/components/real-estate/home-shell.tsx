import { Suspense, lazy, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Bell, Bookmark, Calendar, LayoutGrid, ChevronRight, Eye, Heart, LogIn, Maximize2, Minimize2, MessageCircle, Plus, Send, SlidersHorizontal } from 'lucide-react';
import { LightningBar } from '@/components/real-estate/lightning-bar';
import { StoryBar, StoryViewer } from '@/components/real-estate/story-bar';
import { StoryCreator } from '@/components/real-estate/story-creator';
import { DMInbox } from '@/components/real-estate/dm-inbox';
import { UserSearchPanel } from '@/components/real-estate/user-search-panel';
import { SiteStatsPanel } from '@/components/real-estate/site-stats-panel';
import { UserProfilePage } from '@/components/real-estate/user-profile-page';
import { getUnreadDMCount } from '@/lib/real-estate/dms';
import type { StoryWithUser } from '@/lib/real-estate/stories';
const MapExplorer = lazy(() => import('@/components/real-estate/map-explorer').then((m) => ({ default: m.MapExplorer })));
import { filterListings, listings } from '@/lib/real-estate/listings';
import { AuthDialog } from '@/components/real-estate/auth-dialog';
import { ListingForm as ListingFormPanel } from '@/components/real-estate/listing-form';
import { ListingDetailPage } from '@/components/real-estate/listing-detail';
import { ListingCommentsPreview } from '@/components/real-estate/listing-comments-preview';
import { SellerStrip } from '@/components/real-estate/seller-strip';
import { ListingThread, type ThreadTarget } from '@/components/real-estate/listing-thread';
import { NotificationsPanel } from '@/components/real-estate/notifications-panel';
import { fetchApprovedListings } from '@/lib/real-estate/listing-feed';
import { fetchLikeState, fetchUnreadCount, setListingLiked } from '@/lib/real-estate/messaging';
import { AiHub } from '@/components/real-estate/ai-hub';
import { ChatRooms } from '@/components/real-estate/chat-rooms';
import { SupportLine } from '@/components/real-estate/support-line';
import { BackgroundMusic } from '@/components/real-estate/background-music';
import { formatPrice } from '@/lib/real-estate/format-price';
import { SwipeableGallery } from '@/components/real-estate/swipeable-gallery';
import { ListingValueBadge } from '@/components/real-estate/listing-value-badge';
import { computeValueRating } from '@/lib/real-estate/value-rating';
import { ProfilePage } from '@/components/real-estate/profile-page';
import { AdminPanel } from '@/components/real-estate/admin-panel';
import { isSupabaseConfigured, supabase } from '@/lib/supabase/client';
import { heartbeat, fetchOnlineUserIds, fetchFavoriteCounts, incrementListingViews, incrementVisitorCount } from '@/lib/real-estate/presence';
import { playNotificationSound } from '@/lib/real-estate/sound';
import type { Session } from '@supabase/supabase-js';
import type { Listing, ListingFilters } from '@/lib/real-estate/types';
import { FilterStack } from '@/components/real-estate/filter-stack';
import { BottomNav } from '@/components/real-estate/bottom-nav';
import { ListingRow } from '@/components/real-estate/listing-row';
import { AddonsMenu, type AddonKey } from '@/components/real-estate/addons-menu';
import { BuyRequestMapPanel } from '@/components/real-estate/buy-request-map-panel';
import { MunicipalQueryPanel } from '@/components/real-estate/municipal-query-panel';
import { OfferSummaryRow } from '@/components/real-estate/listing-offers';
import { fetchOfferSummaries, type OfferSummary } from '@/lib/real-estate/offers';
import { PhoneVerifyDialog } from '@/components/real-estate/phone-verify-dialog';
import { pingVisitor } from '@/lib/real-estate/visitor-presence';
import { flushPendingPlace } from '@/lib/real-estate/member-privacy';
import { PENDING_PHONE_KEY, PHONE_VERIFICATION_START, fetchVerifiedPhone } from '@/lib/real-estate/phone-verification';

export default function HomeShell() {
  const [filters, setFilters] = useState<ListingFilters>({ search: '', location: '', type: 'Tümü', minPrice: '', maxPrice: '', ada: '', parsel: '', listingMode: 'Tümü', sellerSource: 'Tümü', proximity: null });
  const [activeTab, setActiveTab] = useState<'feed' | 'map' | 'list' | 'ai' | 'dashboard' | 'profile' | 'admin'>('feed');
  const [dmOpen, setDmOpen] = useState(false);
  const [dmInitialConv, setDmInitialConv] = useState<string | null>(null);
  const [dmInitialName, setDmInitialName] = useState<string | null>(null);
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  const [siteStatsOpen, setSiteStatsOpen] = useState(false);
  const [seekingMapOpen, setSeekingMapOpen] = useState(false);
  const [municipalOpen, setMunicipalOpen] = useState(false);
  const [storyCreatorOpen, setStoryCreatorOpen] = useState(false);
  const [storyViewerStories, setStoryViewerStories] = useState<StoryWithUser[] | null>(null);
  const [storyViewerIndex, setStoryViewerIndex] = useState(0);
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [unreadDMCount, setUnreadDMCount] = useState(0);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [liked, setLiked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [offerSummaries, setOfferSummaries] = useState<Map<string, OfferSummary>>(new Map());
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [advancedSignal, setAdvancedSignal] = useState(0);
  const [chatSignal, setChatSignal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const [mapFiltersOpen, setMapFiltersOpen] = useState(true);
  // undefined: henüz bilinmiyor / okunamadı (kullanıcı engellenmez), null: doğrulanmış numara yok
  const [verifiedPhone, setVerifiedPhone] = useState<string | null | undefined>(undefined);
  const [session, setSession] = useState<Session | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'reset'>('login');
  const isAdmin = session?.user?.email === 'hakan1000gol@gmail.com';
  const authorName = session?.user?.email?.split('@')[0] || 'Kullanıcı';
  const [dbListings, setDbListings] = useState<Listing[]>([]);
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [thread, setThread] = useState<ThreadTarget | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [favoriteCounts, setFavoriteCounts] = useState<Record<string, number>>({});
  const activeTabRef = useRef(activeTab);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);
  const allListings = useMemo(() => [...dbListings.map((item) => ({ ...item, likes: likeCounts[item.id] ?? 0, views: item.views ?? 0 })), ...listings], [dbListings, likeCounts]);
  const results = useMemo(() => filterListings(allListings, filters), [allListings, filters]);
  const backendReady = isSupabaseConfigured();

  useEffect(() => {
    if (!backendReady || sessionStorage.getItem('emlaktakazan-visit-counted') === '1') return;
    sessionStorage.setItem('emlaktakazan-visit-counted', '1');
    void incrementVisitorCount().catch((cause) => console.error('visitor count failed', cause));
  }, [backendReady]);

  useEffect(() => {
    if (!backendReady) return;
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => { if (mounted) setSession(data.session); });
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('reset');
        setShowAuth(true);
      }
    });
    return () => { mounted = false; data.subscription.unsubscribe(); };
  }, [backendReady]);

  useEffect(() => {
    if (!backendReady) return;
    if (!session) { setSaved([]); setProfileAvatarUrl(null); return; }
    let mounted = true;
    supabase.from('user_favorites').select('listing_key').eq('user_id', session.user.id).then(({ data }) => {
      if (mounted) setSaved((data ?? []).map((item: { listing_key: string }) => item.listing_key));
    });
    supabase.from('profiles').select('avatar_url').eq('id', session.user.id).maybeSingle().then(({ data }) => {
      if (mounted) setProfileAvatarUrl((data as { avatar_url: string | null } | null)?.avatar_url ?? null);
    });
    return () => { mounted = false; };
  }, [backendReady, session]);

  useEffect(() => {
    if (!backendReady) return;
    let mounted = true;
    fetchApprovedListings().then((items) => { if (mounted) setDbListings(items); }).catch((cause) => console.error('listing feed failed', cause));
    return () => { mounted = false; };
  }, [backendReady]);

  useEffect(() => {
    if (!backendReady) return;
    let mounted = true;
    function refreshStats() {
      fetchOnlineUserIds().then((ids) => { if (mounted) setOnlineUserIds(ids); }).catch(() => {});
      fetchFavoriteCounts().then((counts) => { if (mounted) setFavoriteCounts(counts); }).catch(() => {});
    }
    refreshStats();
    const interval = setInterval(refreshStats, 30000);
    return () => { mounted = false; clearInterval(interval); };
  }, [backendReady]);

  useEffect(() => {
    if (!backendReady || !session) return;
    let mounted = true;
    function ping() { heartbeat(session!.user.id).catch(() => {}); }
    ping();
    const interval = setInterval(ping, 60000);
    return () => { mounted = false; clearInterval(interval); };
  }, [backendReady, session]);

  useEffect(() => {
    if (!backendReady) return;
    if (!session) { setLiked([]); setLikeCounts({}); setUnreadCount(0); return; }
    let mounted = true;
    fetchLikeState(session.user.id).then((state) => { if (mounted) { setLiked(state.likedIds); setLikeCounts(state.counts); } }).catch((cause) => console.error('likes load failed', cause));
    fetchUnreadCount(session.user.id).then((count) => { if (mounted) setUnreadCount(count); }).catch((cause) => console.error('unread count failed', cause));
    getUnreadDMCount().then((count) => { if (mounted) setUnreadDMCount(count); }).catch(() => {});
    return () => { mounted = false; };
  }, [backendReady, session]);

  useEffect(() => {
    if (!backendReady || !session) return;
    const userId = session.user.id;
    const channel = supabase
      .channel('listing_message_notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'listing_messages' }, (payload) => {
        const row = payload.new as { sender_id: string };
        if (row.sender_id === userId) return;
        if (document.visibilityState !== 'visible' || (activeTabRef.current !== 'feed' && activeTabRef.current !== 'list')) {
          playNotificationSound('message');
        }
        void fetchUnreadCount(userId).then(setUnreadCount).catch(() => {});
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [backendReady, session]);

  useEffect(() => {
    if (!backendReady || !isAdmin) return;
    const knownIds = new Set<string>();
    supabase.from('listings').select('id').eq('approval_status', 'pending').then(({ data }) => {
      for (const row of (data ?? []) as { id: string }[]) knownIds.add(row.id);
    });
    const channel = supabase
      .channel('admin_home_listings')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'listings' }, (payload) => {
        const row = payload.new as { id: string; approval_status: string };
        if (row.approval_status === 'pending' && !knownIds.has(row.id)) {
          knownIds.add(row.id);
          playNotificationSound('listing');
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [backendReady, isAdmin]);

  useEffect(() => {
    if (!backendReady || !session) { setVerifiedPhone(undefined); return; }
    let mounted = true;
    fetchVerifiedPhone(session.user.id)
      .then((phone) => { if (mounted) setVerifiedPhone(phone); })
      .catch(() => { if (mounted) setVerifiedPhone(undefined); });
    return () => { mounted = false; };
  }, [backendReady, session]);
  // E-posta onayı gerektiren kayıtlarda, kayıt yeri ilk girişte özel tabloya yazılır.
  useEffect(() => {
    if (!backendReady || !session) return;
    void flushPendingPlace(session.user.id).catch(() => {});
  }, [backendReady, session]);

  // Kayıtsız ziyaretçi sinyali: haritada "kayıtsız ziyaretçi" olarak görünmek için (giriş yapanlar zaten üye olarak sayılır).
  useEffect(() => {
    if (!backendReady || session) return;
    const ping = () => { if (document.visibilityState === 'visible') void pingVisitor().catch(() => {}); };
    ping();
    const timer = window.setInterval(ping, 60_000);
    return () => window.clearInterval(timer);
  }, [backendReady, session]);

  const phoneRequired = Boolean(session) && verifiedPhone === null && new Date(session!.user.created_at) >= PHONE_VERIFICATION_START;

  const toggleList = (id: string, setter: Dispatch<SetStateAction<string[]>>) => setter((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const toggleFavorite = async (id: string) => {
    if (!session) { setShowAuth(true); return; }
    const isSaved = saved.includes(id);
    const result = isSaved ? await supabase.from('user_favorites').delete().eq('listing_key', id).eq('user_id', session.user.id) : await supabase.from('user_favorites').insert({ listing_key: id });
    if (!result.error) setSaved((current) => isSaved ? current.filter((item) => item !== id) : [...current, id]);
  };
  const requireAuth = (action: () => void) => { if (!session) { setShowAuth(true); return; } action(); };
  const startListing = () => { if (session) setShowForm(true); else setShowAuth(true); };
  const refreshUnreadCount = (userId: string) => { void fetchUnreadCount(userId).then(setUnreadCount).catch((cause) => console.error('unread count failed', cause)); };
  const openDMWithUser = (conversationId: string, otherUserName: string) => { setDmInitialConv(conversationId); setDmInitialName(otherUserName); setDmOpen(true); };
  const toggleLike = (id: string) => {
    if (!session) { setShowAuth(true); return; }
    if (!dbListings.some((item) => item.id === id)) { toggleList(id, setLiked); return; }
    const isLiked = liked.includes(id);
    void setListingLiked(id, !isLiked).then(() => {
      setLiked((current) => isLiked ? current.filter((item) => item !== id) : [...current, id]);
      setLikeCounts((current) => ({ ...current, [id]: Math.max(0, (current[id] ?? 0) + (isLiked ? -1 : 1)) }));
    }).catch((cause) => console.error('like update failed', cause));
  };
  const openSellerThread = (listing: Listing) => {
    if (!session) { setShowAuth(true); return; }
    setThread({ listingId: listing.id, listingTitle: listing.title, buyerId: session.user.id });
  };
  const openListing = (item: Listing) => { setSelected(item); if (item.ownerId !== session?.user.id) void incrementListingViews(item.id).catch(() => {}); };
  const openMessages = () => { if (!session) { setShowAuth(true); return; } setDmInitialConv(null); setDmInitialName(null); setDmOpen(true); };
  // Akış kartlarında "3 teklif · En yüksek ..." özeti (tek toplu sorgu, dakikada bir yenilenir).
  useEffect(() => {
    const ids = dbListings.map((item) => item.id);
    if (!ids.length) return;
    let mounted = true;
    const load = () => { void fetchOfferSummaries(ids).then((map) => { if (mounted) setOfferSummaries(map); }).catch(() => {}); };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, [dbListings]);

  const handleAddon = (key: AddonKey) => {
    setAddonsOpen(false);
    switch (key) {
      case 'feed': setActiveTab('feed'); break;
      case 'filter':
      case 'parcel': setActiveTab('feed'); setAdvancedSignal((n) => n + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
      case 'analysis': setActiveTab('ai'); break;
      case 'stores': if (session) setActiveTab('dashboard'); else setShowAuth(true); break;
      case 'chat': setChatSignal((n) => n + 1); break;
      case 'profile': if (session) setActiveTab('profile'); else setShowAuth(true); break;
      case 'tourism': updateFilter('listingMode', 'Turizm & Konaklama'); setActiveTab('feed'); break;
      case 'roommate': updateFilter('listingMode', 'Ev Arkadaşı'); setActiveTab('feed'); break;
      case 'users': setUserSearchOpen(true); break;
      case 'stats': setSiteStatsOpen(true); break;
      case 'municipal': setMunicipalOpen(true); break;
      case 'seeking': if (session) setSeekingMapOpen(true); else setShowAuth(true); break;
      case 'admin': setActiveTab('admin'); break;
      case 'logout': void supabase.auth.signOut(); break;
    }
  };
  const isBrowseTab = activeTab === 'feed' || activeTab === 'map' || activeTab === 'list';
  const updateFilter = (key: keyof ListingFilters, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const shareListingViaDM = (listing: Listing) => {
    if (!session) { setShowAuth(true); return; }
    void supabase.from('listings').update({ share_count: (listing.views ?? 0) + 1 }).eq('id', listing.id).then(() => {});
    setDmInitialConv(null);
    setDmInitialName(null);
    setDmOpen(true);
  };

  return (
    <div className="dark min-h-screen overflow-x-hidden bg-[linear-gradient(180deg,#0b1a3d_0%,#0a1330_42%,#0d0d13_100%)] text-[#f7f7fa]">
      <LightningBar busy={!backendReady} />
      <header className="sticky top-0 z-40 border-b border-[#d6ae68]/15 bg-[#0a1634]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-4 lg:px-10">
          <button onClick={() => setActiveTab('feed')} className="flex items-center gap-2.5" aria-label="EMLAKTAKAZAN ana sayfa">
            <img src="/images/IMG_3723.jpeg" alt="EMLAKTAKAZAN" className="h-11 w-11 rounded-xl object-cover shadow-md ring-1 ring-[#d6ae68]/50" />
            <span className="hidden bg-gradient-to-b from-[#f7d774] to-[#c9972b] bg-clip-text text-[15px] font-extrabold tracking-[.14em] text-transparent min-[380px]:block">EMLAKTAKAZAN</span>
          </button>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {session ? <button onClick={() => setNotificationsOpen(true)} className="relative rounded-full p-2.5 text-[#c2ccc3] transition hover:bg-white/10" aria-label="Bildirimler"><Bell size={20} />{unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f43f68] px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}</button> : <button onClick={() => setShowAuth(true)} className="flex items-center gap-2 rounded-full border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-[#c8d0e6] transition hover:border-[#d6ae68] hover:text-[#f7d774]"><LogIn size={15} />Giriş yap</button>}
            <button onClick={() => setAddonsOpen((open) => !open)} aria-expanded={addonsOpen} aria-label="Eklentiler" className={`flex items-center gap-2 rounded-full border px-3.5 py-2.5 text-xs font-bold transition ${addonsOpen ? 'border-[#f7d774] bg-[#f7d774] text-[#13264f]' : 'border-[#d6ae68]/50 bg-[#d6ae68]/10 text-[#f7d774] hover:bg-[#d6ae68]/20'}`}><LayoutGrid size={16} /><span className="hidden sm:inline">Eklentiler</span></button>
          </div>
        </div>
      </header>
      <AddonsMenu open={addonsOpen} onClose={() => setAddonsOpen(false)} onSelect={handleAddon} signedIn={Boolean(session)} isAdmin={isAdmin} />

      <div className="w-full overflow-x-hidden"><main className="mx-auto max-w-[1440px] px-4 pb-[calc(128px+env(safe-area-inset-bottom))] lg:px-10">
        {/* Filtre yığını her zaman bağlı kalır (seçimler görünümler arasında korunur); yalnızca gizlenir. */}
        <div className={!isBrowseTab || (activeTab === 'map' && mapFullscreen) ? 'hidden' : activeTab === 'map' ? 'pointer-events-none fixed inset-x-0 top-[76px] z-40 px-3 pt-2' : 'pt-4'}>
          {activeTab === 'map' && (
            <div className="pointer-events-auto mx-auto mb-2 flex max-w-[560px] items-center justify-between gap-2">
              <button onClick={() => setMapFiltersOpen((open) => !open)} aria-expanded={mapFiltersOpen} className="flex items-center gap-2 rounded-full border border-[#d6ae68]/40 bg-[#0a1634]/90 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur"><SlidersHorizontal size={15} />{mapFiltersOpen ? 'Filtreleri gizle' : 'Filtreler'}<span className="rounded-full bg-[#f7d774] px-2 py-0.5 text-[10px] font-bold text-[#13264f]">{results.length}</span></button>
              <button onClick={() => setMapFullscreen(true)} className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0a1634]/90 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur transition hover:border-[#d6ae68]"><Maximize2 size={16} />Harita görünümü</button>
            </div>
          )}
          <div className={activeTab === 'map' ? `pointer-events-auto mx-auto max-h-[62dvh] max-w-[560px] overflow-y-auto rounded-3xl ${mapFiltersOpen ? '' : 'hidden'}` : ''}>
            <FilterStack filters={filters} updateFilter={updateFilter} setFilters={setFilters} searchOpen={searchOpen} setSearchOpen={setSearchOpen} allListings={allListings} variant={activeTab === 'map' ? 'floating' : 'page'} advancedSignal={advancedSignal} />
          </div>
        </div>

        {activeTab === 'admin' && isAdmin ? <AdminPanel onClose={() => setActiveTab('feed')} /> : activeTab === 'profile' && session ? <ProfilePage user={session.user} favoriteCount={saved.length} onSignOut={() => { void supabase.auth.signOut(); setActiveTab('feed'); }} onClose={() => setActiveTab('feed')} /> : activeTab === 'ai' ? <AiHub onOpenListing={(listing) => setSelected(listing)} /> : activeTab === 'dashboard' ? <Dashboard onNew={startListing} /> : activeTab === 'map' ? <>
          <section className={`fixed inset-x-0 bottom-[72px] bg-[#0d0d13] ${mapFullscreen ? 'top-0 z-[44]' : 'top-[76px] z-30'}`}><div className="relative h-full overflow-hidden"><Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-[#aaa9b6]">Harita yükleniyor...</div>}><MapExplorer listings={results} onSelect={setSelected} /></Suspense></div></section>
          {mapFullscreen && <button onClick={() => setMapFullscreen(false)} className="fixed right-4 top-4 z-[46] flex items-center gap-2 rounded-full border border-white/10 bg-[#0a1634] px-5 py-3 text-xs font-semibold text-white shadow-xl transition hover:border-[#d6ae68]"><Minimize2 size={16} />Küçült</button>}
        </> : activeTab === 'list' ? <>
          <section className="mx-auto mt-4 max-w-[760px]">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold tracking-tight text-white">Liste görünümü</h2><span className="text-xs text-[#aab4d0]">{results.length} ilan</span></div>
            {results.length === 0 ? <EmptyResults /> : <div className="flex flex-col gap-2.5">{results.map((item) => <ListingRow key={item.id} listing={item} isLiked={liked.includes(item.id)} onLike={() => toggleLike(item.id)} onOpen={() => openListing(item)} />)}</div>}
          </section>
        </> : <>
          <div className="mt-4"><StoryBar onViewStory={(stories, idx) => { setStoryViewerStories(stories); setStoryViewerIndex(idx); }} onCreateStory={() => { if (session) setStoryCreatorOpen(true); else setShowAuth(true); }} /></div>

          <section className="mx-auto mb-5 mt-2 flex max-w-[520px] items-end justify-between gap-3"><div><p className="mb-1 text-xs font-semibold uppercase tracking-[.18em] text-[#f7d774]">Editörün seçimi</p><h2 className="display text-2xl tracking-[-.02em]">Bugünün vitrin ilanları</h2></div><button onClick={() => setActiveTab('map')} className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#c8d0e6] transition hover:border-[#d6ae68]">Tümünü haritada gör <ChevronRight size={15} /></button></section>
          {results.length === 0 && <EmptyResults />}
          <section className="mx-auto flex max-w-[520px] flex-col gap-6">
            {results.filter((item) => item.isFeatured).map((item, index) => <ListingCard key={item.id} offerSummary={offerSummaries.get(item.id)} listing={item} index={index} isLiked={liked.includes(item.id)} isSaved={saved.includes(item.id)} favoriteCount={favoriteCounts[item.id] ?? 0} isSellerOnline={item.ownerId ? onlineUserIds.has(item.ownerId) : false} onLike={() => toggleLike(item.id)} onSave={() => void toggleFavorite(item.id)} onShareDM={() => shareListingViaDM(item)} onOpen={() => openListing(item)} onOpenSeller={() => { const sellerId = item.partnerAgentId ?? item.ownerId; if (sellerId) setViewingProfileId(sellerId); }} />)}
          </section>
          <section className="mx-auto mb-6 mt-12 flex max-w-[520px] items-end justify-between"><div><p className="mb-1 text-xs font-semibold uppercase tracking-[.18em] text-[#f7d774]">Sana özel</p><h2 className="display text-2xl tracking-[-.02em]">Keşfetmeye devam et</h2></div><span className="text-xs text-[#aab4d0]">{results.length} ilan gösteriliyor</span></section>
          <section className="mx-auto flex max-w-[520px] flex-col gap-10">{results.filter((item) => !item.isFeatured).map((item, index) => <ListingCard key={item.id} offerSummary={offerSummaries.get(item.id)} listing={item} index={index} isLiked={liked.includes(item.id)} isSaved={saved.includes(item.id)} favoriteCount={favoriteCounts[item.id] ?? 0} isSellerOnline={item.ownerId ? onlineUserIds.has(item.ownerId) : false} compact onLike={() => toggleLike(item.id)} onSave={() => void toggleFavorite(item.id)} onShareDM={() => shareListingViaDM(item)} onOpen={() => openListing(item)} onOpenSeller={() => { const sellerId = item.partnerAgentId ?? item.ownerId; if (sellerId) setViewingProfileId(sellerId); }} />)}</section>
        </>}
      </main>

      <BottomNav
        activeTab={activeTab}
        signedIn={Boolean(session)}
        avatarUrl={profileAvatarUrl}
        unreadDMCount={unreadDMCount}
        onHome={() => setActiveTab('feed')}
        onViewSwitch={() => setActiveTab(activeTab === 'map' ? 'list' : 'map')}
        onNewListing={startListing}
        onMessages={openMessages}
        onProfile={() => { if (session) setActiveTab('profile'); else setShowAuth(true); }}
      />

      <footer className="border-t border-black/5 px-5 py-8 dark:border-white/10"><div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-5 text-xs text-[#7d877f] sm:flex-row sm:items-center"><div className="flex items-center gap-3"><img src="/images/IMG_3723.jpeg" alt="EMLAKTAKAZAN logosu" className="h-12 w-12 rounded-xl object-cover shadow-md ring-1 ring-[#d6ae68]/40" /><div><p className="font-semibold tracking-[.16em] text-[#526257] dark:text-[#d6ae68]">EMLAKTAKAZAN 2026</p><p className="mt-1 text-[#7d877f]">Güvenle keşfet, doğru yatırım yap.</p></div></div><div className="flex flex-col gap-1 sm:items-end"><p className="flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#d6ae68] text-[10px] font-semibold text-[#d6ae68]">R</span><span>Tüm hakları saklıdır.</span></p><p className="text-[#7d877f]">All rights reserved</p></div></div></footer>
      </div>
      <SupportLine />
      <BackgroundMusic />
      <ChatRooms authorName={authorName} currentUserId={session?.user.id ?? null} onRequireAuth={() => setShowAuth(true)} openSignal={chatSignal} />
      {selected && <ListingDetailPage listing={selected} liked={liked.includes(selected.id)} currentUserId={session?.user.id ?? null} onLike={() => toggleLike(selected.id)} onMessageSeller={selected.ownerId && selected.ownerId !== session?.user.id ? () => openSellerThread(selected) : undefined} onShareDM={() => shareListingViaDM(selected)} onClose={() => setSelected(null)} onOpenSeller={() => { const sellerId = selected.partnerAgentId ?? selected.ownerId; if (sellerId) { setSelected(null); setViewingProfileId(sellerId); } }} />}
      {thread && session && <ListingThread listingId={thread.listingId} listingTitle={thread.listingTitle} buyerId={thread.buyerId} currentUserId={session.user.id} onClose={() => { setThread(null); refreshUnreadCount(session.user.id); }} />}
      {notificationsOpen && session && <NotificationsPanel userId={session.user.id} onOpenPartnerships={() => { setNotificationsOpen(false); setActiveTab('profile'); }} onOpenThread={(target) => { setNotificationsOpen(false); setThread(target); }} onClose={() => { setNotificationsOpen(false); refreshUnreadCount(session.user.id); }} />}
      {phoneRequired && <PhoneVerifyDialog initialPhone={(() => { try { return sessionStorage.getItem(PENDING_PHONE_KEY) ?? ''; } catch { return ''; } })()} onVerified={(phone) => { setVerifiedPhone(phone); try { sessionStorage.removeItem(PENDING_PHONE_KEY); } catch { /* yok say */ } }} onSignOut={() => void supabase.auth.signOut()} />}
      {showForm && <ListingFormPanel onClose={() => setShowForm(false)} />} {showAuth && <AuthDialog initialMode={authMode} onClose={() => { setShowAuth(false); setAuthMode('login'); }} />}
      {dmOpen && <DMInbox onClose={() => { setDmOpen(false); setDmInitialConv(null); setDmInitialName(null); if (session) { getUnreadDMCount().then(setUnreadDMCount).catch(() => {}); } }} initialConversationId={dmInitialConv} initialOtherUserName={dmInitialName} />}
      {userSearchOpen && <UserSearchPanel onSelectUser={(uid) => setViewingProfileId(uid)} onClose={() => setUserSearchOpen(false)} />}
      {siteStatsOpen && <SiteStatsPanel onClose={() => setSiteStatsOpen(false)} onOpenProfile={(id) => { setSiteStatsOpen(false); if (session) setViewingProfileId(id); else setShowAuth(true); }} />}
      {storyCreatorOpen && <StoryCreator onClose={() => setStoryCreatorOpen(false)} onCreated={() => {}} />}
      {storyViewerStories && <StoryViewer stories={storyViewerStories} startIndex={storyViewerIndex} onClose={() => setStoryViewerStories(null)} />}
      {municipalOpen && <MunicipalQueryPanel onClose={() => setMunicipalOpen(false)} />}
      {seekingMapOpen && session && <BuyRequestMapPanel onClose={() => setSeekingMapOpen(false)} onOpenProfile={(id) => { setSeekingMapOpen(false); setViewingProfileId(id); }} />}
      {viewingProfileId && session && <div className="fixed inset-0 z-[58] overflow-y-auto bg-[#0d0d13]"><UserProfilePage userId={viewingProfileId} currentUserId={session.user.id} onClose={() => setViewingProfileId(null)} onOpenDM={openDMWithUser} /></div>}
    </div>
  );
}

function ListingCard({ listing, index, compact = false, isLiked, isSaved, favoriteCount = 0, isSellerOnline = false, isAdmin = false, onLike, onSave, onOpen, onDeactivate, onShareDM, onOpenSeller, offerSummary }: { offerSummary?: OfferSummary; listing: Listing; index: number; compact?: boolean; isLiked: boolean; isSaved: boolean; favoriteCount?: number; isSellerOnline?: boolean; isAdmin?: boolean; onLike: () => void; onSave: () => void; onOpen: () => void; onDeactivate?: (id: string) => void; onShareDM?: () => void; onOpenSeller?: () => void }) {
  const valueRating = computeValueRating(listing);
  return <article className={`group animate-rise ${compact ? '' : 'rounded-2xl bg-white p-2 shadow-[0_12px_32px_rgba(50,65,53,.08)] dark:bg-white/10'}`} style={{ animationDelay: `${index * 80}ms` }}><div className={compact ? 'pb-3' : 'px-2 pt-2 pb-3'}><SellerStrip listing={listing} isOnline={isSellerOnline} onOpenSeller={onOpenSeller} /></div><p className="mt-2 truncate text-xs font-semibold text-[#8f6e44]">{listing.city} / {listing.district} / {listing.neighborhood}</p><div className={`relative overflow-hidden ${compact ? 'rounded-2xl' : 'rounded-xl'}`}><SwipeableGallery images={listing.gallery?.length ? listing.gallery : [listing.image]} alt={listing.title} aspectClass={compact ? 'aspect-[1.25]' : 'aspect-[1.15]'} onOpen={onOpen} priority={index < 3} /><div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col items-start gap-1.5">{listing.listingMode && <span className="rounded-lg bg-gradient-to-b from-[#f7d774] to-[#d6a73a] px-3 py-1 text-[11px] font-extrabold text-[#2b1d00] shadow">{listing.listingMode}</span>}{listing.isFeatured && <span className="rounded-full bg-[#f5e4bd] px-3 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-[#6f5632]">Vitrin</span>}<span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-sm ${listing.sellerType === 'agent' ? 'bg-[#ffb21a] text-[#2b1d00]' : 'bg-[#2f7d5b] text-white'}`}>{listing.sellerType === 'agent' ? 'Emlakçı' : 'Mülk sahibi'}</span></div><div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 pb-3 pt-14"><p className="text-[22px] font-extrabold leading-6 text-white drop-shadow">{formatPrice(listing.price)}</p><p className="mt-0.5 text-[13px] font-medium text-white/90">{[listing.city, listing.district].filter(Boolean).join(' • ')}</p></div>{listing.videoUrl && <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex h-[76px] w-[76px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-white/90 bg-black/15 backdrop-blur-[2px]"><svg width="30" height="30" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z" /></svg></span>}<div className="absolute right-3 top-3 z-20 flex gap-2"><button onClick={onSave} aria-label="Kaydet" className="rounded-full bg-black/25 p-2 text-white backdrop-blur-md transition hover:bg-black/45">{isSaved ? <Bookmark size={16} fill="currentColor" /> : <Bookmark size={16} />}</button><button onClick={onLike} aria-label="Beğen" className="rounded-full bg-black/25 p-2 text-white backdrop-blur-md transition hover:bg-black/45">{isLiked ? <Heart size={16} fill="#f6c6bd" className="text-[#f6c6bd]" /> : <Heart size={16} />}</button></div></div><div className={compact ? 'pt-2' : 'px-2 pt-2'}><ListingValueBadge rating={valueRating} compact={compact} /></div><div className={compact ? 'pt-3' : 'px-2 pt-3'}><ListingCommentsPreview comments={listing.recentComments ?? []} total={listing.comments} onOpen={onOpen} /></div><div className={compact ? 'pt-4' : 'px-2 pb-2 pt-4'}><div className="mb-2 flex items-center justify-between gap-3"><span className="text-xs font-semibold text-[#8f6e44]">{listing.type} · {listing.district}</span><span className="flex items-center gap-1 text-[11px] text-[#89938c]"><Eye size={12} /> {listing.views.toLocaleString('tr-TR')} <span className="mx-1 text-[#555]">·</span> <Bookmark size={11} /> {favoriteCount}</span></div><OfferSummaryRow listing={listing} summary={offerSummary} /><button onClick={onOpen} className="line-clamp-2 text-left text-[17px] font-semibold leading-6 transition hover:text-[#526f59]">{listing.title}</button><div className="mt-3 flex items-center gap-4 text-xs text-[#7b867e]"><span>{listing.area} m²</span><span>{listing.rooms}</span><span>{listing.floor}</span></div>{listing.createdAt && <p className="mt-2 flex items-center gap-1 text-[11px] text-[#89938c]"><Calendar size={11} /> {new Date(listing.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>}<div className="mt-4 flex items-center justify-between border-t border-black/5 pt-3 text-xs text-[#7e8a81] dark:border-white/10"><button onClick={onLike} className="flex items-center gap-1.5 transition hover:text-[#f43f68]"><Heart size={15} fill={isLiked ? 'currentColor' : 'none'} /> Beğen</button><button onClick={onOpen} className="flex items-center gap-1.5 transition hover:text-[#f43f68]"><MessageCircle size={15} /> Yorum</button><button onClick={() => onShareDM?.()} className="flex items-center gap-1.5 transition hover:text-[#f43f68]"><Send size={15} /> Gönder</button></div></div></article>;
}

function Dashboard({ onNew }: { onNew: () => void }) { return <section className="pt-12"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[#ffb21a]">Ofis paneli</p><h1 className="display text-5xl">Hoş geldin, Derya.</h1><p className="mt-3 text-sm text-[#77827a]">Portföyünü yönet, doğru alıcılarla buluş.</p></div><button onClick={onNew} className="flex items-center gap-2 self-start rounded-full bg-[#f43f68] px-5 py-3 text-xs font-semibold text-white"><Plus size={15} /> Yeni ilan oluştur</button></div><div className="mt-10 grid gap-4 sm:grid-cols-3"><Stat label="Aktif ilan" value="24" note="Geçen aya göre +18%" /><Stat label="Toplam görüntülenme" value="48.2K" note="Son 30 gün" /><Stat label="Takipçi" value="1,284" note="Bu hafta +64" /></div><div className="mt-8 rounded-3xl bg-white p-6 shadow-sm dark:bg-white/10"><div className="mb-5 flex justify-between"><h2 className="text-lg font-semibold">Aktif ilanların</h2><span className="text-xs text-[#849087]">Son güncelleme: bugün</span></div>{listings.slice(0, 3).map((listing) => <div key={listing.id} className="flex items-center gap-4 border-t border-black/5 py-4 dark:border-white/10"><img src={listing.image} alt={listing.title} className="h-16 w-20 rounded-xl object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{listing.title}</p><p className="mt-1 text-xs text-[#849087]">{listing.views.toLocaleString('tr-TR')} görüntülenme · {listing.likes} beğeni</p></div><span className="rounded-full bg-[#e8f0e8] px-3 py-1 text-[11px] font-semibold text-[#56725a]">Aktif</span></div>)}</div></section>; }
function Stat({ label, value, note }: { label: string; value: string; note: string }) { return <div className="rounded-2xl bg-white p-5 shadow-sm dark:bg-white/10"><p className="text-xs text-[#849087]">{label}</p><p className="mt-3 text-3xl font-bold">{value}</p><p className="mt-2 text-xs text-[#6b846f]">{note}</p></div>; }

function EmptyResults() {
  return <div className="mx-auto my-8 max-w-[520px] rounded-3xl border border-dashed border-white/15 bg-white/[.04] px-6 py-10 text-center"><p className="text-sm font-semibold text-white">Seçimlerine uygun ilan bulunamadı</p><p className="mt-1.5 text-xs leading-5 text-[#aab4d0]">Konumu genişletmeyi, emlak tipini ya da arayış tipini “Tümü” yapmayı dene.</p></div>;
}
