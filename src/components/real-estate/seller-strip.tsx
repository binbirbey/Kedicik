import { MapPin } from 'lucide-react';
import type { Listing } from '@/lib/real-estate/types';

export function SellerStrip({ listing, isOnline, onOpenSeller }: { listing: Listing; isOnline?: boolean; onOpenSeller?: () => void }) {
  const isAgent = listing.sellerType === 'agent';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
      <button onClick={onOpenSeller} className="flex items-center gap-2 text-sm font-semibold text-[#2f7d5b] underline decoration-[#2f7d5b]/40 underline-offset-2 transition hover:decoration-[#2f7d5b] dark:text-[#5be08a] dark:hover:text-white">
        <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#20202c] ring-1 ring-white/15">
          {listing.agent.avatarUrl ? (
            <img src={listing.agent.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
          ) : (
            <span aria-hidden="true" className="text-[10px] font-bold text-[#ffb21a]">{listing.agent.initials}</span>
          )}
          {isOnline && <span aria-label="Çevrimiçi" title="Çevrimiçi" className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#171720] bg-green-500 shadow-[0_0_6px_rgba(34,197,94,.6)]" />}
        </span>
        <span>{listing.agent.name}</span>
      </button>
      <span className={`rounded-full px-2.5 py-1 font-bold ${isAgent ? 'bg-[#ffb21a] text-[#2b1d00]' : 'bg-[#2f7d5b] text-white'}`}>{isAgent ? 'Emlakçı' : 'Mülk sahibi'}</span>
      {isAgent && listing.agent.office && <span className="text-[#68746b] dark:text-[#c2ccc3]">{listing.agent.office}</span>}
      {listing.partnerAgentId && <span className="rounded-full bg-[#ffb21a]/20 px-2.5 py-1 font-bold text-[#8a5f00] dark:text-[#ffd98a]">Ortak ilan</span>}
      {listing.partnerAgentId && listing.coAgent && <span className="text-[#68746b] dark:text-[#c2ccc3]">İlan sahibi: {listing.coAgent.name}{listing.coAgent.office ? ` · ${listing.coAgent.office}` : ''}</span>}
      <span className="flex items-center gap-1 text-[#68746b] dark:text-[#c2ccc3]"><MapPin size={12} />{listing.city} / {listing.district}</span>
      {isAgent && listing.mykNumber && <span className="rounded-lg bg-[#e9efe7] px-2 py-1 font-semibold text-[#334c3a] dark:bg-white/10 dark:text-[#d7e3d8]">MYK No: {listing.mykNumber}</span>}
    </div>
  );
}
