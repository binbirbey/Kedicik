import { useCallback, useEffect, useMemo, useState } from 'react';
import { Handshake, Loader2 } from 'lucide-react';
import { fetchOwnedListings, type OwnedListing } from '@/lib/real-estate/owner-listings';
import {
  MODEL_LABELS, endPartnership, fetchMyPartnerships, partnershipErrorMessage, respondPartnership, revisePartnership,
  type Partnership,
} from '@/lib/real-estate/partnerships';
import { PartnershipCreateDialog } from '@/components/real-estate/partnership-create-dialog';

const STATUS_LABELS: Record<Partnership['status'], string> = {
  pending: 'Yanıt bekliyor', active: 'Aktif', declined: 'Reddedildi', cancelled: 'Geri çekildi', ended: 'Sona erdi',
};
const fmtPercent = (value: number) => `%${Number.isInteger(value) ? value : value.toFixed(2)}`;
const btn = 'rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-50';

function PartnershipCard({ item, busy, onRespond, onRevise, onEnd }: {
  item: Partnership; busy: boolean;
  onRespond: (accept: boolean) => void; onRevise: (senderPercent: number) => void; onEnd: () => void;
}) {
  const [revising, setRevising] = useState(false);
  const [mine, setMine] = useState(String(item.myPercent));
  const mineNumber = Number(mine);
  const mineValid = Number.isFinite(mineNumber) && mineNumber >= 5 && mineNumber <= 95;

  return (
    <li className="rounded-2xl border border-white/10 bg-[#20202c] p-4 text-sm text-white">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{item.listingTitle}</p>
          <p className="text-[11px] text-[#aaa9b6]">{item.listingCity} / {item.listingDistrict}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'active' ? 'bg-[#22c55e]/15 text-[#4ade80]' : item.status === 'pending' ? 'bg-[#ffb21a]/15 text-[#ffb21a]' : 'bg-white/10 text-[#aaa9b6]'}`}>{STATUS_LABELS[item.status]}</span>
      </div>
      <p className="mt-3 text-xs text-[#c2c1cc]">
        {item.role === 'sender' ? 'Ortağınız' : 'İlanı gönderen'}: <b className="text-white">{item.otherName}</b>{item.otherOffice ? ` · ${item.otherOffice}` : ''}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <span className="rounded-xl bg-white/5 p-2"><b className="block text-sm">{fmtPercent(item.myPercent)}</b>sizin payınız</span>
        <span className="rounded-xl bg-white/5 p-2"><b className="block text-sm">{fmtPercent(100 - item.myPercent)}</b>{item.otherName} payı</span>
      </div>
      <p className="mt-2 text-[11px] text-[#aaa9b6]">
        {MODEL_LABELS[item.model]}{item.serviceFeePercent !== null ? ` · Hizmet bedeli %${item.serviceFeePercent}` : ''}{item.revisionCount > 0 ? ` · ${item.revisionCount} revize` : ''}
      </p>
      {item.message && <p className="mt-2 rounded-xl bg-white/5 p-2 text-xs leading-5 text-[#c2c1cc]">{item.message}</p>}

      {item.status === 'pending' && item.awaitingMe && (
        <div className="mt-3 space-y-2">
          <p className="text-[11px] text-[#ffb21a]">{item.revisionCount > 0 ? 'Karşı taraf oranı revize etti. Onayınızı bekliyor.' : 'Ortaklık isteğini yanıtlayın.'}</p>
          {revising ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[11px] text-[#aaa9b6]">Sizin payınız (%)
                <input value={mine} onChange={(e) => setMine(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} inputMode="decimal" className="mt-1 block w-24 rounded-lg border border-white/10 bg-[#14141d] px-3 py-2 text-sm text-white outline-none focus:border-[#f43f68]" />
              </label>
              <button disabled={busy || !mineValid} onClick={() => onRevise(item.role === 'sender' ? mineNumber : 100 - mineNumber)} className={`${btn} bg-[#ffb21a] text-[#2b1d00]`}>Revize teklifini gönder</button>
              <button disabled={busy} onClick={() => setRevising(false)} className={`${btn} bg-white/5`}>Vazgeç</button>
              {!mineValid && <span className="w-full text-[11px] text-[#ffb5c5]">Pay %5 ile %95 arasında olmalı.</span>}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => onRespond(true)} className={`${btn} bg-[#4ade80] text-[#052e16]`}>Onayla</button>
              <button disabled={busy} onClick={() => setRevising(true)} className={`${btn} bg-[#ffb21a]/20 text-[#ffb21a]`}>Oranı revize et</button>
              <button disabled={busy} onClick={() => onRespond(false)} className={`${btn} bg-[#f43f68]/15 text-[#f43f68]`}>Reddet</button>
            </div>
          )}
        </div>
      )}
      {item.status === 'pending' && item.proposedByMe && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-[11px] text-[#aaa9b6]">Karşı tarafın onayı bekleniyor.</p>
          <button disabled={busy} onClick={onEnd} className={`${btn} bg-white/5`}>İsteği geri çek</button>
        </div>
      )}
      {item.status === 'active' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-[11px] text-[#4ade80]">İlan {item.role === 'sender' ? item.otherName : 'sizin'} üzerinden yürütülüyor.</p>
          <button disabled={busy} onClick={() => { if (window.confirm('Ortaklık sona erdirilsin mi? İlan tekrar ilan sahibi üzerinden devam eder.')) onEnd(); }} className={`${btn} bg-[#f43f68]/15 text-[#f43f68]`}>Ortaklığı bitir</button>
        </div>
      )}
    </li>
  );
}

