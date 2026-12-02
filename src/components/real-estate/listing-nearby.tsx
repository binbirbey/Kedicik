import { useEffect, useState } from 'react';
import { GraduationCap, HeartPulse, Landmark, Loader2, MapPin, Plane, ShoppingBag, TrainFront, Waves, type LucideIcon } from 'lucide-react';
import { fetchNearby, formatKm, type NearbyItem, type NearbyResult } from '@/lib/real-estate/nearby';

const ICONS: Record<string, LucideIcon> = {
  center: Landmark, beach: Waves, hospital: HeartPulse, school: GraduationCap, mall: ShoppingBag,
  university: GraduationCap, rail: TrainFront, airport: Plane,
};

function Row({ item, approximate }: { item: NearbyItem; approximate: boolean }) {
  const Icon = ICONS[item.key] ?? MapPin;
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 dark:bg-white/10">
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e9efe7] text-[#405847] dark:bg-white/10 dark:text-[#d7e3d8]"><Icon size={16} /></span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold">{item.label}</span>
          {item.name && <span className="block truncate text-[11px] opacity-60">{item.name}</span>}
        </span>
      </span>
      <strong className="shrink-0 text-sm">{formatKm(item.km, approximate)}</strong>
    </li>
  );
}

/** İlanın altında: şehir merkezi, plaj, hastane, okul ve AVM'ye km cinsinden mesafe. */
export function ListingNearby({ lat, lng, approximate }: { lat: number; lng: number; approximate: boolean }) {
  const [data, setData] = useState<NearbyResult | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let mounted = true;
    setState('loading');
    fetchNearby(lat, lng)
      .then((result) => { if (mounted) { setData(result); setState('ready'); } })
      .catch(() => { if (mounted) setState('error'); });
    return () => { mounted = false; };
  }, [lat, lng]);

  if (state === 'error') return null;
  return (
    <section className="mt-6 rounded-2xl border border-[#dfe6dc] bg-[#f0f5ef] p-4 dark:border-white/10 dark:bg-white/5" aria-label="Çevre ve mesafeler">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><MapPin size={16} /> Çevre ve mesafeler</p>
      {state === 'loading' || !data ? (
        <p className="flex items-center gap-2 text-xs opacity-70"><Loader2 size={14} className="animate-spin" /> Haritadan mesafeler ölçülüyor...</p>
      ) : data.main.length === 0 ? (
        <p className="text-xs opacity-70">Bu konumun çevresinde ölçülebilir bir yer bulunamadı.</p>
      ) : (
        <>
          <ul className="grid gap-2 sm:grid-cols-2">{data.main.map((item) => <Row key={item.key} item={item} approximate={approximate} />)}</ul>
          {data.extra.length > 0 && (
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer font-semibold">Diğer yerler</summary>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">{data.extra.map((item) => <Row key={item.key} item={item} approximate={approximate} />)}</ul>
            </details>
          )}
          <p className="mt-3 text-[11px] leading-4 opacity-60">
            Mesafeler harita üzerinde kuş uçuşu ölçülmüştür, yol mesafesi değildir. Veri: OpenStreetMap.
            {approximate ? ' İlan sahibi tam konumu gizlediği için değerler yaklaşıktır.' : ''}
          </p>
        </>
      )}
    </section>
  );
}
