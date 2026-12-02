import { Check, ExternalLink, TrendingDown, TrendingUp } from 'lucide-react';
import type { CompetitorAnalysis } from '@/lib/real-estate/competitor-analysis';

const fmt = (value: number) => new Intl.NumberFormat('tr-TR').format(value);

export type CompetitorDecision = 'applied' | 'kept' | null;

function toHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** Rakip analizi sonucu: sıralama, emsaller ve kullanıcının onayına sunulan fiyat önerisi. */
export function CompetitorPricePanel({ result, askingPrice, decision, stale, onApply, onKeep }: {
  result: CompetitorAnalysis;
  askingPrice: number;
  decision: CompetitorDecision;
  stale: boolean;
  onApply: (price: number) => void;
  onKeep: () => void;
}) {
  const unit = result.isRent ? 'TL/ay' : 'TL';
  const changes = result.action !== 'keep';
  const Icon = result.action === 'lower' ? TrendingDown : TrendingUp;

  return (
    <div className="space-y-4 rounded-2xl border border-[#b9cbb9] bg-[#eef4ed] p-4 text-sm text-[#405847] dark:bg-white/5 dark:text-[#d7e3d8]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.14em] opacity-70">Rakip ilan analizi</p>
          <strong className="mt-1 block text-lg">{result.total} ilan içinde {result.rank}. sıra</strong>
          <p className="mt-0.5 text-xs opacity-80">{result.performanceLabel} · 1. sıra en uygun fiyatlı</p>
        </div>
        <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${result.reliable ? 'bg-white/70' : 'bg-[#f7d774] text-[#13264f]'}`}>
          {result.reliable ? `${result.count} emsal` : `Az veri (${result.count} emsal)`}
        </span>
      </div>

      {stale && <p className="rounded-xl bg-[#f7d774] px-3 py-2 text-xs font-semibold text-[#13264f]">Girdiğiniz bilgiler değişti. Güncel sonuç için analizi yeniden çalıştırın.</p>}

      <div className="grid grid-cols-3 gap-2 text-xs">
        <span className="rounded-xl bg-white/60 p-2 dark:bg-white/10"><b className="block text-sm">{fmt(result.askingUnit)}</b>sizin m² fiyatınız</span>
        <span className="rounded-xl bg-white/60 p-2 dark:bg-white/10"><b className="block text-sm">{fmt(result.medianUnit)}</b>bölge ortancası (özellik düzeltmeli)</span>
        <span className="rounded-xl bg-white/60 p-2 dark:bg-white/10"><b className="block text-sm">{fmt(result.p25Unit)} – {fmt(result.p75Unit)}</b>makul aralık (m²)</span>
      </div>

      <div className="rounded-xl bg-white p-3 dark:bg-white/10">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.1em] text-[#617663] dark:text-[#aab5ac]">
          {changes ? <Icon size={14} /> : <Check size={14} />} Fiyat önerisi
        </p>
        <p className="mt-2 text-xs leading-5">{result.verdict}</p>
        <p className="mt-2 text-base font-bold">
          {changes ? `${fmt(askingPrice)} → ${fmt(result.recommendedPrice)} ${unit}` : `${fmt(askingPrice)} ${unit}`}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {result.tiers.map((tier) => (
            <button key={tier.label} type="button" onClick={() => onApply(tier.price)}
              className="rounded-xl border border-black/10 px-2 py-2 text-left text-xs transition hover:border-[#405847] dark:border-white/10">
              <span className="block opacity-70">{tier.label}</span>
              <b className="text-sm">{fmt(tier.price)} {unit}</b>
            </button>
          ))}
        </div>
      </div>

      {decision === null ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold">Fiyatı siz karar verirsiniz. Hangisini onaylıyorsunuz?</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {changes && (
              <button type="button" onClick={() => onApply(result.recommendedPrice)}
                className="rounded-xl bg-[#405847] px-4 py-3 text-xs font-semibold text-white">
                Önerilen fiyatı onayla ({fmt(result.recommendedPrice)} {unit})
              </button>
            )}
            <button type="button" onClick={onKeep}
              className={`rounded-xl border px-4 py-3 text-xs font-semibold ${changes ? 'border-[#405847] text-[#405847] dark:text-[#d7e3d8]' : 'bg-[#405847] text-white'}`}>
              {changes ? `Kendi fiyatımda kalıyorum (${fmt(askingPrice)} ${unit})` : 'Fiyatı onayla'}
            </button>
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-xl bg-[#405847] px-3 py-2 text-xs font-semibold text-white">
          <Check size={14} /> {decision === 'applied' ? 'Önerilen fiyat forma uygulandı.' : 'Kendi fiyatınız onaylandı.'}
        </p>
      )}

      {result.listings.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold">Bulunan emsal ilanlar ({result.listings.length})</summary>
          <ul className="mt-2 space-y-1">
            {result.listings.map((item, index) => {
              const href = toHref(item.url);
              return (
                <li key={`${item.source}-${item.unitPrice}-${index}`} className="flex items-center justify-between gap-2 rounded-lg bg-white/60 px-3 py-1.5 dark:bg-white/10">
                  <span>{item.source}{item.m2 ? ` · ${item.m2} m²` : ''}</span>
                  <span className="flex items-center gap-2 font-semibold">
                    {fmt(item.unitPrice)} TL/m²
                    {href && <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${item.source} ilanını aç`}><ExternalLink size={12} /></a>}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <p className="text-[11px] leading-4 opacity-70">{result.note} Sonuç, arama motoru özetlerinden çıkarılan ön tahmindir; kesin karar öncesi güncel ilanları kontrol edin.</p>
    </div>
  );
}
