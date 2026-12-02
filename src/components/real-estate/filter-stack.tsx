import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ChevronDown, ChevronUp, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { FilterLocationPicker } from '@/components/real-estate/filter-location-picker';
import { AddressSection } from '@/components/real-estate/address-section';
import { ProximityFilter, type ProximityMeters } from '@/components/real-estate/proximity-filter';
import { PropertyTypeCarousel, type TypeValue } from '@/components/real-estate/property-type-carousel';
import { ChipRow } from '@/components/real-estate/chip-row';
import { allPropertyTypeOptions, commercialPropertyTypes, GENERAL_COMMERCIAL_TYPE } from '@/lib/real-estate/property-types';
import { ALL_LISTING_MODES } from '@/lib/real-estate/listing-mode';
import { SELLER_SOURCES, SELLER_SOURCE_LABELS, type Listing, type ListingFilters, type SellerSource } from '@/lib/real-estate/types';

const TYPE_ORDER: TypeValue[] = ['Tümü', ...allPropertyTypeOptions];
const MODE_OPTIONS = [{ value: 'Tümü', label: 'Tümü' }, ...ALL_LISTING_MODES.map((mode) => ({ value: mode, label: mode }))];
const SOURCE_OPTIONS = [{ value: 'Tümü', label: 'Tümü' }, ...SELLER_SOURCES.map((src) => ({ value: src, label: SELLER_SOURCE_LABELS[src as SellerSource] }))];

const ADA_PARSEL_PATTERNS = [
  /^\s*(\d{1,6})\s*[\/\-.]\s*(\d{1,6})\s*$/,
  /^\s*ada\s*:?\s*(\d{1,6})\s*[,\s]\s*parsel\s*:?\s*(\d{1,6})\s*$/i,
];

function parseAdaParsel(text: string): { ada: string; parsel: string } | null {
  for (const pattern of ADA_PARSEL_PATTERNS) {
    const match = text.match(pattern);
    if (match) return { ada: match[1], parsel: match[2] };
  }
  return null;
}

/**
 * Ana ekran filtre yığını: arama → il/ilçe/mahalle (+ isteğe bağlı sokak) → emlak tipi ikonları
 * → arayış tipi (satılık/kiralık…) → kimden (sahibinden/emlakçıdan…). Gelişmiş filtreler açılır panelde.
 */
