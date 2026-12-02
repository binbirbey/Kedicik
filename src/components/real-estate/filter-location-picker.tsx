import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, LoaderCircle, MapPin, RefreshCw } from 'lucide-react';
import { getDistricts, getNeighborhoods, getProvinces, type TurkeyLocation } from '@/lib/locations/turkiye';
import { isSupabaseConfigured } from '@/lib/supabase/client';

type Theme = 'light' | 'dark';

interface FilterLocationPickerProps {
  onLocationChange: (location: string, parts: { city: string; district: string; neighborhood: string; street: string }) => void;
  theme?: Theme;
  /** Küçük ekran dostu: üç liste her zaman yan yana, sokak/cadde isteğe bağlı açılır. */
  compact?: boolean;
}

export function FilterLocationPicker({ onLocationChange, theme = 'dark', compact = false }: FilterLocationPickerProps) {
  const [provinces, setProvinces] = useState<TurkeyLocation[]>([]);
  const [districts, setDistricts] = useState<TurkeyLocation[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<TurkeyLocation[]>([]);
  const [province, setProvince] = useState<TurkeyLocation | null>(null);
  const [district, setDistrict] = useState<TurkeyLocation | null>(null);
  const [neighborhood, setNeighborhood] = useState<TurkeyLocation | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [street, setStreet] = useState('');
  const [showStreet, setShowStreet] = useState(false);

  const dark = theme === 'dark';
  const sizeClass = compact ? 'min-w-0 px-2 py-2.5 text-xs' : 'px-3 py-3 text-sm';
  const selectClass = dark
    ? `rounded-2xl border border-white/10 bg-[#13264f]/80 ${sizeClass} text-white outline-none focus:border-[#d6ae68]`
    : `rounded-2xl border border-black/10 bg-white ${sizeClass} text-[#2d3a31] outline-none focus:border-[#f43f68]`;

  const loadProvinces = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError('İl listesi için bağlantı gerekli.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const items = await getProvinces();
      if (items.length === 0) throw new Error('Boş il listesi.');
      setProvinces(items);
    } catch {
      setError('İl listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProvinces(); }, [loadProvinces]);

  function emit(p: string, d: string, n: string, st: string = street) {
    const loc = [p, d, n, st.trim()].filter(Boolean).join(' / ');
    onLocationChange(loc, { city: p, district: d, neighborhood: n, street: st.trim() });
  }

  function changeStreet(value: string) {
    setStreet(value);
    emit(province?.name ?? '', district?.name ?? '', neighborhood?.name ?? '', value);
  }

  async function chooseProvince(value: string) {
    if (!value) {
      setProvince(null);
      setDistrict(null);
      setNeighborhood(null);
      setDistricts([]);
      setNeighborhoods([]);
      setStreet('');
      setShowStreet(false);
      emit('', '', '', '');
      return;
    }
    const selected = provinces.find((item) => String(item.id) === value) ?? null;
    setProvince(selected);
    setDistrict(null);
    setNeighborhood(null);
    setDistricts([]);
    setNeighborhoods([]);
    setStreet('');
    emit(selected?.name ?? '', '', '', '');
    if (!selected) return;
    setLoading(true);
    setError('');
    try {
      const items = await getDistricts(selected.id);
      setDistricts(items);
    } catch {
      setError('İlçe listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }

  async function chooseDistrict(value: string) {
    if (!value) {
      setDistrict(null);
      setNeighborhood(null);
      setNeighborhoods([]);
      emit(province?.name ?? '', '', '', street);
      return;
    }
    const selected = districts.find((item) => String(item.id) === value) ?? null;
    setDistrict(selected);
    setNeighborhood(null);
    setNeighborhoods([]);
    emit(province?.name ?? '', selected?.name ?? '', '', street);
    if (!selected) return;
    setLoading(true);
    setError('');
    try {
      const items = await getNeighborhoods(selected.id);
      setNeighborhoods(items);
    } catch {
      setError('Mahalle listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }

  function chooseNeighborhood(value: string) {
    if (!value) {
      setNeighborhood(null);
      emit(province?.name ?? '', district?.name ?? '', '', street);
      return;
    }
    const selected = neighborhoods.find((item) => String(item.id) === value) ?? null;
    setNeighborhood(selected);
    emit(province?.name ?? '', district?.name ?? '', selected?.name ?? '', street);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={compact ? 'grid grid-cols-3 gap-2' : 'grid gap-2 sm:grid-cols-3'}>
        <select
          value={province?.id ?? ''}
          onChange={(e) => void chooseProvince(e.target.value)}
          disabled={loading && provinces.length === 0}
          className={selectClass}
        >
          <option value="">Tüm Türkiye</option>
          {provinces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select
          value={district?.id ?? ''}
          onChange={(e) => void chooseDistrict(e.target.value)}
          disabled={!province || loading}
          className={`${selectClass} disabled:opacity-50`}
        >
          <option value="">{loading && province ? 'Yükleniyor...' : 'İlçe (tümü)'}</option>
          {districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select
          value={neighborhood?.id ?? ''}
          onChange={(e) => chooseNeighborhood(e.target.value)}
          disabled={!district || loading}
          className={`${selectClass} disabled:opacity-50`}
        >
          <option value="">{loading && district ? 'Yükleniyor...' : 'Mahalle (tümü)'}</option>
          {neighborhoods.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
      <div>
        <button
          type="button"
          onClick={() => setShowStreet((open) => !open)}
          disabled={!province}
          aria-expanded={showStreet}
          className={`flex items-center gap-1 text-[11px] font-semibold transition disabled:opacity-40 ${dark ? 'text-[#d6ae68] hover:text-[#f7d774]' : 'text-[#2f7d5b]'}`}
        >
          <ChevronDown size={13} className={`transition ${showStreet ? 'rotate-180' : ''}`} />
          {showStreet ? 'Sokak / cadde alanını gizle' : 'Detaylandır: sokak / cadde ekle'}
          <span className="font-normal opacity-60">(isteğe bağlı)</span>
        </button>
        {showStreet && province && (
          <input
            value={street}
            onChange={(e) => changeStreet(e.target.value)}
            placeholder="Sokak veya cadde adı"
            className={`mt-2 w-full ${selectClass}`}
          />
        )}
      </div>
      {loading && provinces.length > 0 && (
        <p className={`flex items-center gap-1.5 text-[11px] ${dark ? 'text-[#aaa9b6]' : 'text-[#6a746c]'}`}>
          <LoaderCircle size={12} className="animate-spin" /> Yükleniyor...
        </p>
      )}
      {error && (
        <div className={`flex items-center justify-between text-[11px] ${dark ? 'text-[#ffb5c5]' : 'text-[#b42345]'}`}>
          <span>{error}</span>
          <button type="button" onClick={() => void loadProvinces()} className="inline-flex items-center gap-1 font-semibold underline">
            <RefreshCw size={11} /> Yeniden dene
          </button>
        </div>
      )}
    </div>
  );
}
