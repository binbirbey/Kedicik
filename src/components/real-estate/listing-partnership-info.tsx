import { useEffect, useState } from 'react';
import { Handshake } from 'lucide-react';
import { MODEL_LABELS, fetchListingPartnership, type ListingPartnershipInfo } from '@/lib/real-estate/partnerships';

/** İlan detayında: ilan bir emlakçı ortaklığı üzerinden yürütülüyorsa herkese ortaklık bilgisini gösterir (oranlar gizli kalır). */
export function ListingPartnership({ listingId, partnerAgentId }: { listingId: string; partnerAgentId?: string | null }) {
  const [info, setInfo] = useState<ListingPartnershipInfo | null>(null);

  useEffect(() => {
    let mounted = true;
    if (!partnerAgentId || !/^[0-9a-f-]{36}$/i.test(listingId)) { setInfo(null); return; }
    fetchListingPartnership(listingId).then((result) => { if (mounted) setInfo(result); }).catch(() => { if (mounted) setInfo(null); });
    return () => { mounted = false; };
  }, [listingId, partnerAgentId]);

  if (!info) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[#ffb21a]/30 bg-[#ffb21a]/10 px-4 py-3 text-xs text-[#5a4300] dark:text-[#ffd98a]">
      <span className="flex items-center gap-1.5 font-bold"><Handshake size={14} /> Ortak ilan</span>
      <span>{info.senderName}{info.senderOffice ? ` (${info.senderOffice})` : ''} × {info.receiverName}{info.receiverOffice ? ` (${info.receiverOffice})` : ''}</span>
      <span>{MODEL_LABELS[info.model].replace(' %50 - %50', '')}</span>
      {info.serviceFeePercent !== null && <span>Hizmet bedeli %{info.serviceFeePercent}</span>}
      <span className="opacity-80">İlan {info.receiverName} üzerinden yürütülüyor.</span>
    </div>
  );
}
