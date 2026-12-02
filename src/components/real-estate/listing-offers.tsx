import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeftRight, Check, Clock, Gavel, LoaderCircle, X } from 'lucide-react';
import type { Listing } from '@/lib/real-estate/types';
import { LocationPicker } from '@/components/real-estate/location-picker';
import {
  OFFER_DURATIONS, createOffer, fetchListingOffers, formatRemaining, respondToOffer, withdrawOffer,
  type ListingOffer, type OfferSummary,
} from '@/lib/real-estate/offers';

const fmtTL = (value: number) => `${new Intl.NumberFormat('tr-TR').format(value)} TL`;
const digits = (value: string) => value.replace(/\D/g, '');
const groupDigits = (value: string) => (digits(value) ? new Intl.NumberFormat('tr-TR').format(Number(digits(value))) : '');

/** Akış kartında: aktif teklif özeti + takasa açık etiketi. */
export function OfferSummaryRow({ listing, summary }: { listing: Listing; summary?: OfferSummary }) {
  const remaining = summary ? formatRemaining(summary.topExpiresAt) : null;
  if (!listing.openToSwap && !listing.deedCostPayer && !(summary && remaining)) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
      {summary && remaining && (
        <span className="flex items-center gap-1.5 rounded-full bg-[#f7d774]/20 px-3 py-1 text-[#8a6a14] dark:text-[#f7d774]">
          <Gavel size={12} /> {summary.activeCount} teklif · En yüksek {fmtTL(summary.topTotal)} · {remaining} kaldı
        </span>
      )}
      {listing.openToSwap && <span className="flex items-center gap-1 rounded-full bg-[#2f7d5b]/15 px-3 py-1 text-[#2f7d5b] dark:text-[#6ee7b7]"><ArrowLeftRight size={12} /> Takasa açık</span>}
      {listing.deedCostPayer && <span className="rounded-full bg-[#3b82f6]/15 px-3 py-1 text-[#2563eb] dark:text-[#93c5fd]">Tapu masrafı: {listing.deedCostPayer}</span>}
    </div>
  );
}

