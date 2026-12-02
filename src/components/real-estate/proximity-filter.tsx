import { useMemo, useRef, useState, useEffect } from 'react';
import { LocateFixed, LoaderCircle, X } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { locateMe } from '@/lib/real-estate/my-location';

export const PROXIMITY_OPTIONS = [
  { label: 'Komşu (0-200 m)', meters: 200 },
  { label: 'Çok Yakın (200m-1km)', meters: 1000 },
  { label: 'Yakın (1-2km)', meters: 2000 },
] as const;

export type ProximityMeters = (typeof PROXIMITY_OPTIONS)[number]['meters'];

interface ProximityFilterProps {
  center: { lat: number; lng: number } | null;
  meters: ProximityMeters | null;
  onChange: (value: { lat: number; lng: number; meters: number } | null) => void;
}

const CIRCLE_STYLE = { color: '#f43f68', weight: 2, fillColor: '#f43f68', fillOpacity: 0.12 };

export function ProximityFilter({ center, meters, onChange }: ProximityFilterProps) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [foundNote, setFoundNote] = useState('');
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const selected = center && meters ? { ...center, meters } : null;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: [39.0, 35.5], zoom: 5 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap katkıda bulunanları',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; circleRef.current = null; markerRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (circleRef.current) { map.removeLayer(circleRef.current); circleRef.current = null; }
    if (markerRef.current) { map.removeLayer(markerRef.current); markerRef.current = null; }
    if (!selected) return;
    map.invalidateSize();
    circleRef.current = L.circle([selected.lat, selected.lng], { radius: selected.meters, ...CIRCLE_STYLE }).addTo(map);
    markerRef.current = L.marker([selected.lat, selected.lng]).addTo(map);
    map.fitBounds(circleRef.current.getBounds(), { padding: [24, 24] });
  }, [selected]);

  const chips = useMemo(() => PROXIMITY_OPTIONS.map((option) => (
    <button
      key={option.meters}
      type="button"
      onClick={() => {
        if (!center) { setError('Önce konumunuzu bulun.'); return; }
        onChange({ ...center, meters: option.meters });
      }}
      className={`shrink-0 rounded-full border px-3 py-2 text-xs font-semibold transition ${
        meters === option.meters
          ? 'border-[#f43f68] bg-[#f43f68] text-white'
          : 'border-white/10 bg-[#20202c] text-[#aaa9b6] hover:border-[#f43f68]'
      }`}
    >
      {option.label}
    </button>
  )), [center, meters, onChange]);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#20202c] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setError('');
            setFoundNote('');
            setLocating(true);
            locateMe()
              .then((point) => {
                onChange({ lat: point.lat, lng: point.lng, meters: meters ?? PROXIMITY_OPTIONS[0].meters });
                setFoundNote('Konumunuz bulundu. Aşağıdaki uzaklıklardan birini seçin.');
              })
              .catch(() => setError('Konum alınamadı. Tarayıcıdan konum izni verin.'))
              .finally(() => setLocating(false));
          }}
          disabled={locating}
          className="flex items-center gap-2 rounded-xl bg-[#3b82f6] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#2563eb] disabled:opacity-60"
        >
          {locating ? <LoaderCircle size={14} className="animate-spin" /> : <LocateFixed size={14} />}
          {locating ? 'Bulunuyor...' : 'Konumumu Bul'}
        </button>
        {chips}
        {selected && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-[#aaa9b6] transition hover:bg-white/20 hover:text-white"
          >
            <X size={12} /> Temizle
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-[11px] text-[#ffb5c5]">{error}</p>}
      {foundNote && !selected && <p className="mt-2 text-[11px] text-[#7ee787]">{foundNote}</p>}
      {selected && (
        <>
          <div className="mt-3 h-[260px] overflow-hidden rounded-xl border border-white/10">
            <div ref={containerRef} className="h-full w-full" />
          </div>
          <p className="mt-2 text-[11px] text-[#777687]">
            Konumunuz haritada işaretlendi; seçilen uzaklık için daire çizildi. Yalnızca bu dairenin içindeki ilanlar listelenir.
          </p>
        </>
      )}
    </div>
  );
}
