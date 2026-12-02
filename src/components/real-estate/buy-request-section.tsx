import { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin, Plus, Search, Tag, Trash2, Wallet, X } from 'lucide-react';
import { LocationPicker } from '@/components/real-estate/location-picker';
import { geocodeLocation } from '@/lib/locations/turkiye';
import { allPropertyTypeOptions, commercialPropertyTypes, GENERAL_COMMERCIAL_TYPE, type PropertyType } from '@/lib/real-estate/property-types';
import {
  BUY_REQUEST_MODES,
  DURATION_UNITS,
  GEOGRAPHIC_REGIONS,
  MAX_BUY_REQUESTS,
  MAX_DESCRIPTION_LENGTH,
  createBuyRequest,
  deleteBuyRequest,
  describeScope,
  fetchBuyRequests,
  formatBudget,
  formatDuration,
  formatExpiry,
  getBuyRequestCount,
  type BuyRequest,
  type DurationUnit,
  type ScopeType,
} from '@/lib/real-estate/buy-requests';

const konutTypesForRequest: PropertyType[] = [
  'Daire', 'Rezidans', 'Müstakil Ev', 'Villa', 'Çiftlik Evi', 'Köşk & Konak', 'Yalı', 'Yalı Dairesi', 'Yazlık', 'Kooperatif', 'Bungalow', 'Tiny House', 'Butik Otel', 'Günlük Kiralık',
];
const arsaTypesForRequest: PropertyType[] = ['Arsa', 'İmarsız', 'Tarla', 'Bağ', 'Bahçe'];

const ALL_CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya',
  'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik',
  'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum',
  'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir',
  'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul',
  'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kırıkkale',
  'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa',
  'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize',
  'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Şanlıurfa', 'Şırnak', 'Tekirdağ',
  'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