/** Emlakçı profilinde: ortaklık kur, gelen/giden istekleri yönet, aktif ortaklıkları gör. */
export function PartnershipSection({ userId }: { userId: string }) {
  const [items, setItems] = useState<Partnership[]>([]);
  const [listings, setListings] = useState<OwnedListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [createFor, setCreateFor] = useState<OwnedListing | null>(null);

  const load = useCallback(async () => {
    try {
      const [partnerships, owned] = await Promise.all([fetchMyPartnerships(), fetchOwnedListings(userId)]);
      setItems(partnerships);
      setListings(owned);
      setMessage('');
    } catch {
      setMessage('Ortaklıklar yüklenemedi. Sayfayı yenileyip tekrar deneyin.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  async function run(id: string, action: () => Promise<void>, failText: string) {
    setBusyId(id);
    setMessage('');
    try { await action(); await load(); } catch (cause) { setMessage(partnershipErrorMessage(cause, failText)); } finally { setBusyId(null); }
  }

  const openByListing = useMemo(() => new Map(items.filter((i) => i.status === 'pending' || i.status === 'active').map((i) => [i.listingId, i])), [items]);
  const eligible = listings.filter((l) => l.approval_status === 'approved' && l.status === 'active');
  const awaiting = items.filter((i) => i.awaitingMe);
  const waitingOthers = items.filter((i) => i.status === 'pending' && i.proposedByMe);
  const active = items.filter((i) => i.status === 'active');
  const history = items.filter((i) => ['declined', 'cancelled', 'ended'].includes(i.status));

  const renderCard = (item: Partnership) => (
    <PartnershipCard key={item.id} item={item} busy={busyId === item.id}
      onRespond={(accept) => void run(item.id, () => respondPartnership(item.id, accept), 'İşlem yapılamadı.')}
      onRevise={(senderPercent) => void run(item.id, () => revisePartnership(item.id, senderPercent), 'Revize gönderilemedi.')}
      onEnd={() => void run(item.id, () => endPartnership(item.id), 'İşlem yapılamadı.')} />
  );

  return (
    <div className="rounded-3xl border border-white/10 bg-[#171720] p-6 text-white">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-[#ffb21a]"><Handshake size={14} /> Ortaklık</p>
      <h2 className="mt-1 text-2xl font-bold">Referral ve ortak çalışma</h2>
      <p className="mt-2 text-sm text-[#aaa9b6]">Onaylı ilanını kayıtlı başka bir emlakçıya ortaklığa aç. Çift taraflı onaydan sonra ilan atadığın emlakçı üzerinden devam eder ve ilanda ortaklık görünür.</p>
      {message && <p role="alert" className="mt-4 rounded-xl bg-[#f43f68]/15 px-4 py-3 text-sm text-[#ffb5c5]">{message}</p>}
      {loading && <p className="mt-4 flex items-center gap-2 text-sm text-[#aaa9b6]"><Loader2 size={15} className="animate-spin" /> Yükleniyor...</p>}

      {!loading && (
        <div className="mt-5 space-y-6">
          <section>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[.14em] text-[#ffb21a]">Ortaklık kur</h3>
            {eligible.length === 0 ? <p className="rounded-xl bg-[#20202c] p-3 text-xs text-[#aaa9b6]">Ortaklığa açabileceğin onaylı ve yayında bir ilanın yok.</p> : (
              <ul className="space-y-2">
                {eligible.map((listing) => {
                  const open = openByListing.get(listing.id);
                  return (
                    <li key={listing.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#20202c] px-4 py-3">
                      <span className="min-w-0 truncate text-sm font-semibold">{listing.title}</span>
                      {open ? <span className="text-[11px] text-[#aaa9b6]">{STATUS_LABELS[open.status]} · {open.otherName}</span>
                        : <button onClick={() => setCreateFor(listing)} className={`${btn} bg-[#ffb21a] text-[#2b1d00]`}>Ortaklık kur</button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {awaiting.length > 0 && <section><h3 className="mb-2 text-xs font-bold uppercase tracking-[.14em] text-[#ffb21a]">Yanıtımı bekleyenler ({awaiting.length})</h3><ul className="space-y-3">{awaiting.map(renderCard)}</ul></section>}
          {waitingOthers.length > 0 && <section><h3 className="mb-2 text-xs font-bold uppercase tracking-[.14em] text-[#ffb21a]">Gönderdiğim, onay bekleyen ({waitingOthers.length})</h3><ul className="space-y-3">{waitingOthers.map(renderCard)}</ul></section>}
          {active.length > 0 && <section><h3 className="mb-2 text-xs font-bold uppercase tracking-[.14em] text-[#4ade80]">Aktif ortaklıklar ({active.length})</h3><ul className="space-y-3">{active.map(renderCard)}</ul></section>}
          {history.length > 0 && <details><summary className="cursor-pointer text-xs font-bold uppercase tracking-[.14em] text-[#aaa9b6]">Geçmiş ({history.length})</summary><ul className="mt-3 space-y-3">{history.map(renderCard)}</ul></details>}
          {items.length === 0 && <p className="text-xs text-[#aaa9b6]">Henüz ortaklık kaydın yok.</p>}
          <p className="text-[11px] leading-4 text-[#777687]">Oranlar, tahsil edilen hizmet bedelinin emlakçılar arasındaki paylaşımını gösterir. EMLAKTAKAZAN ödeme almaz veya dağıtmaz; paylaşım tarafların kendi aralarında yapılır. Hizmet bedeli ve komisyon konusundaki yasal düzenlemelere uymak emlakçıların sorumluluğundadır.</p>
        </div>
      )}

      {createFor && <PartnershipCreateDialog listing={createFor} onClose={() => setCreateFor(null)} onCreated={() => void load()} />}
    </div>
  );
}