/** İlan detayında "Teklifler" bölümü: süreli teklifler, teklifi veren ve fiyat; teklif ver / geri çek / kabul-red. */
export function ListingOffers({ listing, currentUserId }: { listing: Listing; currentUserId: string | null }) {
  const [offers, setOffers] = useState<ListingOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const isOwner = Boolean(currentUserId && (listing.ownerId === currentUserId || listing.partnerAgentId === currentUserId));
  const isDbListing = /^[0-9a-f-]{36}$/i.test(listing.id);

  async function load() {
    try {
      setOffers(await fetchListingOffers(listing.id));
      setError('');
    } catch {
      setError('Teklifler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isDbListing) { setLoading(false); return; }
    void load();
    const refresh = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(refresh);
  }, [listing.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  async function act(offerId: string, action: () => Promise<void>) {
    setBusyId(offerId);
    setError('');
    try { await action(); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'İşlem tamamlanamadı.'); } finally { setBusyId(null); }
  }

  if (!isDbListing) return null;

  const activeCount = offers.filter((o) => o.status === 'active' && formatRemaining(o.expiresAt, now)).length;

  return (
    <section className="mt-6 rounded-2xl border border-black/5 bg-white p-4 dark:border-white/10 dark:bg-white/10" aria-label="Teklifler">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Gavel size={16} /> Teklifler <span className="text-xs font-normal opacity-60">({activeCount} aktif)</span></h3>
        {listing.openToSwap && <span className="flex items-center gap-1 rounded-full bg-[#2f7d5b]/15 px-2.5 py-1 text-[11px] font-semibold text-[#2f7d5b] dark:text-[#6ee7b7]"><ArrowLeftRight size={12} /> Takasa açık</span>}
        {listing.deedCostPayer && <span className="rounded-full bg-[#3b82f6]/15 px-2.5 py-1 text-[11px] font-semibold text-[#93c5fd]">Tapu masrafı: {listing.deedCostPayer}</span>}
      </div>

      {loading ? <p className="mt-3 text-xs opacity-60">Teklifler yükleniyor...</p> : offers.length === 0 ? <p className="mt-3 text-xs opacity-60">Henüz teklif yok. İlk teklifi sen ver!</p> : (
        <ul className="mt-3 space-y-2.5">
          {offers.map((offer) => {
            const remaining = offer.status === 'active' ? formatRemaining(offer.expiresAt, now) : null;
            const live = offer.status === 'active' && remaining !== null;
            const mine = offer.userId === currentUserId;
            const label = offer.status === 'accepted' ? 'Kabul edildi' : offer.status === 'rejected' ? 'Reddedildi' : live ? `Kalan: ${remaining}` : 'Süresi doldu';
            const chip = offer.status === 'accepted' ? 'bg-[#f7d774] text-[#2b1d00]' : live ? 'bg-[#22c55e]/15 text-[#15803d] dark:text-[#4ade80]' : 'bg-black/10 text-[#68746b] dark:bg-white/10 dark:text-[#aab5ac]';
            const total = offer.amount + (offer.swapValue ?? 0);
            return (
              <li key={offer.id} className={`rounded-xl border p-3 ${live ? 'border-[#22c55e]/30' : 'border-black/5 opacity-75 dark:border-white/10'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#13264f] text-[11px] font-bold text-[#f7d774]">
                      {offer.avatarUrl ? <img src={offer.avatarUrl} alt="" className="h-full w-full object-cover" /> : offer.displayName.slice(0, 2).toLocaleUpperCase('tr-TR')}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{offer.displayName}{mine && <span className="ml-1.5 text-[10px] font-normal opacity-60">(sen)</span>}</p>
                      <p className="text-[11px] opacity-60">{offer.role === 'agent' ? 'Emlakçı' : 'Üye'}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold">{fmtTL(offer.isSwap ? total : offer.amount)}</p>
                    {offer.isSwap && <p className="text-[10px] opacity-60">nakit {fmtTL(offer.amount)} + takas {offer.swapValue ? fmtTL(offer.swapValue) : '—'}</p>}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${chip}`}><Clock size={11} /> {label}</span>
                  {offer.isSwap && <span className="flex items-center gap-1 rounded-full bg-[#3b82f6]/15 px-2.5 py-1 font-semibold text-[#2563eb] dark:text-[#93c5fd]"><ArrowLeftRight size={11} /> Takaslı teklif</span>}
                </div>

                {offer.isSwap && offer.swapVisible && (
                  <p className="mt-2 rounded-lg bg-black/5 p-2.5 text-xs leading-5 dark:bg-white/10">
                    <strong>Takas: </strong>
                    {offer.swapKind === 'realestate'
                      ? `${[offer.swapCity, offer.swapDistrict, offer.swapNeighborhood].filter(Boolean).join(' / ')} · Ada ${offer.swapAda} · Parsel ${offer.swapParsel}`
                      : offer.swapDescription}
                    {offer.swapValue ? ` · Biçilen değer ${fmtTL(offer.swapValue)}` : ''}
                  </p>
                )}
                {offer.message && <p className="mt-2 text-xs opacity-80">“{offer.message}”</p>}

                {live && (isOwner || mine) && (
                  <div className="mt-3 flex gap-2">
                    {isOwner && <>
                      <button type="button" disabled={busyId === offer.id} onClick={() => void act(offer.id, () => respondToOffer(offer.id, true))} className="flex items-center gap-1.5 rounded-full bg-[#22c55e] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"><Check size={14} /> Kabul et</button>
                      <button type="button" disabled={busyId === offer.id} onClick={() => void act(offer.id, () => respondToOffer(offer.id, false))} className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold disabled:opacity-60 dark:border-white/20">Reddet</button>
                    </>}
                    {mine && <button type="button" disabled={busyId === offer.id} onClick={() => void act(offer.id, () => withdrawOffer(offer.id))} className="rounded-full border border-black/15 px-4 py-2 text-xs font-semibold disabled:opacity-60 dark:border-white/20">Teklifi geri çek</button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="mt-3 text-xs text-[#b42345]" role="alert">{error}</p>}

      <div className="mt-4">
        {isOwner ? <p className="text-xs opacity-60">Bu sizin ilanınız. Gelen teklifleri buradan kabul veya reddedebilirsiniz.</p>
          : currentUserId ? <button type="button" onClick={() => setDialogOpen(true)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#f7d774] to-[#d6a73a] py-3 text-sm font-bold text-[#13264f]"><Gavel size={17} /> Süreli teklif ver</button>
          : <p className="text-xs opacity-60">Teklif vermek için giriş yapın.</p>}
      </div>

      {dialogOpen && <OfferDialog listing={listing} onClose={() => setDialogOpen(false)} onDone={() => { setDialogOpen(false); void load(); }} />}
    </section>
  );
}

function OfferDialog({ listing, onClose, onDone }: { listing: Listing; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState('');
  const [duration, setDuration] = useState(1440);
  const [message, setMessage] = useState('');
  const [isSwap, setIsSwap] = useState(false);
  const [swapKind, setSwapKind] = useState<'realestate' | 'other'>('realestate');
  const [place, setPlace] = useState({ city: '', district: '', neighborhood: '' });
  const [ada, setAda] = useState('');
  const [parsel, setParsel] = useState('');
  const [swapDescription, setSwapDescription] = useState('');
  const [swapValue, setSwapValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cash = Number(digits(amount) || 0);
  const swap = Number(digits(swapValue) || 0);
  const total = useMemo(() => cash + (isSwap ? swap : 0), [cash, swap, isSwap]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!isSwap && cash <= 0) { setError('Teklif tutarını girin.'); return; }
    if (isSwap) {
      if (swap <= 0) { setError('Takas için biçilen değeri girin.'); return; }
      if (swapKind === 'realestate' && (!place.city || !place.district || !place.neighborhood || !ada.trim() || !parsel.trim())) {
        setError('Takas edilecek gayrimenkul için il, ilçe, mahalle, ada ve parsel bilgilerini girin.');
        return;
      }
      if (swapKind === 'other' && swapDescription.trim().length < 3) { setError('Takas edilecek şeyi yazın.'); return; }
    }
    setBusy(true);
    try {
      await createOffer({
        listingId: listing.id, amount: cash, durationMinutes: duration, message: message.trim() || undefined, isSwap,
        swapKind: isSwap ? swapKind : undefined,
        swapCity: place.city, swapDistrict: place.district, swapNeighborhood: place.neighborhood,
        swapAda: ada.trim(), swapParsel: parsel.trim(),
        swapDescription: swapDescription.trim(), swapValue: isSwap ? swap : undefined,
      });
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Teklif gönderilemedi.');
    } finally {
      setBusy(false);
    }
  }

  const input = 'w-full rounded-xl border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none focus:border-[#d6ae68]';
  const label = 'block text-xs font-semibold text-[#aaa9b6]';

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Teklif ver">
      <form onSubmit={(event) => void submit(event)} className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl bg-[#14141d] p-6 text-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="text-xl font-black">Süreli teklif ver</h2><p className="mt-1 line-clamp-1 text-xs text-[#aaa9b6]">{listing.title} · İstenen: {fmtTL(listing.price)}</p></div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-full p-2 hover:bg-white/10"><X size={18} /></button>
        </div>

        <label className={label}>Nakit teklif tutarı (TL){isSwap && <span className="font-normal opacity-70"> — saf takas için 0 bırakabilirsin</span>}
          <input value={amount} onChange={(e) => setAmount(groupDigits(e.target.value))} inputMode="numeric" placeholder="Örn. 6.500.000" className={`${input} mt-1.5`} />
        </label>

        <label className={label}>Teklifin geçerlilik süresi
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={`${input} mt-1.5`}>
            {OFFER_DURATIONS.map((d) => <option key={d.minutes} value={d.minutes}>{d.label}</option>)}
          </select>
          <span className="mt-1 block text-[11px] font-normal text-[#777687]">Süre dolunca teklif otomatik geçersiz olur; ilanın altında kalan süre görünür.</span>
        </label>

        {listing.openToSwap && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
              <input type="checkbox" checked={isSwap} onChange={(e) => setIsSwap(e.target.checked)} className="h-4 w-4 accent-[#f7d774]" />
              <span className="flex items-center gap-1.5"><ArrowLeftRight size={15} className="text-[#f7d774]" /> Takaslı teklif vermek istiyorum</span>
            </label>

            {isSwap && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Takas türü">
                  {([['realestate', 'Gayrimenkul'], ['other', 'Emlak dışı (araç, vb.)']] as const).map(([value, text]) => (
                    <button key={value} type="button" role="radio" aria-checked={swapKind === value} onClick={() => setSwapKind(value)} className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${swapKind === value ? 'border-[#f7d774] bg-[#f7d774] text-[#13264f]' : 'border-white/15 text-[#c8d0e6]'}`}>{text}</button>
                  ))}
                </div>

                {swapKind === 'realestate' ? (
                  <>
                    <LocationPicker hideStreet theme="dark" title="Takas yapılacak yer" onChange={() => {}} onPartsChange={(parts) => setPlace({ city: parts.city, district: parts.district, neighborhood: parts.neighborhood })} />
                    <div className="grid grid-cols-2 gap-3">
                      <label className={label}>Ada<input value={ada} onChange={(e) => setAda(digits(e.target.value).slice(0, 8))} inputMode="numeric" placeholder="Ada no" className={`${input} mt-1.5`} /></label>
                      <label className={label}>Parsel<input value={parsel} onChange={(e) => setParsel(digits(e.target.value).slice(0, 8))} inputMode="numeric" placeholder="Parsel no" className={`${input} mt-1.5`} /></label>
                    </div>
                  </>
                ) : (
                  <label className={label}>Takas edilecek şey
                    <textarea value={swapDescription} onChange={(e) => setSwapDescription(e.target.value.slice(0, 500))} rows={3} placeholder="Örn. 2022 model araç, marka/model, km ve durumu" className={`${input} mt-1.5 resize-none`} />
                  </label>
                )}

                <label className={label}>Takas için biçilen değer (TL)
                  <input value={swapValue} onChange={(e) => setSwapValue(groupDigits(e.target.value))} inputMode="numeric" placeholder="Örn. 3.000.000" className={`${input} mt-1.5`} />
                </label>
                <p className="text-[11px] leading-4 text-[#777687]">Takas yeri, ada/parsel ve açıklama yalnızca ilan sahibine görünür; ilanın altında teklif sahibi, tutar ve biçilen değer görünür.</p>
              </div>
            )}
          </div>
        )}

        <label className={label}>Not <span className="font-normal opacity-70">(isteğe bağlı)</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 500))} rows={2} className={`${input} mt-1.5 resize-none`} />
        </label>

        <div className="flex items-center justify-between rounded-xl bg-[#f7d774]/10 px-4 py-3 text-sm"><span className="text-[#aaa9b6]">Toplam teklif değeri</span><strong className="text-[#f7d774]">{fmtTL(total)}</strong></div>
        {error && <p className="text-xs text-[#ffb5c5]" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f7d774] to-[#d6a73a] py-3.5 text-sm font-bold text-[#13264f] disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Gavel size={17} />} Teklifi gönder
        </button>
      </form>
    </div>
  );
}
