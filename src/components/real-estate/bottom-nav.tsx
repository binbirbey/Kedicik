import { Home, List, Map as MapIcon, MessageCircle, Plus, UserRound } from 'lucide-react';

type Tab = 'feed' | 'map' | 'list' | 'ai' | 'dashboard' | 'profile' | 'admin';

export function BottomNav({ activeTab, signedIn, avatarUrl, unreadDMCount, onHome, onViewSwitch, onNewListing, onMessages, onProfile }: {
  activeTab: Tab;
  signedIn: boolean;
  avatarUrl: string | null;
  unreadDMCount: number;
  onHome: () => void;
  onViewSwitch: () => void;
  onNewListing: () => void;
  onMessages: () => void;
  onProfile: () => void;
}) {
  // Harita görünümündeyken orta-sol tuş liste görünümüne geçirir; diğer yerlerde haritaya götürür.
  const showsListNext = activeTab === 'map';
  const SwitchIcon = showsListNext ? List : MapIcon;
  const itemClass = (active: boolean) => `flex flex-col items-center gap-1 pt-2 text-[11px] font-semibold transition ${active ? 'text-[#0f2a66]' : 'text-[#7c87a3]'}`;

  return (
    <nav aria-label="Ana menü" className="fixed inset-x-0 bottom-0 z-[45] rounded-t-[28px] border-t border-[#d6ae68]/30 bg-[#f4f6fb]/98 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_40px_rgba(5,12,35,.45)] backdrop-blur">
      <div className="mx-auto grid h-[72px] max-w-[560px] grid-cols-5 items-start px-2">
        <button type="button" onClick={onHome} aria-label="Keşfet" aria-current={activeTab === 'feed' ? 'page' : undefined} className={itemClass(activeTab === 'feed')}>
          <Home size={23} fill={activeTab === 'feed' ? 'currentColor' : 'none'} />
          Keşfet
        </button>
        <button type="button" onClick={onViewSwitch} aria-label={showsListNext ? 'Liste görünümüne geç' : 'Harita görünümüne geç'} className={itemClass(activeTab === 'map' || activeTab === 'list')}>
          <SwitchIcon size={23} />
          {showsListNext ? 'Liste' : 'Harita'}
        </button>
        <button type="button" onClick={onNewListing} aria-label="İlan ver" className="flex flex-col items-center text-[11px] font-bold text-[#13264f]">
          <span className="-mt-6 flex h-[58px] w-[58px] items-center justify-center rounded-full border-4 border-[#f4f6fb] bg-gradient-to-b from-[#f7d774] to-[#c9972b] text-[#13264f] shadow-[0_8px_24px_rgba(201,151,43,.55)] transition hover:-translate-y-0.5">
            <Plus size={30} strokeWidth={2.6} />
          </span>
          <span className="mt-1">İlan Ver</span>
        </button>
        <button type="button" onClick={onMessages} aria-label="Mesajlar" className={`relative ${itemClass(false)}`}>
          <span className="relative">
            <MessageCircle size={23} />
            {signedIn && unreadDMCount > 0 && <span className="absolute -right-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#e5304f] px-1 text-[10px] font-bold text-white">{unreadDMCount > 99 ? '99+' : unreadDMCount}</span>}
          </span>
          Mesajlar
        </button>
        <button type="button" onClick={onProfile} aria-label="Profil" aria-current={activeTab === 'profile' ? 'page' : undefined} className={itemClass(activeTab === 'profile')}>
          <span className={`flex h-[26px] w-[26px] items-center justify-center overflow-hidden rounded-full ${avatarUrl ? 'ring-2' : 'bg-[#dfe5f3]'} ${activeTab === 'profile' ? 'ring-[#0f2a66]' : 'ring-[#c9972b]'}`}>
            {signedIn && avatarUrl ? <img src={avatarUrl} alt="Profil fotoğrafın" className="h-full w-full object-cover" /> : <UserRound size={16} />}
          </span>
          Profil
        </button>
      </div>
    </nav>
  );
}
