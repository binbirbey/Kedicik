import { Suspense, lazy, useEffect, useState } from 'react';
import { AlertTriangle, Crosshair, LoaderCircle, MapPin, MapPinned, Search } from 'lucide-react';
import { LocationPicker } from '@/components/real-estate/location-picker';
import { AdaParselPicker } from '@/components/real-estate/ada-parsel-picker';
import { locateMe } from '@/lib/real-estate/my-location';
import { supabase } from '@/lib/supabase/client';
import { parsePolygon, type ParcelPoint } from '@/lib/real-estate/parcel-geometry';
import type { Listing } from '@/lib/real-estate/types';

const LiveParcelMap = lazy(() => import('@/components/real-estate/live-parcel-map').then((m) => ({ default: m.LiveParcelMap })));

interface ParcelResult {
  coordinates: { lat: number; lng: number } | null;
  displayName: string;
  city: string;
  district: string;
  neighborhood: string | null;
  ada: string | null;
  parsel: string | null;
  geometry: string | null;
  source: string;
  note: string;
}

type LocationParts = { city: string; district: string; neighborhood: string; street?: string; streetNo?: string };

interface AddressParcelResponse {
  coordinates: { lat: number; lng: number } | null;
  geometry: string | null;
  parcelInfo: { adaNo?: string; parselNo?: string; mahalleAd?: string; nitelik?: string; alan?: string } | null;
  source: string;
  precision: 'kapi' | 'sokak' | 'mahalle' | null;
  mahalleMatch: boolean | null;
  geocoder?: 'google' | 'osm';
  candidates?: ParcelCandidate[];
  displayName?: string;
  note: string;
}

interface ParcelCandidate {
  adaNo: string;
  parselNo: string;
  mahalleAd?: string;
  nitelik?: string;
  alan?: string;
  geometry: string | null;
  coordinates: { lat: number; lng: number };
  distanceM: number;
  atPoint: boolean;
}

const normalizeTr = (value: string) => value.trim().toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ mah\.?$/, '');

type ParcelCard = {
  ada: string;
  parsel: string;
  mahalle?: string;
  nitelik?: string;
  alan?: string;
  origin: 'adres' | 'harita' | 'gps';
  precision?: 'kapi' | 'sokak' | 'mahalle' | null;
  mismatch?: boolean;
  note?: string;
  geocoder?: 'google' | 'osm';
};

const originLabel: Record<ParcelCard['origin'], string> = { adres: 'Adres sorgusu', harita: 'Haritadan seçim', gps: 'GPS konumu' };
const precisionLabel: Record<'kapi' | 'sokak' | 'mahalle', string> = { kapi: 'Kapı no eşleşti', sokak: 'Sokak bazında yaklaşık', mahalle: 'Mahalle bazında yaklaşık' };

