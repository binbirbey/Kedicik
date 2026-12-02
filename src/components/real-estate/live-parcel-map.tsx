import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, MapPin, Satellite, X } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '@/lib/supabase/client';

interface ReverseParcelInfo {
  adaNo?: string;
  parselNo?: string;
  mahalleAd?: string;
  ilAd?: string;
  ilceAd?: string;
  nitelik?: string;
  alan?: string;
}

interface ReverseResult {
  coordinates: { lat: number; lng: number } | null;
  geometry: string | null;
  parcelInfo: ReverseParcelInfo | null;
  source: string;
  note: string;
}

export interface NearbyListingPin {
  id: string;
  lat: number;
  lng: number;
  title: string;
  price: number;
}

const TURKEY_CENTER: [number, number] = [39.0, 35.5];

const parcelIcon = L.divIcon({
  className: 'parcel-marker',
  html: `<svg width="36" height="36" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg"><circle cx="18" cy="18" r="14" fill="#3b82f6" stroke="#fff" stroke-width="2.5"/><text x="18" y="23" text-anchor="middle" fill="white" font-size="13" font-weight="bold" font-family="sans-serif">P</text></svg>`,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

const listingIcon = L.divIcon({
  className: 'listing-marker',
  html: `<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg"><circle cx="14" cy="14" r="11" fill="#f43f68" stroke="#fff" stroke-width="2"/><text x="14" y="18" text-anchor="middle" fill="white" font-size="11" font-weight="bold" font-family="sans-serif">E</text></svg>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function parsePolygon(geometryStr: string | null): { lat: number; lng: number }[] | null {
  if (!geometryStr) return null;
  try {
    const geom = JSON.parse(geometryStr);
    let rings: number[][][] = [];
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) rings = geom.coordinates;
    else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) rings = geom.coordinates[0] ?? [];
    else return null;
    const ring = rings[0];
    if (!Array.isArray(ring)) return null;
    return ring.map((pt) => ({ lat: Number(pt[1]), lng: Number(pt[0]) })).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  } catch {
    return null;
  }
}

interface LiveParcelMapProps {
  latitude?: number | null;
  longitude?: number | null;
  polygon?: { lat: number; lng: number }[] | null;
  nearbyListings?: NearbyListingPin[];
  showNearby?: boolean;
  onParcelSelected?: (info: { ada: string; parsel: string; nitelik?: string; alan?: string; mahalle?: string; lat: number; lng: number; geometry: string | null }) => void;
  theme?: 'light' | 'dark';
  zoomLevel?: number | null;
}

export function LiveParcelMap({ latitude, longitude, polygon, nearbyListings = [], showNearby = false, onParcelSelected, theme = 'dark', zoomLevel = null }: LiveParcelMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const polygonRef = useRef<L.Polygon | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const listingMarkersRef = useRef<L.Marker[]>([]);
  const [satellite, setSatellite] = useState(false);
  const [reverseBusy, setReverseBusy] = useState(false);
  const [reverseInfo, setReverseInfo] = useState<ReverseParcelInfo | null>(null);
  const [reverseError, setReverseError] = useState('');
  const onParcelSelectedRef = useRef(onParcelSelected);
  const themeRef = useRef(theme);

  useEffect(() => { onParcelSelectedRef.current = onParcelSelected; }, [onParcelSelected]);
  useEffect(() => { themeRef.current = theme; }, [theme]);

  const updateTileLayer = useCallback((sat: boolean) => {
    if (!mapRef.current) return;
    if (tileLayerRef.current) mapRef.current.removeLayer(tileLayerRef.current);
    if (sat) {
      tileLayerRef.current = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: '&copy; Esri, Maxar, Earthstar Geographics',
        maxZoom: 19,
      }).addTo(mapRef.current);
    } else {
      tileLayerRef.current = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap katkıda bulunanları',
        maxZoom: 19,
      }).addTo(mapRef.current);
    }
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const hasPoint = Boolean(latitude && longitude);
    const map = L.map(containerRef.current, {
      center: hasPoint ? [latitude!, longitude!] : TURKEY_CENTER,
      zoom: hasPoint ? 15 : 6,
    });
    mapRef.current = map;
    updateTileLayer(false);

    map.on('click', async (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) markerRef.current.setLatLng([lat, lng]);
      else {
        markerRef.current = L.marker([lat, lng], { icon: parcelIcon }).addTo(map);
      }
      setReverseBusy(true);
      setReverseError('');
      setReverseInfo(null);
      try {
        const { data, error } = await supabase.functions.invoke('parcel-lookup', { body: { mode: 'reverse', lat, lng } });
        if (error || data?.error) { setReverseError('Parsel bilgisi alınamadı.'); return; }
        const result = data as ReverseResult;
        if (result.parcelInfo) {
          setReverseInfo(result.parcelInfo);
          const poly = parsePolygon(result.geometry);
          if (polygonRef.current) { map.removeLayer(polygonRef.current); polygonRef.current = null; }
          if (poly && poly.length > 2) {
            polygonRef.current = L.polygon(poly.map((p) => [p.lat, p.lng]), { color: '#3b82f6', weight: 2, fillColor: '#3b82f6', fillOpacity: 0.15 }).addTo(map);
          }
          onParcelSelectedRef.current?.({
            ada: result.parcelInfo.adaNo ?? '',
            parsel: result.parcelInfo.parselNo ?? '',
            nitelik: result.parcelInfo.nitelik,
            alan: result.parcelInfo.alan,
            mahalle: result.parcelInfo.mahalleAd,
            lat, lng,
            geometry: result.geometry,
          });
        } else {
          setReverseInfo(null);
          onParcelSelectedRef.current?.({ ada: '', parsel: '', lat, lng, geometry: null });
        }
      } catch {
        setReverseError('Sorgu sırasında hata oluştu.');
      } finally {
        setReverseBusy(false);
      }
    });

    return () => { map.remove(); mapRef.current = null; markerRef.current = null; polygonRef.current = null; tileLayerRef.current = null; listingMarkersRef.current = []; };
  }, [updateTileLayer]);

  useEffect(() => {
    if (!mapRef.current || latitude == null || longitude == null) return;
    mapRef.current.invalidateSize();
    const zoom = zoomLevel ?? (mapRef.current.getZoom() < 13 ? 15 : mapRef.current.getZoom());
    mapRef.current.setView([latitude, longitude], zoom);
    if (markerRef.current) markerRef.current.setLatLng([latitude, longitude]);
    else markerRef.current = L.marker([latitude, longitude], { icon: parcelIcon }).addTo(mapRef.current);
  }, [latitude, longitude, zoomLevel]);

  useEffect(() => {
    if (!mapRef.current) return;
    if (polygonRef.current) { mapRef.current.removeLayer(polygonRef.current); polygonRef.current = null; }
    if (polygon && polygon.length > 2) {
      polygonRef.current = L.polygon(polygon.map((p) => [p.lat, p.lng]), { color: '#3b82f6', weight: 2, fillColor: '#3b82f6', fillOpacity: 0.15 }).addTo(mapRef.current);
    }
  }, [polygon]);

  useEffect(() => {
    if (!mapRef.current) return;
    for (const m of listingMarkersRef.current) mapRef.current.removeLayer(m);
    listingMarkersRef.current = [];
    if (!showNearby) return;
    for (const pin of nearbyListings) {
      const m = L.marker([pin.lat, pin.lng], { icon: listingIcon }).addTo(mapRef.current);
      m.bindPopup(`<b>${pin.title}</b><br/>${new Intl.NumberFormat('tr-TR').format(pin.price)} TL`);
      listingMarkersRef.current.push(m);
    }
  }, [nearbyListings, showNearby]);

  useEffect(() => { updateTileLayer(satellite); }, [satellite, updateTileLayer]);

  const dark = themeRef.current === 'dark';
  const panelClass = dark ? 'bg-[#20202c] text-[#c8c6d0]' : 'bg-white text-[#526257]';
  const labelClass = dark ? 'text-[#aaa9b6]' : 'text-[#6a746c]';

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <button
        type="button"
        onClick={() => setSatellite((s) => !s)}
        className={`absolute right-3 top-3 z-[500] flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold shadow-lg transition ${satellite ? 'bg-[#3b82f6] text-white' : panelClass}`}
      >
        <Satellite size={14} /> {satellite ? 'Uydu açık' : 'Uydu'}
      </button>
      {reverseBusy && (
        <div className={`absolute left-3 top-3 z-[500] flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold shadow-lg ${panelClass}`}>
          <LoaderCircle size={14} className="animate-spin" /> Parsel sorgulanıyor...
        </div>
      )}
      {reverseError && (
        <div className={`absolute left-3 top-3 z-[500] rounded-xl px-3 py-2 text-xs font-semibold shadow-lg ${dark ? 'bg-[#3a1a22] text-[#ffb5c5]' : 'bg-[#fce4ec] text-[#b42345]'}`}>
          {reverseError}
        </div>
      )}
      {reverseInfo && (
        <div className={`absolute bottom-3 left-3 z-[500] max-w-[280px] rounded-xl p-3 pr-9 text-xs shadow-lg ${panelClass}`}>
          <button
            type="button"
            onClick={() => setReverseInfo(null)}
            aria-label="Kapat"
            className="absolute right-2 top-2 rounded-full p-1 text-[#777687] transition hover:bg-white/10 hover:text-white"
          >
            <X size={13} />
          </button>
          <p className="mb-1 flex items-center gap-1 font-bold text-[#3b82f6]"><MapPin size={12} /> Parsel bilgisi</p>
          <div className="space-y-0.5">
            {reverseInfo.adaNo && <p><span className={labelClass}>Ada:</span> {reverseInfo.adaNo}</p>}
            {reverseInfo.parselNo && <p><span className={labelClass}>Parsel:</span> {reverseInfo.parselNo}</p>}
            {reverseInfo.mahalleAd && <p><span className={labelClass}>Mahalle:</span> {reverseInfo.mahalleAd}</p>}
            {reverseInfo.nitelik && <p><span className={labelClass}>Nitelik:</span> {reverseInfo.nitelik}</p>}
            {reverseInfo.alan && <p><span className={labelClass}>Alan:</span> {reverseInfo.alan} m²</p>}
          </div>
          <p className="mt-1.5 text-[10px] opacity-60">Haritada başka bir noktaya tıklayarak yeni parsel seçebilirsin.</p>
        </div>
      )}
    </div>
  );
}
