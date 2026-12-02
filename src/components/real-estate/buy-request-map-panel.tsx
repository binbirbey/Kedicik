import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { fetchSeekerMap, type SeekerMapData } from '@/lib/real-estate/buy-request-map';
import { formatBudget, describeScope } from '@/lib/real-estate/buy-requests';
import { BuyRequestMap } from '@/components/real-estate/buy-request-map';

/** "Arıyorum Haritası": kim, nerede, ne arıyor. Arayış sahibinin simgesi arayışın yerinde, açıklamasıyla görünür. */
export function BuyRequestMapPanel({ onClose, onOpenProfile }: { onClose: () => void; onOpenProfile: (userId: string) => void }) {
  const [data, setData] = useState<SeekerMapData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchSeekerMap()
      .then((result) => { if (mounted) setData(result); })
      .catch(() => { if (mounted) setFailed(true); });
    return () => { mounted = false; };
  }, []);

  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center overflow-y-auto bg-[#08080d]/85 px-4 py-16 backdrop-blur-md">
      <div className="relative w-full max-w-3xl rounded-3xl border border-white/10 bg-[#14141d] shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] transition hover:border-[#f43f68] hover:text-white" aria-label="Kapat"><X size={16} /></button>
        <div className="p-6 sm:p-8">
          <div className="mb-6 pr-10">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#ffb21a]">Arıyorum</p>
            <h2 className="mt-2 text-2xl font-bold text-white">Arayış haritası</h2>
            <p className="mt-1 text-xs text-[#aaa9b6]">Kimin nerede ne aradığını haritadan gör.</p>
          </div>
          {failed ? <p className="rounded-2xl bg-[#20202c] p-4 text-sm text-[#ffb5c5]">Arayışlar yüklenemedi. Biraz sonra tekrar deneyin.</p>
            : !data ? <p className="text-sm text-[#aaa9b6]">Harita yükleniyor...</p>
            : data.points.length === 0 && data.unplaced.length === 0 ? <p className="rounded-2xl bg-[#20202c] p-4 text-sm text-[#aaa9b6]">Şu anda aktif bir arayış yok. Profilinden arayış ekleyerek ilk sen ol.</p>
            : (
              <>
                <BuyRequestMap data={data} onOpenProfile={onOpenProfile} />
                {data.unplaced.length > 0 && (
                  <details className="mt-6 text-sm text-white">
                    <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[.14em] text-[#ffb21a]">Belirli yer içermeyen arayışlar ({data.unplaced.length})</summary>
                    <ul className="mt-3 space-y-2">
                      {data.unplaced.map(({ request, seeker }) => (
                        <li key={request.id}>
                          <button type="button" onClick={() => onOpenProfile(seeker.id)} className="w-full rounded-xl border border-white/5 bg-white/5 p-3 text-left transition hover:border-white/20">
                            <span className="block text-sm font-semibold">{seeker.displayName} · {request.listing_mode}{request.property_type ? ` · ${request.property_type}` : ''}</span>
                            <span className="block text-xs text-[#aaa9b6]">{describeScope(request)}{request.max_budget > 0 ? ` · ${formatBudget(request.max_budget)}` : ''}</span>
                            {request.description && <span className="mt-1 block text-xs">{request.description}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
        </div>
      </div>
    </div>
  );
}
