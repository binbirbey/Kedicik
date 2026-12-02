import { useEffect, useState } from 'react';
import { MapPin, UserRound, Users, X } from 'lucide-react';
import { fetchAllUsers, fetchUserStatsByCity } from '@/lib/real-estate/user-search';
import type { SocialProfile } from '@/lib/real-estate/social';
import { fetchOnlineUserIds, fetchSiteStats, fetchVisitorCount, type SiteStats } from '@/lib/real-estate/presence';
import { fetchMapMembers, fetchOnlineVisitors, type MapMember, type MapVisitor } from '@/lib/real-estate/member-map';
import { SiteMemberMap } from '@/components/real-estate/site-member-map';

interface SiteStatsPanelProps {
  onClose: () => void;
  /** Haritadaki simgeye veya üye satırına dokunulunca profil sayfasını açar. */
  onOpenProfile: (userId: string) => void;
}

function roleLabel(role: string): string {
  return role === 'agent' ? 'Emlakçı' : role === 'owner' ? 'Mülk sahibi' : 'Ziyaretçi';
}

export function SiteStatsPanel({ onClose, onOpenProfile }: SiteStatsPanelProps) {
  const [stats, setStats] = useState<SiteStats>({ totalUsers: 0, onlineUsers: 0 });
  const [visitorCount, setVisitorCount] = useState(0);
  const [members, setMembers] = useState<SocialProfile[]>([]);
  const [cityStats, setCityStats] = useState<Array<{ city: string; user_count: number }>>([]);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [mapMembers, setMapMembers] = useState<MapMember[]>([]);
  const [mapVisitors, setMapVisitors] = useState<MapVisitor[]>([]);
  const [mapLoading, setMapLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([fetchSiteStats(), fetchUserStatsByCity(), fetchOnlineUserIds(), fetchAllUsers(), fetchVisitorCount()])
      .then(([siteStats, cities, ids, users, visitors]) => {
        if (!mounted) return;
        setStats(siteStats);
        setCityStats(cities);
        setOnlineIds(ids);
        setMembers(users);
        setVisitorCount(visitors);
      })
      .catch(() => {})
      .finally(() => { if (mounted) setLoading(false); });
    Promise.all([fetchMapMembers().catch(() => [] as MapMember[]), fetchOnlineVisitors().catch(() => [] as MapVisitor[])])
      .then(([mm, vv]) => { if (mounted) { setMapMembers(mm); setMapVisitors(vv); } })
      .finally(() => { if (mounted) setMapLoading(false); });
    return () => { mounted = false; };
  }, []);

  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center overflow-y-auto bg-[#08080d]/85 px-4 py-16 backdrop-blur-md">
      <div className="relative w-full max-w-3xl rounded-3xl border border-white/10 bg-[#14141d] shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] transition hover:border-[#f43f68] hover:text-white" aria-label="Kapat"><X size={17} /></button>
        <div className="p-6 sm:p-8">
          <div className="mb-6 pr-10"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#ffb21a]">Topluluk</p><h2 className="mt-2 text-2xl font-bold text-white">Üye ve site bilgileri</h2><p className="mt-2 text-sm leading-6 text-[#aaa9b6]">EMLAKTAKAZAN topluluğunun güncel görünümü.</p></div>

          {loading ? <p className="text-sm text-[#aaa9b6]">Yükleniyor...</p> : (
            <>
              <div className="mb-7 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2 text-[#10b981]"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[#10b981]" /><span className="text-xs font-semibold">Çevrimiçi</span></div><p className="mt-2 text-2xl font-bold text-white">{stats.onlineUsers.toLocaleString('tr-TR')}</p></div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2 text-[#ffb21a]"><Users size={14} /><span className="text-xs font-semibold">Kayıtlı üye</span></div><p className="mt-2 text-2xl font-bold text-white">{stats.totalUsers.toLocaleString('tr-TR')}</p></div>
                <div className="rounded-2xl border border-[#22c55e]/25 bg-[#052e16]/45 p-4"><div className="flex items-center gap-2 text-[#86efac]"><span className="h-2 w-2 rounded-full bg-[#4ade80] shadow-[0_0_10px_#4ade80]" /><span className="text-xs font-semibold">Toplam ziyaret</span></div><p className="mt-2 font-mono text-2xl font-bold tracking-wider text-[#bbf7d0]">{visitorCount.toLocaleString('tr-TR')}</p></div>
              </div>

              <div className="mb-7">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[.14em] text-[#ffb21a]">Üye haritası</p>
                {mapLoading ? <p className="text-sm text-[#aaa9b6]">Harita yükleniyor...</p> : <SiteMemberMap members={mapMembers} visitors={mapVisitors} onOpenProfile={onOpenProfile} />}
              </div>

              <div className="mb-7">
                <div className="mb-3 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[.14em] text-[#ffb21a]">Kayıtlı üyeler</p><span className="text-xs text-[#89938c]">{members.length} profil gösteriliyor</span></div>
                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                  {members.map((member) => <button type="button" onClick={() => onOpenProfile(member.id)} key={member.id} className="flex w-full items-center gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-3 text-left transition hover:border-[#d6ae68]/40"><div className="relative shrink-0">{member.avatar_url ? <img src={member.avatar_url} alt={member.display_name} className="h-10 w-10 rounded-full object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#20202c] text-sm font-bold text-[#f43f68]"><UserRound size={17} /></div>}{onlineIds.has(member.id) && <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#14141d] bg-[#22c55e]" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{member.display_name || 'EMLAKTAKAZAN kullanıcısı'}</p><p className="truncate text-xs text-[#89938c]">{member.city || 'Şehir belirtilmemiş'} · {roleLabel(member.role)}</p></div></button>)}
                  {members.length === 0 && <p className="text-sm text-[#89938c]">Henüz kayıtlı üye bulunmuyor.</p>}
                </div>
              </div>

              <p className="mb-3 text-xs font-semibold uppercase tracking-[.14em] text-[#ffb21a]">İllere göre üyeler</p>
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {cityStats.map((city) => <div key={city.city} className="flex items-center justify-between rounded-xl border border-white/5 bg-white/5 px-4 py-2.5"><span className="flex items-center gap-2 text-sm text-[#c2ccc3]"><MapPin size={14} className="text-[#f43f68]" /> {city.city}</span><span className="text-sm font-semibold text-white">{city.user_count.toLocaleString('tr-TR')}</span></div>)}
                {cityStats.length === 0 && <p className="text-sm text-[#89938c]">Henüz şehir istatistiği yok.</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
