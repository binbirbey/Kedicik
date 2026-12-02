import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Bath, Bed, Briefcase, Building, Building2, Car, Castle, Dumbbell, Factory, Flower2, Fuel, GraduationCap, Home, Hotel, Key,
  Landmark, LayoutGrid, Map as MapIcon, Mountain, Pickaxe, ShoppingBag, Sprout, Store, Sun, Tent, Users, Utensils, Warehouse,
  Waves, Wheat, Wrench, type LucideIcon,
} from 'lucide-react';
import type { PropertyType } from '@/lib/real-estate/property-types';

export type TypeValue = 'Tümü' | PropertyType;

const TYPE_ICONS: Record<string, LucideIcon> = {
  'Tümü': LayoutGrid,
  'Daire': Building2,
  'Rezidans': Building,
  'Müstakil Ev': Home,
  'Villa': Castle,
  'Çiftlik Evi': Wheat,
  'Köşk & Konak': Landmark,
  'Yalı': Waves,
  'Yalı Dairesi': Waves,
  'Yazlık': Sun,
  'Kooperatif': Users,
  'Bungalow': Tent,
  'Tiny House': Home,
  'Butik Otel': Hotel,
  'Günlük Kiralık': Bed,
  'Arsa': MapIcon,
  'İmarsız': Mountain,
  'Tarla': Wheat,
  'Bağ': Sprout,
  'Bahçe': Flower2,
  'Ticari Gayrimenkul': Store,
  'Ofis': Briefcase,
  'Dükkan': Store,
  'Depo': Warehouse,
  'Fabrika': Factory,
  'Otel': Hotel,
  'Plaza': Building2,
  'İş Hanı': Building,
  'AVM': ShoppingBag,
  'Büro': Briefcase,
  'Showroom': Car,
  'Akaryakıt İstasyonu': Fuel,
  'Restoran': Utensils,
  'Atölye': Wrench,
  'Apartman Dairesi': Building2,
  'Çiftlik': Wheat,
  'Bina': Building,
  'Komple Bina': Building,
  'Devre Mülk': Key,
  'Turistik Tesis': Tent,
  'Garaj & Park Yeri': Car,
  'Hamam, Sauna & Spa': Bath,
  'İmalathane': Factory,
  'İş Hanı Katı & Ofisi': Building,
  'Maden Ocağı': Pickaxe,
  'Okul': GraduationCap,
  'Otopark': Car,
  'Pazar Yeri': ShoppingBag,
  'Plaza Katı & Ofisi': Building2,
  'Rezidans Katı & Ofisi': Building,
  'Spor Tesisi': Dumbbell,
  'Toplantı & Etkinlik Salonu': Users,
};

const ITEM_WIDTH = 84;

/**
 * Yatay kaydırmalı emlak tipi şeridi. Ortadaki öğe seçili olur: kullanıcı elle
 * kaydırıp bırakınca en ortadaki tip seçilir, dokunulan tip de ortaya gelir.
 */
export function PropertyTypeCarousel({ types, value, onChange }: { types: TypeValue[]; value: TypeValue; onChange: (type: TypeValue) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLButtonElement>());
  const settleTimer = useRef<number | null>(null);
  const ignoreScrollUntil = useRef(0);
  const lastEmitted = useRef<string | null>(null);

  const centerOn = useCallback((type: string, smooth: boolean) => {
    const box = scroller.current;
    const el = items.current.get(type);
    if (!box || !el) return;
    ignoreScrollUntil.current = Date.now() + (smooth ? 650 : 120);
    box.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - box.clientWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  useLayoutEffect(() => { centerOn(value, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (lastEmitted.current === value) { lastEmitted.current = null; return; }
    centerOn(value, true);
  }, [value, centerOn]);

  useEffect(() => () => { if (settleTimer.current) window.clearTimeout(settleTimer.current); }, []);

  function handleScroll() {
    if (Date.now() < ignoreScrollUntil.current) return;
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      const box = scroller.current;
      if (!box) return;
      const middle = box.scrollLeft + box.clientWidth / 2;
      let best: TypeValue = value;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const type of types) {
        const el = items.current.get(type);
        if (!el) continue;
        const distance = Math.abs(el.offsetLeft + el.offsetWidth / 2 - middle);
        if (distance < bestDistance) { bestDistance = distance; best = type; }
      }
      if (best !== value) { lastEmitted.current = best; onChange(best); }
    }, 140);
  }

  function nudge(direction: -1 | 1) {
    scroller.current?.scrollBy({ left: direction * ITEM_WIDTH * 3, behavior: 'smooth' });
  }

  const arrow = 'absolute top-[14px] z-10 hidden h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#0a1634]/90 text-white shadow-lg transition hover:scale-105 hover:border-[#d6ae68] md:flex';

  return (
    <div className="relative">
      <button type="button" onClick={() => nudge(-1)} aria-label="Önceki emlak tipleri" className={`${arrow} left-0`}><ChevronLeft size={17} /></button>
      <button type="button" onClick={() => nudge(1)} aria-label="Sonraki emlak tipleri" className={`${arrow} right-0`}><ChevronRight size={17} /></button>
      <div
        ref={scroller}
        onScroll={handleScroll}
        role="listbox"
        aria-label="Emlak tipi"
        className="scrollbar-hide relative flex snap-x snap-mandatory overflow-x-auto pt-2 [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]"
        style={{ paddingLeft: `calc(50% - ${ITEM_WIDTH / 2}px)`, paddingRight: `calc(50% - ${ITEM_WIDTH / 2}px)` }}
      >
        {types.map((type) => {
          const Icon = TYPE_ICONS[type] ?? Home;
          const active = type === value;
          return (
            <button
              key={type}
              type="button"
              role="option"
              aria-selected={active}
              ref={(el) => { if (el) items.current.set(type, el); else items.current.delete(type); }}
              onClick={() => onChange(type)}
              style={{ width: ITEM_WIDTH }}
              className={`group flex shrink-0 snap-center flex-col items-center gap-1.5 rounded-t-2xl border-b-2 px-1 pb-2 pt-2 outline-none transition ${active ? 'border-[#f7d774] bg-gradient-to-b from-transparent to-[#f7d774]/10 text-[#f7d774]' : 'border-transparent text-white/60 hover:border-white/30 hover:bg-white/5 hover:text-white'}`}
            >
              <Icon size={28} strokeWidth={active ? 1.9 : 1.5} className={`transition-transform duration-200 ${active ? 'scale-110' : 'group-hover:scale-105'}`} />
              <span className={`line-clamp-2 h-8 text-center text-[11.5px] leading-4 ${active ? 'font-bold' : 'font-medium'}`}>{type}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
