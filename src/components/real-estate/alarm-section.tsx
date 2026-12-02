import { useEffect, useState } from 'react';
import { Bell, BellRing, MapPin, Plus, Trash2, X, Zap } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { LocationPicker } from '@/components/real-estate/location-picker';
import { allPropertyTypeOptions } from '@/lib/real-estate/property-types';

interface AlarmRow {
  id: string;
  label: string;
  city: string;
  district: string | null;
  neighborhood: string | null;
  street: string | null;
  property_type: string | null;
  is_active: boolean;
}

const ALARM_TYPES = [
  { key: 'new_listing', label: 'Yeni ilan alarmı', icon: <Bell size={16} />, desc: 'Belirlediğin kriterlere uygun yeni ilanlar yayımlandığında bildirim al.' },
  { key: 'price_drop', label: 'Fiyat düşüş alarmı', icon: <Zap size={16} />, desc: 'Takip ettiğin bölgede fiyat düşüşü olduğunda haber ver.' },
  { key: 'new_seller', label: 'Yeni satıcı alarmı', icon: <BellRing size={16} />, desc: 'Bölgede yeni bir emlakçı veya mülk sahibi ilan verdiğinde uyar.' },
];

export function AlarmSection({ userId }: { userId: string }) {
  const [alarms, setAlarms] = useState<AlarmRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [alarmType, setAlarmType] = useState('new_listing');
  const [locParts, setLocParts] = useState<{ city: string; district: string; neighborhood: string; street?: string }>({ city: '', district: '', neighborhood: '', street: '' });
  const [propertyType, setPropertyType] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.from('listing_alarms').select('id, label, city, district, neighborhood, street, property_type, is_active').eq('user_id', userId).then(({ data }) => {
      if (mounted) setAlarms((data ?? []) as AlarmRow[]);
    });
    return () => { mounted = false; };
  }, [userId]);

  async function saveAlarm() {
    if (!locParts.city) { setMsg('En az il seçmelisin.'); return; }
    setBusy(true);
    setMsg('');
    const selectedType = ALARM_TYPES.find((t) => t.key === alarmType);
    const { data, error } = await supabase.from('listing_alarms').insert({
      user_id: userId,
      label: selectedType?.label ?? 'Alarm',
      city: locParts.city,
      district: locParts.district || null,
      neighborhood: locParts.neighborhood || null,
      street: locParts.street || null,
      property_type: propertyType || null,
    }).select('id, label, city, district, neighborhood, street, property_type, is_active').maybeSingle();
    setBusy(false);
    if (error || !data) { setMsg('Alarm kaydedilemedi.'); return; }
    setAlarms((current) => [...current, data as AlarmRow]);
    setAdding(false);
    setLocParts({ city: '', district: '', neighborhood: '', street: '' });
    setPropertyType('');
  }

  async function toggleAlarm(id: string, active: boolean) {
    const { error } = await supabase.from('listing_alarms').update({ is_active: !active }).eq('id', id);
    if (!error) setAlarms((current) => current.map((a) => a.id === id ? { ...a, is_active: !active } : a));
  }

  async function deleteAlarm(id: string) {
    const { error } = await supabase.from('listing_alarms').delete().eq('id', id);
    if (!error) setAlarms((current) => current.filter((a) => a.id !== id));
  }

  return (
    <div className="rounded-3xl border border-white/10 bg-[#171720] p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[#ffb21a]">Bildirimler</p>
          <h2 className="mt-1 text-2xl font-bold text-white">İlan alarmları</h2>
        </div>
        <button onClick={() => setAdding(!adding)} className="flex items-center gap-2 rounded-xl bg-[#f43f68] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#d82e57]">
          {adding ? <X size={14} /> : <Plus size={14} />} {adding ? 'Vazgeç' : 'Alarm ekle'}
        </button>
      </div>

      {adding && (
        <div className="mb-5 space-y-4 rounded-2xl border border-white/10 bg-white/[.02] p-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-[#aaa9b6]">Alarm türü</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {ALARM_TYPES.map((type) => (
                <button key={type.key} onClick={() => setAlarmType(type.key)} className={`rounded-xl border p-3 text-left transition ${alarmType === type.key ? 'border-[#f43f68] bg-[#f43f68]/10' : 'border-white/10 hover:border-white/25'}`}>
                  <span className="text-[#ffb21a]">{type.icon}</span>
                  <p className="mt-2 text-xs font-semibold text-white">{type.label}</p>
                  <p className="mt-1 text-[10px] leading-4 text-[#777687]">{type.desc}</p>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-[#aaa9b6]">Konum</p>
            <LocationPicker onChange={() => {}} onPartsChange={(parts) => setLocParts(parts)} theme="dark" />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-[#aaa9b6]">Gayrimenkul türü <span className="font-normal opacity-50">(isteğe bağlı)</span></p>
            <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none">
              <option value="">Tüm türler</option>
              {allPropertyTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </div>
          {msg && <p className="text-xs text-[#ffb5c5]">{msg}</p>}
          <button onClick={() => void saveAlarm()} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#f43f68] py-3 text-sm font-semibold text-white disabled:opacity-60">
            {busy ? 'Kaydediliyor...' : <><Bell size={15} /> Alarmı oluştur</>}
          </button>
        </div>
      )}

      {alarms.length === 0 && !adding ? (
        <p className="rounded-2xl bg-[#20202c] p-4 text-sm text-[#aaa9b6]">Henüz alarm kurmadın. Belirlediğin kriterlere uygun yeni ilanlar yayımlandığında bildirim almak için alarm ekle.</p>
      ) : (
        <div className="space-y-3">
          {alarms.map((alarm) => (
            <div key={alarm.id} className="flex items-center gap-3 rounded-2xl bg-[#20202c] p-4">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${alarm.is_active ? 'bg-[#f43f68]/15 text-[#f43f68]' : 'bg-white/5 text-[#777687]'}`}>
                <BellRing size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{alarm.label}</p>
                <p className="mt-1 flex items-center gap-1 truncate text-xs text-[#aaa9b6]">
                  <MapPin size={11} className="shrink-0" />
                  {[alarm.city, alarm.district, alarm.neighborhood, alarm.street].filter(Boolean).join(' / ')}
                  {alarm.property_type && <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{alarm.property_type}</span>}
                </p>
              </div>
              <button onClick={() => void toggleAlarm(alarm.id, alarm.is_active)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${alarm.is_active ? 'bg-[#2f7d5b] text-white' : 'border border-white/10 text-[#aaa9b6]'}`}>
                {alarm.is_active ? 'Aktif' : 'Pasif'}
              </button>
              <button onClick={() => void deleteAlarm(alarm.id)} className="rounded-lg p-2 text-[#777687] transition hover:text-[#ffb5c5]">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
