import { useEffect, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { searchUsers, fetchUserStatsByCity } from '@/lib/real-estate/user-search';
import type { SocialProfile } from '@/lib/real-estate/social';

interface UserSearchPanelProps {
  onSelectUser: (userId: string) => void;
  onClose: () => void;
}

export function UserSearchPanel({ onSelectUser, onClose }: UserSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SocialProfile[]>([]);
  const [cityStats, setCityStats] = useState<Array<{ city: string; user_count: number }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchUserStatsByCity().then(setCityStats).catch(() => {});
  }, []);

  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    setLoading(true);
    const timer = setTimeout(() => {
      searchUsers(query).then((r) => setResults(r)).catch(() => setResults([])).finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const totalUsers = cityStats.reduce((sum, s) => sum + s.user_count, 0);

  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center bg-[#08080d]/85 pt-20 backdrop-blur-md">
      <div className="relative w-full max-w-2xl rounded-3xl border border-white/10 bg-[#14141d] shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] transition hover:border-[#f43f68] hover:text-white"><X size={17} /></button>
        <div className="p-6">
          <h2 className="mb-1 text-lg font-bold text-white">Kullanici Ara</h2>
          <p className="mb-4 text-xs text-[#aaa9b6]">Toplam {totalUsers.toLocaleString('tr-TR')} uye</p>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#20202c] px-4 py-3.5">
            <Search size={20} className="text-[#ffb21a]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
              placeholder="Kullanici adi ara..."
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[#6f6e7b]"
            />
          </div>

          {cityStats.length > 0 && !query && (
            <div className="mt-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[.14em] text-[#ffb21a]">Uye istatistikleri</p>
              <div className="space-y-2">
                {cityStats.slice(0, 10).map((s) => (
                  <div key={s.city} className="flex items-center justify-between rounded-xl border border-white/5 bg-white/5 px-4 py-2.5">
                    <span className="flex items-center gap-2 text-sm text-[#c2ccc3]"><MapPin size={14} className="text-[#f43f68]" /> {s.city}</span>
                    <span className="text-sm font-semibold text-white">{s.user_count.toLocaleString('tr-TR')} uye</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loading && <p className="mt-5 text-sm text-[#aaa9b6]">Araniyor...</p>}

          {!loading && results.length > 0 && (
            <div className="mt-5 space-y-2">
              {results.map((u) => (
                <button key={u.id} onClick={() => { onSelectUser(u.id); onClose(); }} className="flex w-full items-center gap-3 rounded-xl border border-white/5 bg-white/5 p-3 text-left transition hover:border-[#f43f68]/30 hover:bg-white/10">
                  {u.avatar_url ? <img src={u.avatar_url} alt={u.display_name} className="h-11 w-11 rounded-full object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#20202c] text-sm font-bold text-[#f43f68]">{u.display_name.slice(0, 2).toUpperCase()}</div>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{u.display_name}</p>
                    <p className="truncate text-xs text-[#89938c]">{u.city ?? 'Sehir belirtilmemis'} {u.role === 'agent' && u.office_brand ? `· ${u.office_brand}` : ''}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {!loading && query && results.length === 0 && (
            <p className="mt-5 text-center text-sm text-[#89938c]">Sonuc bulunamadi.</p>
          )}
        </div>
      </div>
    </div>
  );
}


