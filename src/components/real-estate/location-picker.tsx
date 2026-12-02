import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, MapPin, Route, RefreshCw } from 'lucide-react';
import { getDistricts, getNeighborhoods, getProvinces, geocodeLocation, type TurkeyLocation } from '@/lib/locations/turkiye';
import { isSupabaseConfigured } from '@/lib/supabase/client';

type LocationParts = { city: string; district: string; neighborhood: string; street?: string; streetNo?: string };
type Theme = 'light' | 'dark';

export function LocationPicker({ onChange, onPartsChange, onCoordinatesChange, initialStreet, theme = 'light', hideStreet = false, title = 'Türkiye adresi' }: { onChange: (value: string) => void; onPartsChange?: (parts: LocationParts) => void; onCoordinatesChange?: (coords: { lat: number; lng: number } | null, parts: LocationParts) => void; initialStreet?: string; theme?: Theme; hideStreet?: boolean; title?: string }) {
  const [provinces, setProvinces] = useState<TurkeyLocation[]>([]);
  const [districts, setDistricts] = useState<TurkeyLocation[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<TurkeyLocation[]>([]);
  const [province, setProvince] = useState<TurkeyLocation | null>(null);
  const [district, setDistrict] = useState<TurkeyLocation | null>(null);
  const [neighborhood, setNeighborhood] = useState<TurkeyLocation | null>(null);
  const [street, setStreet] = useState(initialStreet ?? '');
  const [streetNo, setStreetNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const geoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerGeocode = useCallback((parts: LocationParts) => {
    if (!parts.city) { onCoordinatesChange?.(null, parts); return; }
    if (geoTimer.current) clearTimeout(geoTimer.current);
    geoTimer.current = setTimeout(async () => {
      const coords = await geocodeLocation(parts).catch(() => null);
      onCoordinatesChange?.(coords, parts);
    }, 400);
  }, [onCoordinatesChange]);

  const loadProvinces = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError('İl/ilçe listesi için VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ayarları gerekli.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const items = await getProvinces();
      if (items.length === 0) throw new Error('Adres servisi boş il listesi döndürdü.');
      setProvinces(items);
    } catch (cause) {
      console.error('Province list could not be loaded', cause);
      setError('İl listesi alınamadı. Supabase parcel-lookup fonksiyonunun dağıtımını ve bağlantı ayarlarını kontrol edin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProvinces();
  }, [loadProvinces]);

  async function chooseProvince(value: string) {
    const selected = provinces.find((item) => String(item.id) === value) ?? null;
    setProvince(selected);
    setDistrict(null);
    setNeighborhood(null);
    setDistricts([]);
    setNeighborhoods([]);
    setStreet('');
    setStreetNo('');
    onChange(selected?.name ?? '');
    onPartsChange?.({ city: selected?.name ?? '', district: '', neighborhood: '', street: '', streetNo: '' });
    triggerGeocode({ city: selected?.name ?? '', district: '', neighborhood: '', street: '', streetNo: '' });
    if (!selected) return;

    setLoading(true);
    setError('');
    try {
      const items = await getDistricts(selected.id);
      if (items.length === 0) throw new Error(`İlçe listesi boş: ${selected.name}`);
      setDistricts(items);
    } catch (cause) {
      console.error('District list could not be loaded', cause);
      setError('İlçe listesi alınamadı. parcel-lookup fonksiyonunun Supabase projesinde çalıştığını kontrol edin.');
    } finally {
      setLoading(false);
    }
  }

  async function chooseDistrict(value: string) {
    const selected = districts.find((item) => String(item.id) === value) ?? null;
    setDistrict(selected);
    setNeighborhood(null);
    setNeighborhoods([]);
    setStreet('');
    setStreetNo('');
    onChange([province?.name, selected?.name].filter(Boolean).join(' / '));
    onPartsChange?.({ city: province?.name ?? '', district: selected?.name ?? '', neighborhood: '', street: '', streetNo: '' });
    triggerGeocode({ city: province?.name ?? '', district: selected?.name ?? '', neighborhood: '', street: '', streetNo: '' });
    if (!selected) return;

    setLoading(true);
    setError('');
    try {
      const items = await getNeighborhoods(selected.id);
      if (items.length === 0) throw new Error(`Mahalle listesi boş: ${selected.name}`);
      setNeighborhoods(items);
    } catch (cause) {
      console.error('Neighborhood list could not be loaded', cause);
      setError('Mahalle listesi alınamadı. parcel-lookup fonksiyonunun TKGM servisine erişimini kontrol edin.');
    } finally {
      setLoading(false);
    }
  }

  function chooseNeighborhood(value: string) {
    const selected = neighborhoods.find((item) => String(item.id) === value) ?? null;
    setNeighborhood(selected);
    onChange([province?.name, district?.name, selected?.name].filter(Boolean).join(' / '));
    onPartsChange?.({ city: province?.name ?? '', district: district?.name ?? '', neighborhood: selected?.name ?? '', street, streetNo });
    triggerGeocode({ city: province?.name ?? '', district: district?.name ?? '', neighborhood: selected?.name ?? '', street, streetNo });
  }

  function handleStreetChange(value: string) {
    setStreet(value);
    const parts = { city: province?.name ?? '', district: district?.name ?? '', neighborhood: neighborhood?.name ?? '', street: value, streetNo };
    onPartsChange?.(parts);
    onChange([parts.city, parts.district, parts.neighborhood, value, streetNo && `No: ${streetNo}`].filter(Boolean).join(' / '));
    triggerGeocode(parts);
  }

  function handleStreetNoChange(value: string) {
    const clean = value.replace(/[^0-9a-zA-Z/\- ]/g, '').slice(0, 10);
    setStreetNo(clean);
    const parts = { city: province?.name ?? '', district: district?.name ?? '', neighborhood: neighborhood?.name ?? '', street, streetNo: clean };
    onPartsChange?.(parts);
    onChange([parts.city, parts.district, parts.neighborhood, street, clean && `No: ${clean}`].filter(Boolean).join(' / '));
    triggerGeocode(parts);
  }

  const dark = theme === 'dark';
  const panelClass = dark ? 'border-white/10 bg-white/5' : 'border-[#dfe6dc] bg-[#f0f5ef]';
  const titleClass = dark ? 'text-[#c8c6d0]' : 'text-[#526257]';
  const selectClass = dark ? 'border-white/10 bg-[#20202c] text-white' : 'border-black/10 bg-white text-[#2d3a31]';
  const errorClass = dark ? 'text-[#ffb5c5]' : 'text-[#9b5c4c]';

  return (
    <div className={`rounded-2xl border p-3 ${panelClass}`}>
      <div className={`mb-2 flex items-center gap-2 text-xs font-semibold ${titleClass}`}><MapPin size={14} /> {title}</div>
      <div className="grid gap-2 sm:grid-cols-3">
        <select value={province?.id ?? ''} onChange={(event) => void chooseProvince(event.target.value)} disabled={loading && provinces.length === 0} className={`rounded-xl border px-3 py-2.5 text-xs outline-none disabled:opacity-60 ${selectClass}`}>
          <option value="">{loading && provinces.length === 0 ? 'İller yükleniyor...' : 'İl seçin'}</option>
          {provinces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select value={district?.id ?? ''} onChange={(event) => void chooseDistrict(event.target.value)} disabled={!province || loading} className={`rounded-xl border px-3 py-2.5 text-xs outline-none disabled:opacity-50 ${selectClass}`}>
          <option value="">{loading && province ? 'Yükleniyor...' : 'İlçe seçin'}</option>
          {districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select value={neighborhood?.id ?? ''} onChange={(event) => chooseNeighborhood(event.target.value)} disabled={!district || loading} className={`rounded-xl border px-3 py-2.5 text-xs outline-none disabled:opacity-50 ${selectClass}`}>
          <option value="">{loading && district ? 'Yükleniyor...' : 'Mahalle seçin'}</option>
          {neighborhoods.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
      {!hideStreet && <div className="mt-2">
        <label className={`flex items-center gap-2 ${titleClass} text-xs font-semibold`}>
          <Route size={12} className="shrink-0 opacity-70" />
          <span>Sokak / Cadde adı</span>
          <span className="font-normal opacity-50">(isteğe bağlı)</span>
        </label>
        <div className="mt-1.5 grid grid-cols-[1fr_88px] gap-2">
          <input
            value={street}
            onChange={(event) => handleStreetChange(event.target.value)}
            disabled={!district}
            placeholder="Sokak veya cadde adı girin"
            className={`w-full rounded-xl border px-3 py-2.5 text-xs outline-none disabled:opacity-40 ${selectClass}`}
          />
          <input
            value={streetNo}
            onChange={(event) => handleStreetNoChange(event.target.value)}
            disabled={!district || !street}
            placeholder="Kapı no"
            inputMode="numeric"
            aria-label="Kapı numarası"
            className={`w-full rounded-xl border px-3 py-2.5 text-xs outline-none disabled:opacity-40 ${selectClass}`}
          />
        </div>
      </div>}
      {loading && provinces.length > 0 && <p className={`mt-2 flex items-center gap-2 text-[11px] ${titleClass}`}><LoaderCircle size={13} className="animate-spin" /> Adres listesi yükleniyor...</p>}
      {error && (
        <div className={`mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${errorClass}`} role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadProvinces()} disabled={loading} className="inline-flex items-center gap-1 font-semibold underline disabled:opacity-50">
            <RefreshCw size={12} /> Yeniden dene
          </button>
        </div>
      )}
    </div>
  );
}