export function BuyRequestSection({ userId }: { userId: string }) {
  const [requests, setRequests] = useState<BuyRequest[]>([]);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);

  const [scopeType, setScopeType] = useState<ScopeType>('turkiye');
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [locParts, setLocParts] = useState<{ city: string; district: string; neighborhood: string; street?: string }>({ city: '', district: '', neighborhood: '', street: '' });
  const [listingMode, setListingMode] = useState('');
  const [propertyType, setPropertyType] = useState<'' | PropertyType>('');
  const [maxBudget, setMaxBudget] = useState('');
  const [description, setDescription] = useState('');
  const [durationValue, setDurationValue] = useState(1);
  const [durationUnit, setDurationUnit] = useState<DurationUnit>('month');

  useEffect(() => {
    let mounted = true;
    async function load() {
      const [rows, cnt] = await Promise.all([fetchBuyRequests(userId), getBuyRequestCount(userId)]);
      if (!mounted) return;
      setRequests(rows);
      setCount(cnt);
      setLoading(false);
    }
    void load().catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [userId]);

  function resetForm() {
    setScopeType('turkiye');
    setSelectedRegions([]);
    setSelectedCities([]);
    setLocParts({ city: '', district: '', neighborhood: '', street: '' });
    setListingMode('');
    setPropertyType('');
    setMaxBudget('');
    setDescription('');
    setDurationValue(1);
    setDurationUnit('month');
    setError('');
  }

  async function handleSubmit() {
    if (!listingMode) { setError('Arayış tipini seçmelisin.'); return; }
    if (!propertyType) { setError('Emlak tipini seçmelisin.'); return; }
    if (scopeType === 'city' && !locParts.city && selectedCities.length === 0) {
      setError('En az bir il seçmelisin.'); return;
    }
    if (count >= MAX_BUY_REQUESTS) { setError(`En fazla ${MAX_BUY_REQUESTS} arayış oluşturabilirsin.`); return; }
    setBusy(true);
    setError('');
    try {
      // Seçilen yerin koordinatı bulunursa arayış haritada tam o bölgede görünür (bulunamazsa harita sonradan dener).
      const point = scopeType === 'city' && locParts.city
        ? await geocodeLocation({ city: locParts.city, district: locParts.district, neighborhood: locParts.neighborhood, street: locParts.street }).catch(() => null)
        : null;
      const created = await createBuyRequest({
        scope_type: scopeType,
        regions: selectedRegions,
        cities: selectedCities,
        city: locParts.city,
        district: locParts.district,
        neighborhood: locParts.neighborhood,
        street: locParts.street,
        listing_mode: listingMode,
        property_type: propertyType,
        max_budget: Number(maxBudget) || 0,
        target_duration_value: durationValue,
        target_duration_unit: durationUnit,
        description,
        latitude: point?.lat ?? null,
        longitude: point?.lng ?? null,
      });
      setRequests((current) => [created, ...current]);
      setCount((c) => c + 1);
      setAdding(false);
      resetForm();
    } catch {
      setError('Arayış oluşturulamadı. Lütfen tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteBuyRequest(id);
      setRequests((current) => current.filter((r) => r.id !== id));
      setCount((c) => Math.max(0, c - 1));
    } catch {
      setError('Arayış silinemedi.');
    }
  }

  function toggleRegion(name: string) {
    setSelectedRegions((current) => current.includes(name) ? current.filter((r) => r !== name) : [...current, name]);
  }

  function toggleCity(name: string) {
    setSelectedCities((current) => current.includes(name) ? current.filter((c) => c !== name) : [...current, name]);
  }

  const remaining = MAX_BUY_REQUESTS - count;
  const inputClass = 'w-full rounded-xl border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none focus:border-[#f43f68]';
  const labelClass = 'mb-2 block text-xs font-semibold text-[#aaa9b6]';
  const chipActive = 'border-[#f43f68] bg-[#f43f68] text-white';
  const chipIdle = 'border-white/10 bg-[#20202c] text-[#aaa9b6] hover:border-white/25';

  return (
    <div className="rounded-3xl border border-white/10 bg-[#171720] p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#ffb21a]">Arayışlarım</p>
          <h2 className="mt-1 text-2xl font-bold text-white">Aradığım gayrimenkul</h2>
          <p className="mt-1 text-xs text-[#777687]">{count}/{MAX_BUY_REQUESTS} arayış kullanıldı</p>
        </div>
        {!adding && remaining > 0 && (
          <button onClick={() => setAdding(true)} className="flex items-center gap-2 rounded-xl bg-[#f43f68] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#d82e57]">
            <Plus size={14} /> Arayış ekle
          </button>
        )}
      </div>

      {adding && (
        <div className="mb-5 space-y-4 rounded-2xl border border-white/10 bg-white/[.02] p-4">
          <div>
            <p className={labelClass}>Arayış bölgesi kapsamı</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <button onClick={() => setScopeType('turkiye')} className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${scopeType === 'turkiye' ? chipActive : chipIdle}`}>Tüm Türkiye</button>
              <button onClick={() => setScopeType('region')} className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${scopeType === 'region' ? chipActive : chipIdle}`}>Coğrafi bölge</button>
              <button onClick={() => setScopeType('city')} className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${scopeType === 'city' ? chipActive : chipIdle}`}>İl / ilçe / mahalle</button>
            </div>
          </div>

          {scopeType === 'region' && (
            <div>
              <p className={labelClass}>Coğrafi bölgeler <span className="font-normal opacity-50">(istediğin kadar seç)</span></p>
              <div className="flex flex-wrap gap-2">
                {GEOGRAPHIC_REGIONS.map((region) => (
                  <button key={region} onClick={() => toggleRegion(region)} className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${selectedRegions.includes(region) ? chipActive : chipIdle}`}>
                    {region}
                  </button>
                ))}
              </div>
            </div>
          )}

          {scopeType === 'city' && (
            <>
              <div>
                <p className={labelClass}>İl seç <span className="font-normal opacity-50">(birden çok il seçebilirsin)</span></p>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-white/10 bg-[#20202c] p-2">
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_CITIES.map((city) => (
                      <button key={city} onClick={() => toggleCity(city)} className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${selectedCities.includes(city) ? chipActive : chipIdle}`}>
                        {city}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <p className={labelClass}>Veya tek il / ilçe / mahalle seç</p>
                <LocationPicker onChange={() => {}} onPartsChange={(parts) => setLocParts(parts)} theme="dark" />
              </div>
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className={labelClass}>Arayış tipi</p>
              <select value={listingMode} onChange={(e) => setListingMode(e.target.value)} className={inputClass}>
                <option value="">Arayış tipi seçin</option>
                {BUY_REQUEST_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
              </select>
            </div>
            <div>
              <p className={labelClass}>Emlak tipi</p>
              <select value={propertyType} onChange={(e) => setPropertyType(e.target.value as '' | PropertyType)} className={inputClass}>
                <option value="">Emlak tipi seçin</option>
                <optgroup label="Konut ve arsa">{[...konutTypesForRequest, ...arsaTypesForRequest].map((type) => <option key={type} value={type}>{type}</option>)}</optgroup>
                <optgroup label="Ticari gayrimenkul"><option value={GENERAL_COMMERCIAL_TYPE}>{GENERAL_COMMERCIAL_TYPE}</option>{commercialPropertyTypes.map((type) => <option key={type} value={type}>{type}</option>)}</optgroup>
              </select>
            </div>
          </div>

          <div>
            <p className={labelClass}>Maksimum bütçe (TL)</p>
            <div className="relative">
              <Wallet size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#ffb21a]" />
              <input
                inputMode="numeric"
                value={maxBudget ? new Intl.NumberFormat('tr-TR').format(Number(maxBudget)) : ''}
                onChange={(e) => setMaxBudget(e.target.value.replace(/\D/g, '').slice(0, 15))}
                placeholder="Örn: 5.000.000"
                className={`${inputClass} pl-11`}
              />
            </div>
          </div>

          <div>
            <p className={labelClass}>Arayış açıklaması <span className="font-normal opacity-50">(isteğe bağlı)</span></p>
            <textarea value={description} onChange={(e) => setDescription(e.target.value.slice(0, MAX_DESCRIPTION_LENGTH))} rows={3}
              placeholder="Örn. Denize yakın, 3+1, otoparklı bir daire arıyorum." className={`${inputClass} resize-none`} />
            <p className="mt-2 text-[11px] text-[#777687]">{description.length}/{MAX_DESCRIPTION_LENGTH} · Açıklama arayış haritasında profil fotoğrafının yanında herkese görünür. Telefon, e-posta gibi kişisel bilgi yazmayın.</p>
          </div>

          <div>
            <p className={labelClass}>Tahmini hedef süre</p>
            <div className="flex gap-2">
              <input type="number" min={1} value={durationValue} onChange={(e) => setDurationValue(Math.max(1, Number(e.target.value)))} className={`${inputClass} w-28`} />
              <select value={durationUnit} onChange={(e) => setDurationUnit(e.target.value as DurationUnit)} className={inputClass}>
                {DURATION_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
              </select>
            </div>
            <p className="mt-2 text-[11px] text-[#777687]">Süre dolduğunda arayışın otomatik olarak silinecek.</p>
          </div>

          {error && <p className="text-xs text-[#ffb5c5]">{error}</p>}

          <div className="flex gap-2">
            <button onClick={() => void handleSubmit()} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#f43f68] py-3 text-sm font-semibold text-white disabled:opacity-60">
              {busy ? 'Kaydediliyor...' : <><Search size={15} /> Arayışı kaydet</>}
            </button>
            <button onClick={() => { setAdding(false); resetForm(); }} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-[#aaa9b6]">
              <X size={15} /> Vazgeç
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="rounded-2xl bg-[#20202c] p-4 text-sm text-[#aaa9b6]">Arayışlar yükleniyor...</p>
      ) : requests.length === 0 && !adding ? (
        <p className="rounded-2xl bg-[#20202c] p-4 text-sm text-[#aaa9b6]">Henüz arayış eklemedin. Aradığın gayrimenkul kriterlerini tanımla, diğer kullanıcılar seni bulsun.</p>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <div key={req.id} className="rounded-2xl bg-[#20202c] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-full bg-[#f43f68]/15 px-3 py-1 text-xs font-semibold text-[#f43f68]">
                      <Tag size={12} /> {req.listing_mode}
                    </span>
                    {req.max_budget > 0 && (
                      <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
                        <Wallet size={12} /> {formatBudget(req.max_budget)}
                      </span>
                    )}
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-white">
                    <MapPin size={14} className="shrink-0 text-[#ffb21a]" /> {describeScope(req)}
                  </p>
                  {req.description && <p className="text-xs leading-5 text-[#c2c1cc]">{req.description}</p>}
                  <div className="flex flex-wrap gap-3 text-[11px] text-[#777687]">
                    <span className="flex items-center gap-1"><Clock size={11} /> {formatDuration(req.target_duration_value, req.target_duration_unit)}</span>
                    <span className="flex items-center gap-1"><Calendar size={11} /> Son tarih: {formatExpiry(req.expires_at)}</span>
                  </div>
                </div>
                <button onClick={() => void handleDelete(req.id)} className="rounded-lg p-2 text-[#777687] transition hover:text-[#ffb5c5]" aria-label="Sil">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {count >= MAX_BUY_REQUESTS && !adding && (
        <p className="mt-4 rounded-xl bg-white/5 p-3 text-center text-xs text-[#777687]">En fazla {MAX_BUY_REQUESTS} arayış oluşturabilirsin. Yeni eklemek için mevcut arayışlarından birini sil.</p>
      )}
    </div>
  );
}
