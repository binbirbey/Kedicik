import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Search, X } from 'lucide-react';
import { LocationPicker } from '@/components/real-estate/location-picker';
import {
  MODEL_HINTS, MODEL_LABELS, createPartnership, partnershipErrorMessage, searchAgents,
  type AgentSearchResult, type PartnershipModel,
} from '@/lib/real-estate/partnerships';

const inputClass = 'w-full rounded-xl border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none focus:border-[#f43f68]';
const MODELS: PartnershipModel[] = ['referral', 'shared', 'custom'];

function AgentAvatar({ agent }: { agent: AgentSearchResult }) {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#2a2a38] text-xs font-bold text-[#ffb21a]">
      {agent.avatarUrl ? <img src={agent.avatarUrl} alt="" className="h-full w-full object-cover" /> : agent.displayName.slice(0, 2).toLocaleUpperCase('tr-TR')}
    </span>
  );
}

/** İlanı kayıtlı bir emlakçıya ortaklığa açar: emlakçıyı ad/ofis/il/ilçe/mahalle ile ara, modeli seç, isteği gönder. */
export function PartnershipCreateDialog({ listing, onClose, onCreated }: {
  listing: { id: string; title: string };
  onClose: () => void;
  onCreated: () => void;
}) {
  const [query, setQuery] = useState('');
  const [loc, setLoc] = useState({ city: '', district: '', neighborhood: '' });
  const [results, setResults] = useState<AgentSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<AgentSearchResult | null>(null);
  const [model, setModel] = useState<PartnershipModel>('shared');
  const [senderPercent, setSenderPercent] = useState('50');
  const [serviceFee, setServiceFee] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const searchSeq = useRef(0);

  async function runSearch() {
    const seq = ++searchSeq.current;
    setSearching(true);
    setError('');
    try {
      const found = await searchAgents({ query, city: loc.city, district: loc.district, neighborhood: loc.neighborhood });
      if (seq === searchSeq.current) setResults(found);
    } catch (cause) {
      if (seq === searchSeq.current) setError(partnershipErrorMessage(cause, 'Emlakçılar aranamadı. Biraz sonra tekrar deneyin.'));
    } finally {
      if (seq === searchSeq.current) setSearching(false);
    }
  }

  useEffect(() => { void runSearch(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const customPercent = Number(senderPercent);
  const customValid = model !== 'custom' || (Number.isFinite(customPercent) && customPercent >= 5 && customPercent <= 95);
  const feeNumber = serviceFee.trim() === '' ? null : Number(serviceFee.replace(',', '.'));
  const feeValid = feeNumber === null || (Number.isFinite(feeNumber) && feeNumber >= 0 && feeNumber <= 20);
  const mine = model === 'referral' ? 25 : model === 'shared' ? 50 : customPercent;

  async function send() {
    if (!selected) { setError('Önce bir emlakçı seçin.'); return; }
    if (!customValid) { setError('Özel oran %5 ile %95 arasında olmalıdır.'); return; }
    if (!feeValid) { setError('Hizmet bedeli %0 ile %20 arasında olmalıdır.'); return; }
    setSending(true);
    setError('');
    try {
      await createPartnership({ listingId: listing.id, receiverId: selected.id, model, senderPercent: customPercent, serviceFeePercent: feeNumber, message });
      onCreated();
      onClose();
    } catch (cause) {
      setError(partnershipErrorMessage(cause, 'Ortaklık isteği gönderilemedi.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[#08080d]/85 px-4 py-12 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Ortaklık kur">
      <div className="relative w-full max-w-2xl rounded-3xl border border-white/10 bg-[#14141d] p-6 text-white shadow-2xl sm:p-8">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] hover:text-white" aria-label="Kapat"><X size={16} /></button>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-[#ffb21a]">Ortaklık kur</p>
        <h2 className="mt-2 pr-10 text-xl font-bold">{listing.title}</h2>

        <div className="mt-6 space-y-4">
          <p className="text-sm font-semibold">1. Emlakçıyı bul</p>
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void runSearch(); }} placeholder="Ad, soyad veya ofis adı" className={inputClass} />
          <LocationPicker hideStreet theme="dark" title="Bölge (il, ilçe, mahalle)" onChange={() => {}} onPartsChange={(next) => setLoc({ city: next.city, district: next.district, neighborhood: next.neighborhood })} />
          <button type="button" onClick={() => void runSearch()} disabled={searching} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-3 text-sm font-semibold hover:border-white/30 disabled:opacity-60">
            {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Emlakçı ara
          </button>
          <p className="text-[11px] leading-4 text-[#777687]">Bölge araması emlakçının kayıt ili ve uzmanlık bölgeleriyle eşleşir. İlçe/mahalle, konumunu gizleyen emlakçılarda yalnızca uzmanlık bölgesi olarak aranır.</p>

          {results !== null && (
            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {results.length === 0 && <li className="rounded-xl bg-[#20202c] p-3 text-xs text-[#aaa9b6]">Bu aramayla eşleşen emlakçı bulunamadı.</li>}
              {results.map((agent) => (
                <li key={agent.id}>
                  <button type="button" onClick={() => setSelected(agent)} aria-pressed={selected?.id === agent.id}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${selected?.id === agent.id ? 'border-[#ffb21a] bg-[#ffb21a]/10' : 'border-white/10 bg-[#20202c] hover:border-white/25'}`}>
                    <AgentAvatar agent={agent} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{agent.displayName}</span>
                      <span className="block truncate text-[11px] text-[#aaa9b6]">{[agent.office, [agent.city, agent.district, agent.neighborhood].filter(Boolean).join(' / ')].filter(Boolean).join(' · ') || 'Bilgi yok'}</span>
                    </span>
                    {selected?.id === agent.id && <Check size={16} className="shrink-0 text-[#ffb21a]" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6 space-y-3">
          <p className="text-sm font-semibold">2. Ortaklık modeli</p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Ortaklık modeli">
            {MODELS.map((item) => (
              <button key={item} type="button" role="radio" aria-checked={model === item} onClick={() => { setModel(item); if (item === 'custom' && !senderPercent) setSenderPercent('50'); }}
                className={`rounded-xl border p-3 text-left text-xs transition ${model === item ? 'border-[#ffb21a] bg-[#ffb21a]/10' : 'border-white/10 bg-[#20202c] hover:border-white/25'}`}>
                <b className="block text-sm">{MODEL_LABELS[item]}</b>
                <span className="mt-1 block text-[#aaa9b6]">{MODEL_HINTS[item]}</span>
              </button>
            ))}
          </div>
          {model === 'custom' && (
            <label className="block text-xs font-semibold text-[#aaa9b6]">Sizin (ilan sahibinin) payınız: %
              <input value={senderPercent} onChange={(e) => setSenderPercent(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} inputMode="decimal" className={`${inputClass} mt-1.5`} />
              <span className="mt-1 block font-normal">Karşı tarafın payı: %{customValid ? (100 - customPercent).toFixed(2).replace(/\.00$/, '') : '-'} (5 ile 95 arası)</span>
            </label>
          )}
          <label className="block text-xs font-semibold text-[#aaa9b6]">Hizmet bedeli (isteğe bağlı, satış bedelinin %'si)
            <input value={serviceFee} onChange={(e) => setServiceFee(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} inputMode="decimal" placeholder="Örn. 2" className={`${inputClass} mt-1.5`} />
          </label>
          <label className="block text-xs font-semibold text-[#aaa9b6]">Not (isteğe bağlı)
            <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 500))} rows={2} placeholder="Karşı tarafa iletmek istediğin not" className={`${inputClass} mt-1.5 resize-none`} />
          </label>
        </div>

        <p className="mt-5 rounded-xl bg-[#20202c] p-3 text-xs leading-5 text-[#c2c1cc]">
          {selected ? <><b>{selected.displayName}</b> ile ortaklık: sizin payınız %{Number.isFinite(mine) ? mine : '-'}, karşı tarafın payı %{Number.isFinite(mine) ? 100 - mine : '-'}. </> : 'Bir emlakçı seçin. '}
          İstek karşı tarafa gider; onaylarsa ilan o emlakçı üzerinden devam eder. Karşı taraf oranı revize edebilir, revize edilen oran sizin onayınıza gelir.
        </p>
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#f43f68]/15 px-4 py-3 text-sm text-[#ffb5c5]">{error}</p>}
        <button type="button" onClick={() => void send()} disabled={sending || !selected} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#f43f68] py-3 text-sm font-bold text-white transition hover:bg-[#e0345c] disabled:opacity-50">
          {sending && <Loader2 size={15} className="animate-spin" />} Ortaklık isteğini gönder
        </button>
      </div>
    </div>
  );
}
