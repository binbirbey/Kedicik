import { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin, Search, Tag, Wallet } from 'lucide-react';
import {
  describeScope,
  fetchBuyRequests,
  formatBudget,
  formatDuration,
  formatExpiry,
  type BuyRequest,
} from '@/lib/real-estate/buy-requests';

/** Başka bir üyenin profilinde görünen, salt okunur arayışlar listesi (süresi dolanlar gösterilmez). */
export function ProfileBuyRequests({ userId }: { userId: string }) {
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchBuyRequests(userId)
      .then((rows) => {
        if (!mounted) return;
        const now = Date.now();
        setRequests(rows.filter((row) => new Date(row.expires_at).getTime() > now));
      })
      .catch(() => { if (mounted) setRequests([]); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [userId]);

  return (
    <div className="mt-10">
      <h2 className="mb-5 flex items-center gap-2 text-lg font-bold text-white">
        <Search size={18} className="text-[#f43f68]" /> Arayışları
      </h2>
      {loading ? (
        <p className="text-sm text-[#89938c]">Arayışlar yükleniyor...</p>
      ) : requests.length === 0 ? (
        <p className="text-sm text-[#89938c]">Şu anda aktif bir arayışı bulunmuyor.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {requests.map((req) => (
            <div key={req.id} className="space-y-2 rounded-2xl border border-white/10 bg-[#171720] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-[#f43f68]/15 px-3 py-1 text-xs font-semibold text-[#f43f68]">
                  <Tag size={12} /> {req.listing_mode}
                </span>
                {req.property_type && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">{req.property_type}</span>}
                {req.max_budget > 0 && (
                  <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                    <Wallet size={12} /> {formatBudget(req.max_budget)}
                  </span>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-white">
                <MapPin size={14} className="shrink-0 text-[#ffb21a]" /> {describeScope(req)}
              </p>
              {req.description && <p className="text-xs leading-5 text-[#c2c1cc]">{req.description}</p>}
              <div className="flex flex-wrap gap-3 text-[11px] text-[#777687]">
                <span className="flex items-center gap-1"><Clock size={11} /> {formatDuration(req.target_duration_value, req.target_duration_unit)}</span>
                <span className="flex items-center gap-1"><Calendar size={11} /> Son tarih: {formatExpiry(req.expires_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
