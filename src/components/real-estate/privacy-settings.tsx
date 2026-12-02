import { useEffect, useState } from 'react';
import { LoaderCircle, ShieldCheck } from 'lucide-react';
import { DEFAULT_PRIVACY, fetchMyPrivacy, saveMyPrivacy, type PrivacySettings as Settings } from '@/lib/real-estate/member-privacy';

const ROWS: Array<{ key: keyof Settings; title: string; hint: string }> = [
  { key: 'showOnMap', title: 'Haritada görün', hint: 'Site istatistiklerindeki haritada profil simgen ve yaklaşık konumun gösterilir. Kapatırsan haritada ve profilindeki ilçe/mahalle bilgisinde görünmezsin.' },
  { key: 'showPhone', title: 'Telefonumu göster', hint: 'Giriş yapmış üyeler profilinde cep telefonu numaranı görebilir.' },
  { key: 'showEmail', title: 'E-postamı göster', hint: 'Giriş yapmış üyeler profilinde e-posta adresini görebilir.' },
];

/** Kendi profilinde gizlilik ayarları; değişiklikler anında kaydedilir ve sunucuda zorlanır. */
export function PrivacySettings({ userId }: { userId: string }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_PRIVACY);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof Settings | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchMyPrivacy(userId)
      .then((value) => { if (mounted) setSettings(value); })
      .catch(() => { if (mounted) { setFailed(true); setMessage('Ayarlar yüklenemedi. Veritabanı güncellemesinin yapıldığından emin ol.'); } })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [userId]);

  async function toggle(key: keyof Settings) {
    if (savingKey) return;
    const previous = settings;
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    setSavingKey(key);
    setMessage('');
    setFailed(false);
    try {
      await saveMyPrivacy(userId, next);
      setMessage('Ayarın kaydedildi.');
    } catch {
      setSettings(previous);
      setFailed(true);
      setMessage('Ayar kaydedilemedi. Lütfen tekrar dene.');
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="rounded-3xl border border-white/10 bg-[#14141d] p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white"><ShieldCheck size={19} className="text-[#22c55e]" /> Gizlilik ve görünürlük</h2>
      <p className="mt-1 text-sm text-[#aaa9b6]">Diğer üyelerin senin hakkında neleri görebileceğini sen belirlersin.</p>

      {loading ? (
        <p className="mt-5 flex items-center gap-2 text-sm text-[#aaa9b6]"><LoaderCircle size={15} className="animate-spin" /> Yükleniyor...</p>
      ) : (
        <ul className="mt-5 space-y-4">
          {ROWS.map((row) => {
            const on = settings[row.key];
            return (
              <li key={row.key} className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{row.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-[#89938c]">{row.hint}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={row.title}
                  disabled={failed && message.startsWith('Ayarlar yüklenemedi')}
                  onClick={() => void toggle(row.key)}
                  className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${on ? 'bg-[#22c55e]' : 'bg-[#3a3a4a]'}`}
                >
                  <span className={`absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`}>
                    {savingKey === row.key && <LoaderCircle size={13} className="animate-spin text-[#13264f]" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {message && <p className={`mt-4 text-xs ${failed ? 'text-[#ffb5c5]' : 'text-[#86efac]'}`} role="status">{message}</p>}
      <p className="mt-4 text-[11px] leading-4 text-[#777687]">İl bilgin, çevrimiçi durumun ve son giriş zamanın profilinde görünmeye devam eder; il bazlı üye istatistiklerine sayılırsın.</p>
    </div>
  );
}
