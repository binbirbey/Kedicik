import { Heart, MapPin } from 'lucide-react';
import type { Listing } from '@/lib/real-estate/types';
import { formatPrice } from '@/lib/real-estate/format-price';

/** Liste görünümü: küçük görsel solda, bilgi ortada, fiyat sağda. */
export function ListingRow({ listing, isLiked, onLike, onOpen }: { listing: Listing; isLiked: boolean; onLike: () => void; onOpen: () => void }) {
  const meta = [listing.type, listing.area ? `${listing.area} m²` : '', listing.rooms].filter(Boolean).join(' · ');
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[.06] p-2.5 transition hover:border-[#d6ae68]/50">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`${listing.title} ilanını aç`}>
        <span className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-xl bg-[#13264f]">
          <img src={listing.image} alt="" loading="lazy" className="h-full w-full object-cover" />
          {listing.listingMode && <span className="absolute left-1 top-1 rounded-md bg-[#f7d774] px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-[#2b1d00]">{listing.listingMode}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-1 block text-[13px] font-semibold text-white">{listing.title}</span>
          <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#aab4d0]"><MapPin size={11} className="shrink-0 text-[#d6ae68]" />{[listing.city, listing.district, listing.neighborhood].filter(Boolean).join(' · ')}</span>
          <span className="mt-0.5 block truncate text-[11px] text-[#8b96b6]">{meta}</span>
        </span>
        <strong className="shrink-0 pl-1 text-right text-[13px] font-bold text-[#f7d774]">{formatPrice(listing.price)}</strong>
      </button>
      <button type="button" onClick={onLike} aria-label="Beğen" aria-pressed={isLiked} className="shrink-0 rounded-full p-2 text-[#aab4d0] transition hover:text-[#f43f68]">
        <Heart size={17} fill={isLiked ? '#f43f68' : 'none'} className={isLiked ? 'text-[#f43f68]' : ''} />
      </button>
    </div>
  );
}