export function FilterStack({ filters, updateFilter, setFilters, searchOpen, setSearchOpen, allListings, variant = 'page', advancedSignal = 0 }: {
  filters: ListingFilters;
  updateFilter: (key: keyof ListingFilters, value: string) => void;
  setFilters: Dispatch<SetStateAction<ListingFilters>>;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  allListings: Listing[];
  /** 'floating': harita üstünde; emlak tipi ve menüler hep görünür, arama/konum açılır. */
  variant?: 'page' | 'floating';
  /** Değer her arttığında gelişmiş filtreler (ada/parsel dahil) açılır. */
  advancedSignal?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const topVisible = variant === 'page' || showTop;
  useEffect(() => { if (advancedSignal > 0) { setExpanded(true); setShowTop(true); } }, [advancedSignal]);
  const [query, setQuery] = useState('');
  const [parsed, setParsed] = useState<{ ada: string; parsel: string } | null>(null);
  const adaFromSearch = useRef(false);
  const blurTimer = useRef<number | null>(null);

  const activeFilterCount = [
    filters.location,
    filters.type !== 'Tümü' ? filters.type : '',
    filters.ada,
    filters.parsel,
    filters.listingMode !== 'Tümü' ? filters.listingMode : '',
    filters.sellerSource !== 'Tümü' ? filters.sellerSource : '',
    filters.proximity ? 'proximity' : '',
  ].filter(Boolean).length;

  function handleSearch(text: string) {
    setQuery(text);
    const match = parseAdaParsel(text);
    setParsed(match);
    if (match) {
      adaFromSearch.current = true;
      setFilters((current) => ({ ...current, search: '', ada: match.ada, parsel: match.parsel }));
      return;
    }
    const clearAda = adaFromSearch.current;
    adaFromSearch.current = false;
    setFilters((current) => ({ ...current, search: text, ...(clearAda ? { ada: '', parsel: '' } : {}) }));
  }

  function clearSearch() {
    handleSearch('');
  }

  function applyQuick(item: string) {
    if (item === 'Villa') updateFilter('type', 'Villa');
    else if (item === 'Yatırımlık') updateFilter('type', 'Arsa');
    else updateFilter('location', item);
    setSearchOpen(false);
  }

  return (
    <section className={`mx-auto w-full max-w-[560px] rounded-3xl border border-[#d6ae68]/20 bg-[#0c1b44]/80 shadow-[0_18px_50px_rgba(2,8,25,.5)] backdrop-blur-md ${variant === 'floating' ? 'p-2.5' : 'p-3.5 sm:p-5'}`}>
      {variant === 'floating' && (
        <button type="button" onClick={() => setShowTop((open) => !open)} aria-expanded={showTop} className="mb-1 flex w-full items-center justify-between rounded-2xl bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#c8d0e6]">
          <span className="flex items-center gap-2"><Search size={14} /> Arama, konum ve gelişmiş filtreler{activeFilterCount > 0 ? ` · ${activeFilterCount} seçili` : ''}</span>
          {showTop ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      )}
      <div className={topVisible ? '' : 'hidden'}>
      {/* Arama */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <MapPin size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#13264f]" />
          <input
            value={query}
            onChange={(event) => handleSearch(event.target.value)}
            onFocus={() => { if (blurTimer.current) window.clearTimeout(blurTimer.current); setSearchOpen(true); }}
            onBlur={() => { blurTimer.current = window.setTimeout(() => setSearchOpen(false), 180); }}
            placeholder="Konum, ilan veya ada parsel ara..."
            aria-label="Konum, ilan veya ada parsel ara"
            className="w-full rounded-2xl border border-transparent bg-white py-3.5 pl-11 pr-20 text-sm text-[#13264f] outline-none placeholder:text-[#7c87a3] focus:border-[#d6ae68]"
          />
          {query && <button type="button" onClick={clearSearch} aria-label="Aramayı temizle" className="absolute right-12 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#7c87a3] hover:text-[#13264f]"><X size={15} /></button>}
          <button type="button" onClick={() => setSearchOpen(false)} aria-label="Ara" className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-gradient-to-b from-[#f7d774] to-[#d6a73a] text-[#13264f]"><Search size={17} /></button>
          {searchOpen && (
            <div className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border border-white/10 bg-[#13264f] p-3 text-sm shadow-2xl">
              <p className="mb-2 text-[11px] font-semibold text-[#aab4d0]">Hızlı filtreler · ada parsel için “1234/5” yazabilirsin</p>
              <div className="flex flex-wrap gap-2">
                {['İstanbul', 'İzmir', 'Villa', 'Yatırımlık'].map((item) => (
                  <button key={item} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyQuick(item)} className="rounded-full bg-white/10 px-3 py-2 text-xs text-white transition hover:bg-white/20">{item}</button>
                ))}
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-label="Gelişmiş filtreler"
          className="relative flex h-[50px] shrink-0 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-[#c8d0e6] transition hover:border-[#d6ae68]/60 hover:text-white"
        >
          <SlidersHorizontal size={17} />
          <span className="hidden sm:inline">Filtreler</span>
          {activeFilterCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#f7d774] px-1 text-[10px] font-bold text-[#13264f]">{activeFilterCount}</span>}
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>
      {parsed && <p className="mt-2 text-[11px] font-semibold text-[#f7d774]">Ada {parsed.ada} · Parsel {parsed.parsel} ile aranıyor</p>}

      {/* İl / ilçe / mahalle (+ isteğe bağlı sokak) */}
      <div className="mt-3">
        <FilterLocationPicker theme="dark" compact onLocationChange={(loc) => updateFilter('location', loc)} />
      </div>

      {expanded && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <AddressSection
            onLocationChange={(parts) => { updateFilter('location', [parts.city, parts.district, parts.neighborhood, parts.street].filter(Boolean).join(' / ')); }}
            onAdaParselChange={(newAda, newParsel) => { setFilters((current) => ({ ...current, ada: newAda, parsel: newParsel })); }}
            title="Adresle filtrele"
            variant="dark"
            nearbyListings={allListings}
          />
          <div className="mt-3">
            <ProximityFilter
              center={filters.proximity ? { lat: filters.proximity.lat, lng: filters.proximity.lng } : null}
              meters={(filters.proximity?.meters as ProximityMeters | null | undefined) ?? null}
              onChange={(value) => setFilters((current) => ({ ...current, proximity: value }))}
            />
          </div>
        </div>
      )}
      </div>

      {/* Emlak tipi: ortadaki seçilir */}
      <div className="mt-2">
        <PropertyTypeCarousel types={TYPE_ORDER} value={filters.type} onChange={(type) => updateFilter('type', type)} />
      </div>

      {/* Satılık / Kiralık … */}
      <div className="mt-1">
        <ChipRow label="Arayış tipi" options={MODE_OPTIONS} value={filters.listingMode} onChange={(value) => updateFilter('listingMode', value)} />
      </div>

      {/* Sahibinden / Emlakçıdan … */}
      <div className="mt-1">
        <ChipRow label="Kimden" options={SOURCE_OPTIONS} value={filters.sellerSource} onChange={(value) => updateFilter('sellerSource', value)} />
      </div>

      {filters.type === GENERAL_COMMERCIAL_TYPE && (
        <div className="mt-3 rounded-2xl border border-[#f7d774]/30 bg-[#f7d774]/5 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[.14em] text-[#f7d774]">Ticari alt türler</p>
          <div className="scrollbar-hide flex gap-2 overflow-x-auto pb-1">
            {commercialPropertyTypes.map((type) => (
              <button key={type} type="button" onClick={() => updateFilter('type', type)} className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-[#13264f]/80 px-3 py-2 text-xs text-white transition hover:border-[#d6ae68]">{type}</button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
