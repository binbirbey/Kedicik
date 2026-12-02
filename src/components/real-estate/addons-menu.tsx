import { useEffect } from 'react';
import { Bed, Filter, Landmark, LayoutGrid, LogOut, MapPin, MessageSquare, Search, Store, TrendingUp, UserRound, Users, X, type LucideIcon } from 'lucide-react';

export type AddonKey = 'feed' | 'filter' | 'analysis' | 'parcel' | 'stores' | 'chat' | 'profile' | 'tourism' | 'roommate' | 'seeking' | 'municipal' | 'users' | 'stats' | 'admin' | 'logout';

interface Item { key: AddonKey; title: string; hint: string; icon: LucideIcon }

const MODULES: Item[] = [
  { key: 'feed', title: 'Instagram Tarzı Akış', hint: 'En güncel ilanlar, keşfet akışında!', icon: LayoutGrid },
  { key: 'filter', title: 'Akıllı Filtreleme', hint: 'Aradığınız evi saniyeler içinde bulun!', icon: Filter },
  { key: 'analysis', title: 'Anlık Fiyat Analizi', hint: 'Piyasa verileriyle doğru değer!', icon: TrendingUp },
  { key: 'parcel', title: 'Ada Parsel Sorgulama', hint: 'Parsel bazında tüm portföyler tek ekranda!', icon: MapPin },
  { key: 'stores', title: 'Emlakçı Mağazaları', hint: 'Kendi mağazanı aç, profesyonelce yönet!', icon: Store },
  { key: 'chat', title: 'Anlık Mesajlaşma ve Sohbet Odaları', hint: 'Tüm kullanıcılarla sürekli bağlantıda kalın!', icon: MessageSquare },
  { key: 'profile', title: 'Kişisel Profil', hint: 'Uzmanlık bölgelerinizi ve arayışlarınızı sergileyin!', icon: UserRound },
  { key: 'tourism', title: 'Turizm & Konaklama', hint: 'Günlük, haftalık, aylık kiralık konaklama seçenekleri!', icon: Bed },
  { key: 'roommate', title: 'Ev Arkadaşı & Oda Paylaşımı', hint: 'Yeni yaşam arkadaşları ve oda paylaşımı!', icon: Users },
  { key: 'municipal', title: 'Belediye Rayiç & İmar Sorgusu', hint: 'İl, ilçe, mahalle, ada, parsel ile resmi sorgular!', icon: Landmark },
  { key: 'seeking', title: 'Arıyorum Haritası', hint: 'Kim nerede ne arıyor, haritada gör!', icon: Search },
];

/** Üst çubuktaki "Eklentiler": tüm modüllere ve eski üst menü düğmelerine tek yerden erişim. */
export function AddonsMenu({ open, onClose, onSelect, signedIn, isAdmin }: {
  open: boolean;
  onClose: () => void;
  onSelect: (key: AddonKey) => void;
  signedIn: boolean;
  isAdmin: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const account: Item[] = [
    { key: 'users', title: 'Kullanıcı ara', hint: 'Üyeleri ve emlakçıları bul', icon: Users },
    { key: 'stats', title: 'Site istatistikleri', hint: 'Üye haritası ve çevrimiçi sayısı', icon: MapPin },
    ...(isAdmin ? [{ key: 'admin' as const, title: 'Admin paneli', hint: 'İlan onayları ve yönetim', icon: Filter }] : []),
    ...(signedIn ? [{ key: 'logout' as const, title: 'Çıkış yap', hint: 'Hesabından güvenle çık', icon: LogOut }] : []),
  ];

  const tile = (item: Item) => {
    const Icon = item.icon;
    return (
      <button
        key={item.key}
        type="button"
        onClick={() => onSelect(item.key)}
        className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-br from-[#13264f]/90 to-[#0a1634]/90 p-3 text-left transition hover:border-[#d6ae68]/70"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#d6ae68]/15 text-[#f7d774] transition group-hover:bg-[#d6ae68]/25"><Icon size={22} /></span>
        <span className="min-w-0">
          <span className="block text-[13px] font-bold leading-4 text-white">{item.title}</span>
          <span className="mt-0.5 block text-[11px] leading-4 text-[#aab4d0]">{item.hint}</span>
        </span>
      </button>
    );
  };

  return (
    <>
      <button type="button" aria-label="Eklentileri kapat" onClick={onClose} className="fixed inset-0 z-[41] cursor-default bg-black/50" />
      <div role="dialog" aria-label="Eklentiler" className="fixed inset-x-3 top-[84px] z-[42] mx-auto max-h-[calc(100dvh-180px)] max-w-[460px] overflow-y-auto rounded-3xl border border-[#d6ae68]/30 bg-[#0a1634]/98 p-3 shadow-[0_24px_70px_rgba(0,0,0,.6)] backdrop-blur-xl sm:left-auto sm:right-6 sm:mx-0 sm:w-[460px]">
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="bg-gradient-to-b from-[#f7d774] to-[#c9972b] bg-clip-text text-sm font-extrabold tracking-wide text-transparent">Eklentiler</p>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-full p-1.5 text-[#aab4d0] hover:bg-white/10 hover:text-white"><X size={17} /></button>
        </div>
        <div className="grid gap-2">{MODULES.map(tile)}</div>
        <p className="mb-2 mt-4 px-1 text-[11px] font-semibold text-[#8b96b6]">Hesap ve araçlar</p>
        <div className="grid gap-2 sm:grid-cols-2">{account.map(tile)}</div>
      </div>
    </>
  );
}