export function AddressSection({
  initialCity,
  initialDistrict,
  initialNeighborhood,
  initialAda,
  initialParsel,
  initialStreet,
  onLocationChange,
  onAdaParselChange,
  onCoordinatesFound,
  onParcelGeometryChange,
  onParcelVerified,
  title = 'Adres ve konum',
  variant = 'light',
  nearbyListings,
}: {
  initialCity?: string;
  initialDistrict?: string;
  initialNeighborhood?: string;
  initialAda?: string;
  initialParsel?: string;
  initialStreet?: string;
  onLocationChange: (parts: LocationParts) => void;
  onAdaParselChange?: (ada: string, parsel: string) => void;
  onCoordinatesFound?: (lat: number, lng: number, source: string) => void;
  onParcelGeometryChange?: (geometry: string | null) => void;
  onParcelVerified?: (info: { alan?: string; nitelik?: string }) => void;
  title?: string;
  variant?: 'light' | 'dark';
  nearbyListings?: Listing[];
}) {
  const [ada, setAda] = useState(initialAda ?? '');
  const [parsel, setParsel] = useState(initialParsel ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState(false);
  const [foundSource, setFoundSource] = useState('');
  const [mapCoords, setMapCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [mapLabel, setMapLabel] = useState('');
  const [polygon, setPolygon] = useState<ParcelPoint[] | null>(null);
  const [showNearby, setShowNearby] = useState(false);
  const [parcelCard, setParcelCard] = useState<ParcelCard | null>(null);
  const [candidates, setCandidates] = useState<ParcelCandidate[]>([]);
  const [parts, setParts] = useState<LocationParts>({
    city: initialCity ?? '',
    district: initialDistrict ?? '',
    neighborhood: initialNeighborhood ?? '',
    street: initialStreet ?? '',
  });

  const dark = variant === 'dark';
  const cardClass = dark
    ? 'rounded-2xl border border-white/10 bg-white/5 p-4'
    : 'rounded-2xl border border-black/10 bg-[#f0f5ef] p-4';
  const labelClass = dark ? 'text-[#aaa9b6]' : 'text-[#6a746c]';
  const headerClass = dark ? 'text-[#c8c6d0]' : 'text-[#526257]';
  const dividerClass = dark ? 'border-white/10' : 'border-black/5';
  const successClass = dark ? 'text-[#7ee787]' : 'text-[#2f7d5b]';
  const errorClass = dark ? 'text-[#ffb5c5]' : 'text-[#b42345]';
  const toggleBtnClass = dark
    ? 'border-white/10 bg-[#20202c] text-[#aaa9b6] hover:border-[#f43f68] hover:text-white'
    : 'border-black/10 bg-white text-[#6a746c] hover:border-[#f43f68] hover:text-[#f43f68]';

  function handleLocation(newParts: LocationParts) {
    setParts(newParts);
    setAda('');
    setParsel('');
    setParcelCard(null);
    setCandidates([]);
    onLocationChange(newParts);
    onAdaParselChange?.('', '');
  }

  function handleGeocode(coords: { lat: number; lng: number } | null, geoParts: LocationParts) {
    if (coords) {
      setMapCoords(coords);
      setMapLabel([geoParts.neighborhood, geoParts.district, geoParts.city].filter(Boolean).join(' · '));
      setFound(true);
      setFoundSource('OpenStreetMap');
      onCoordinatesFound?.(coords.lat, coords.lng, 'OpenStreetMap');
      setPolygon(null);
      onParcelGeometryChange?.(null);
    }
  }

  function handleParcelSelected(info: { ada: string; parsel: string; nitelik?: string; alan?: string; mahalle?: string; lat: number; lng: number; geometry: string | null }) {
    setMapCoords({ lat: info.lat, lng: info.lng });
    if (info.ada) setAda(info.ada);
    if (info.parsel) setParsel(info.parsel);
    onAdaParselChange?.(info.ada, info.parsel);
    if (info.nitelik || info.alan) onParcelVerified?.({ alan: info.alan, nitelik: info.nitelik });
    const ring = parsePolygon(info.geometry);
    setPolygon(ring);
    onParcelGeometryChange?.(ring ? info.geometry : null);
    onCoordinatesFound?.(info.lat, info.lng, 'TKGM');
    setParcelCard(info.ada && info.parsel ? { ada: info.ada, parsel: info.parsel, mahalle: info.mahalle, nitelik: info.nitelik, alan: info.alan, origin: 'harita' } : null);
    setFound(true);
    setFoundSource('TKGM');
    const labelParts = [info.mahalle, parts.district, parts.city, info.ada && info.parsel ? `Ada ${info.ada} · Parsel ${info.parsel}` : ''].filter(Boolean);
    setMapLabel(labelParts.join(' · '));
  }

  function handleAdaChange(value: string) {
    setAda(value);
    setParcelCard(null);
    setCandidates([]);
    setPolygon(null);
    setFound(false);
    onAdaParselChange?.(value, parsel);
  }

  function handleParselChange(value: string) {
    setParsel(value);
    setParcelCard(null);
    setCandidates([]);
    setPolygon(null);
    setFound(false);
    onAdaParselChange?.(ada, value);
  }

  async function handleLocateMe() {
    setBusy(true);
    setError('');
    try {
      const point = await locateMe();
      setMapCoords({ lat: point.lat, lng: point.lng });
      const labelParts = [point.mahalle, parts.district, parts.city, point.ada && point.parsel ? `Ada ${point.ada} · Parsel ${point.parsel}` : ''].filter(Boolean);
      setMapLabel(labelParts.join(' · ') || 'GPS konumunuz');
      if (point.ada) setAda(point.ada);
      if (point.parsel) setParsel(point.parsel);
      if (point.ada && point.parsel) onAdaParselChange?.(point.ada, point.parsel);
      setParcelCard(point.ada && point.parsel ? { ada: point.ada, parsel: point.parsel, mahalle: point.mahalle, nitelik: point.nitelik, alan: point.alan, origin: 'gps' } : null);
      if (point.nitelik || point.alan) onParcelVerified?.({ alan: point.alan, nitelik: point.nitelik });
      onCoordinatesFound?.(point.lat, point.lng, 'GPS');
      setPolygon(null);
      onParcelGeometryChange?.(null);
      setFound(true);
      setFoundSource('GPS');
    } catch {
      if (parts.city && parts.district) {
        await searchParcel();
        return;
      }
      setError('GPS konumu alınamadı. Konum iznini verin ya da il ve ilçe seçip Adresi Bul ile deneyin.');
    } finally {
      setBusy(false);
    }
  }

  function selectCandidate(candidate: ParcelCandidate) {
    setAda(candidate.adaNo);
    setParsel(candidate.parselNo);
    onAdaParselChange?.(candidate.adaNo, candidate.parselNo);
    setMapCoords({ lat: candidate.coordinates.lat, lng: candidate.coordinates.lng });
    const ring = parsePolygon(candidate.geometry);
    setPolygon(ring);
    onParcelGeometryChange?.(ring ? candidate.geometry : null);
    setParcelCard((current) => ({
      ada: candidate.adaNo,
      parsel: candidate.parselNo,
      mahalle: candidate.mahalleAd,
      nitelik: candidate.nitelik,
      alan: candidate.alan,
      origin: 'adres',
      precision: current?.precision,
      geocoder: current?.geocoder,
      mismatch: Boolean(parts.neighborhood && candidate.mahalleAd && normalizeTr(candidate.mahalleAd) !== normalizeTr(parts.neighborhood)),
      note: 'Listeden seçtiğiniz parsel gösteriliyor.',
    }));
    const addressLabel = [parts.street, parts.streetNo && `No ${parts.streetNo}`].filter(Boolean).join(' ');
    setMapLabel([addressLabel, candidate.mahalleAd || parts.neighborhood, parts.district, parts.city, `Ada ${candidate.adaNo} · Parsel ${candidate.parselNo}`].filter(Boolean).join(' · '));
  }

  async function searchByAddress() {
    setBusy(true);
    setError('');
    setFound(false);
    setFoundSource('');
    setParcelCard(null);
    setCandidates([]);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('parcel-lookup', {
        body: {
          mode: 'addressToParcel',
          city: parts.city,
          district: parts.district,
          neighborhood: parts.neighborhood || undefined,
          street: parts.street,
          streetNo: parts.streetNo || undefined,
        },
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      const result = data as AddressParcelResponse;
      if (!result.coordinates) {
        setError(result.note || 'Bu adres için konum bulunamadı.');
        return;
      }
      setMapCoords({ lat: result.coordinates.lat, lng: result.coordinates.lng });
      onCoordinatesFound?.(result.coordinates.lat, result.coordinates.lng, result.source || 'OpenStreetMap');
      const ring = parsePolygon(result.geometry);
      setPolygon(ring);
      onParcelGeometryChange?.(ring ? result.geometry : null);
      setFound(true);
      setFoundSource(result.source || 'OpenStreetMap');
      const info = result.parcelInfo;
      setCandidates(result.candidates ?? []);
      if (info?.adaNo && info?.parselNo) {
        setAda(info.adaNo);
        setParsel(info.parselNo);
        onAdaParselChange?.(info.adaNo, info.parselNo);
        setParcelCard({
          ada: info.adaNo, parsel: info.parselNo, mahalle: info.mahalleAd, nitelik: info.nitelik, alan: info.alan,
          origin: 'adres', precision: result.precision, mismatch: result.mahalleMatch === false, note: result.note, geocoder: result.geocoder,
        });
        const addressLabel = [parts.street, parts.streetNo && `No ${parts.streetNo}`].filter(Boolean).join(' ');
        setMapLabel([addressLabel, info.mahalleAd || parts.neighborhood, parts.district, parts.city, `Ada ${info.adaNo} · Parsel ${info.parselNo}`].filter(Boolean).join(' · '));
      } else {
        setMapLabel([parts.street, parts.streetNo && `No ${parts.streetNo}`, parts.neighborhood, parts.district, parts.city].filter(Boolean).join(' · '));
        setError(result.note || 'Bu adres için TKGM parsel kaydı bulunamadı. Haritada binaya dokunarak parseli seçin.');
      }
    } catch {
      setError('Adres sorgusu tamamlanamadı. Bilgileri kontrol edip tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  async function searchParcel() {
    if (!parts.city || !parts.district) {
      setError("İl ve ilçe seçin. Ada/parsel girerseniz konum TKGM'den bulunur.");
      return;
    }
    if (parts.street && !(ada && parsel)) {
      await searchByAddress();
      return;
    }
    setBusy(true);
    setError('');
    setFound(false);
    setFoundSource('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('parcel-lookup', {
        body: {
          city: parts.city,
          district: parts.district,
          neighborhood: parts.neighborhood || undefined,
          street: parts.street || undefined,
          ada: ada || undefined,
          parsel: parsel || undefined,
        },
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      const result = data as ParcelResult;
      if (result.coordinates) {
        setFound(true);
        setFoundSource(result.source || 'OpenStreetMap');
        onCoordinatesFound?.(result.coordinates.lat, result.coordinates.lng, result.source || 'OpenStreetMap');
        const labelParts = [
          result.neighborhood || parts.neighborhood,
          parts.district,
          parts.city,
          result.ada && result.parsel ? `Ada ${result.ada} · Parsel ${result.parsel}` : '',
        ].filter(Boolean);
        setMapLabel(labelParts.join(' · '));
        setMapCoords({ lat: result.coordinates.lat, lng: result.coordinates.lng });
        const ring = parsePolygon(result.geometry);
        setPolygon(ring);
        onParcelGeometryChange?.(ring ? result.geometry : null);
      } else {
        setError('Bu bilgiler için konum bulunamadı. İl ve ilçe bilgisini kontrol edin.');
      }
    } catch {
      setError('Konum sorgusu tamamlanamadı. Bilgileri kontrol edip tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  const nearbyPins = showNearby && nearbyListings
    ? nearbyListings
        .filter((l) => l.coordinates && l.city === parts.city)
        .map((l) => ({ id: l.id, lat: l.coordinates!.lat, lng: l.coordinates!.lng, title: l.title, price: l.price }))
    : [];

  const zoomLevel = parts.street ? 17 : parts.neighborhood ? 15 : parts.district ? 12 : parts.city ? 10 : null;

  return (
    <div className={cardClass}>
      <div className={`mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] ${headerClass}`}>
        <MapPin size={14} /> {title}
      </div>

      <LocationPicker onChange={() => {}} onPartsChange={handleLocation} onCoordinatesChange={handleGeocode} initialStreet={initialStreet} theme={variant} />

      <div className={`mt-3 border-t ${dividerClass} pt-3`}>
        <p className={`mb-2 text-[11px] font-semibold ${labelClass}`}>Ada / Parsel ile konumu otomatik işaretle <span className="opacity-60">(isteğe bağlı)</span></p>
        <AdaParselPicker
          city={parts.city}
          district={parts.district}
          neighborhood={parts.neighborhood}
          ada={ada}
          parsel={parsel}
          onAdaChange={handleAdaChange}
          onParselChange={handleParselChange}
          onVerified={onParcelVerified}
          theme={variant}
        />
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-black/10 dark:border-white/10">
        <div className="h-[300px] w-full">
          <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-[#849087]">Harita yükleniyor...</div>}>
            <LiveParcelMap
              latitude={mapCoords?.lat ?? null}
              longitude={mapCoords?.lng ?? null}
              polygon={polygon}
              nearbyListings={nearbyPins}
              showNearby={showNearby}
              onParcelSelected={handleParcelSelected}
              theme={variant}
              zoomLevel={zoomLevel}
            />
          </Suspense>
        </div>
        {mapLabel && (
          <div className={`flex items-center gap-2 px-3 py-2 text-[11px] font-semibold ${dark ? 'bg-white/5 text-[#c8c6d0]' : 'bg-[#eef3ed] text-[#526257]'}`}>
            <MapPin size={12} className="shrink-0 text-[#3b82f6]" />
            <span className="truncate">{mapLabel}</span>
            {foundSource === 'TKGM' && <span className="ml-auto shrink-0 rounded-full bg-[#3b82f6]/15 px-2 py-0.5 text-[9px] font-bold text-[#3b82f6]">TKGM</span>}
          </div>
        )}
        {!mapLabel && (
          <div className={`flex items-center gap-2 px-3 py-2 text-[11px] ${dark ? 'bg-white/5 text-[#777687]' : 'bg-[#eef3ed] text-[#849087]'}`}>
            <MapPinned size={12} className="shrink-0" />
            <span>İl seçtiğinde harita o ile odaklanır. İlçe ve mahalle seçtikçe zoom yapar.</span>
          </div>
        )}
      </div>

      {parcelCard && (
        <div className={`mt-3 rounded-xl border p-3 ${dark ? 'border-[#3b82f6]/40 bg-[#3b82f6]/10' : 'border-[#3b82f6]/40 bg-[#eaf2ff]'}`} role="status">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className={`text-[11px] font-bold uppercase tracking-[.12em] ${dark ? 'text-[#8ab4ff]' : 'text-[#2563eb]'}`}>Ada / Parsel bilgisi</span>
            <span className="rounded-full bg-[#3b82f6]/15 px-2 py-0.5 text-[9px] font-bold text-[#3b82f6]">
              {originLabel[parcelCard.origin]}{parcelCard.precision ? ` · ${precisionLabel[parcelCard.precision]}` : ''}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className={`rounded-lg py-2 ${dark ? 'bg-black/25' : 'bg-white'}`}>
              <p className={`text-[10px] ${labelClass}`}>Ada</p>
              <p className={`text-lg font-bold ${dark ? 'text-white' : 'text-[#1d2a22]'}`}>{parcelCard.ada}</p>
            </div>
            <div className={`rounded-lg py-2 ${dark ? 'bg-black/25' : 'bg-white'}`}>
              <p className={`text-[10px] ${labelClass}`}>Parsel</p>
              <p className={`text-lg font-bold ${dark ? 'text-white' : 'text-[#1d2a22]'}`}>{parcelCard.parsel}</p>
            </div>
          </div>
          <dl className={`mt-2 space-y-0.5 text-[11px] ${dark ? 'text-[#c8c6d0]' : 'text-[#526257]'}`}>
            {parcelCard.mahalle && <div className="flex justify-between gap-3"><dt>Mahalle</dt><dd className="font-semibold">{parcelCard.mahalle}</dd></div>}
            {parcelCard.nitelik && <div className="flex justify-between gap-3"><dt>Nitelik</dt><dd className="font-semibold">{parcelCard.nitelik}</dd></div>}
            {parcelCard.alan && <div className="flex justify-between gap-3"><dt>Parsel alanı</dt><dd className="font-semibold">{parcelCard.alan} m²</dd></div>}
          </dl>
          {candidates.length > 1 && (
            <div className="mt-3">
              <p className={`mb-1.5 text-[10px] font-semibold ${labelClass}`}>Yakındaki parseller — doğru olanı seçin</p>
              <div className="flex flex-col gap-1.5">
                {candidates.map((candidate) => {
                  const active = candidate.adaNo === parcelCard.ada && candidate.parselNo === parcelCard.parsel;
                  return (
                    <button
                      key={`${candidate.mahalleAd ?? ''}-${candidate.adaNo}-${candidate.parselNo}`}
                      type="button"
                      onClick={() => selectCandidate(candidate)}
                      aria-pressed={active}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${active ? 'border-[#3b82f6] bg-[#3b82f6]/20 font-bold' : dark ? 'border-white/10 bg-black/20 hover:border-[#3b82f6]/60' : 'border-black/10 bg-white hover:border-[#3b82f6]/60'} ${dark ? 'text-white' : 'text-[#1d2a22]'}`}
                    >
                      <span>Ada {candidate.adaNo} · Parsel {candidate.parselNo}{candidate.nitelik ? ` · ${candidate.nitelik}` : ''}</span>
                      <span className={`shrink-0 text-[10px] font-normal ${labelClass}`}>{candidate.atPoint ? 'adres noktasında' : `~${candidate.distanceM} m`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {parcelCard.mismatch && (
            <p className={`mt-2 flex items-start gap-1.5 text-[11px] ${dark ? 'text-[#ffd479]' : 'text-[#9a6a00]'}`}><AlertTriangle size={12} className="mt-0.5 shrink-0" /> Bulunan parsel seçtiğiniz mahalleden farklı görünüyor. Haritadan kontrol edin.</p>
          )}
          {parcelCard.origin === 'adres' && parcelCard.note && <p className={`mt-2 text-[10px] leading-4 ${labelClass}`}>{parcelCard.note}{parcelCard.geocoder ? ` Adres konumu kaynağı: ${parcelCard.geocoder === 'google' ? 'Google' : 'OpenStreetMap'}; parsel verisi: TKGM.` : ''}</p>}
        </div>
      )}

      {nearbyListings && nearbyListings.length > 0 && (
        <button
          type="button"
          onClick={() => setShowNearby(!showNearby)}
          className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition ${showNearby ? 'border-[#f43f68] bg-[#f43f68]/10 text-[#f43f68]' : toggleBtnClass}`}
        >
          <MapPinned size={14} /> {showNearby ? 'Çevredeki ilanları gizle' : `Çevredeki ilanları göster (${nearbyListings.filter((l) => l.coordinates && l.city === parts.city).length})`}
        </button>
      )}

      <div className="mt-2 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => void searchParcel()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3b82f6] py-2 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-[#2563eb] disabled:opacity-60"
        >
          {busy ? <><LoaderCircle size={14} className="animate-spin" /> Sorgulanıyor...</> : <><Search size={14} /> Adresi Bul</>}
        </button>
        <button
          type="button"
          onClick={() => void handleLocateMe()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3b82f6] py-2 text-xs font-bold uppercase tracking-wide text-[#3b82f6] transition hover:bg-[#3b82f6]/10 disabled:opacity-60"
        >
          <Crosshair size={14} /> Konumumu Bul
        </button>
        {error && <p className={`text-[11px] ${errorClass}`}>{error}</p>}
        {found && <p className={`text-[11px] ${successClass}`}>Konum bulundu ve haritaya işaretlendi{foundSource === 'TKGM' ? ' (TKGM resmi konum)' : ''}. Haritada başka bir noktaya tıklayarak parsel seçebilirsin.</p>}
      </div>
    </div>
  );
}
