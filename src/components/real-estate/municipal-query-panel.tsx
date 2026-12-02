import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Landmark, X } from 'lucide-react';
import { LocationPicker } from '@/components/real-estate/location-picker';
import {
  NATIONAL_SERVICES, SERVICE_LABELS, buildAddressText, edevletSearchUrl, lookupMunicipal, provinceCoverage,
  type MunicipalService,
} from '@/lib/real-estate/municipal-queries';

const linkClass = 'flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#20202c] px-4 py-3 text-left text-sm text-white transition hover:border-[#f43f68]';

function ExternalLinkRow({ href, title, hint }: { href: string; title: string; hint?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      <span className="min-w-0"><span className="block font-semibold">{title}</span>{hint && <span className="mt-0.5 block text-[11px] font-normal text-[#aaa9b6]">{hint}</span>}</span>
      <ExternalLink size={15} className="shrink-0 text-[#ffb21a]" />
    </a>
  );
}

function ServiceRows({ items }: { items: MunicipalService[] }) {
  return <>{items.map((item) => <ExternalLinkRow key={item.url} href={item.url} title={`${item.name} · ${SERVICE_LABELS[item.kind]}`} />)}</>;
}

/** Belediye rayiç bedel ve imar durumu sorgu rehberi: seçilen il/ilçe/mahalle/ada/parsel için resmi sorgu bağlantıları. */
export function MunicipalQueryPanel({ onClose }: { onClose: () => void }) {
  const [parts, setParts] = useState({ city: '', district: '', neighborhood: '' });
  const [ada, setAda] = useState('');
  const [parsel, setParsel] = useState('');
  const [copied, setCopied] = useState(false);
  const coverage = useMemo(() => provinceCoverage(), []);
  const verifiedCount = coverage.filter((item) => item.verified).length;

  const imar = useMemo(() => lookupMunicipal(parts.city, parts.district, ['imar', 'eimar']), [parts.city, parts.district]);
  const rayic = useMemo(() => lookupMunicipal(parts.city, parts.district, ['arsaDeger']), [parts.city, parts.district]);
  const place = parts.district || parts.city;
  const ready = Boolean(parts.city && parts.district);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(buildAddressText({ ...parts, ada, parsel }));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { /* pano erişimi yok */ }
  }

  const input = 'w-full rounded-xl border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none focus:border-[#f43f68]';

  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center overflow-y-auto bg-[#08080d]/85 px-4 py-16 backdrop-blur-md">
      <div className="relative w-full max-w-3xl rounded-3xl border border-white/10 bg-[#14141d] shadow-2xl">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] transition hover:border-[#f43f68] hover:text-white" aria-label="Kapat"><X size={16} /></button>
        <div className="space-y-6 p-6 text-white sm:p-8">
          <div className="pr-10">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-[#ffb21a]"><Landmark size={14} /> Resmi sorgular</p>
            <h2 className="mt-2 text-2xl font-bold">Belediye rayiç bedel ve imar durumu</h2>
            <p className="mt-1 text-xs text-[#aaa9b6]">İl, ilçe, mahalle, ada ve parseli seç; ilgili resmi sorgu sayfalarını gör.</p>
          </div>

          <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[.02] p-4">
            <LocationPicker hideStreet theme="dark" title="Taşınmazın yeri" onChange={() => {}} onPartsChange={(next) => setParts({ city: next.city, district: next.district, neighborhood: next.neighborhood })} />
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[#aaa9b6]">Ada<input value={ada} onChange={(e) => setAda(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" placeholder="Ada no" className={`${input} mt-1.5`} /></label>
              <label className="block text-xs font-semibold text-[#aaa9b6]">Parsel<input value={parsel} onChange={(e) => setParsel(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" placeholder="Parsel no" className={`${input} mt-1.5`} /></label>
            </div>
            <button type="button" onClick={() => void copyAddress()} disabled={!ready}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-xs font-semibold text-[#c8d0e6] transition hover:border-white/30 disabled:opacity-40">
              {copied ? <><Check size={14} /> Kopyalandı</> : <><Copy size={14} /> Konum ve ada/parsel bilgisini kopyala (sorgu formuna yapıştırmak için)</>}
            </button>
          </div>

          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-[.14em] text-[#ffb21a]">İmar durumu</h3>
            <ExternalLinkRow href={NATIONAL_SERVICES.ePlan.url} title="e-Plan imar durum sorgulaması (tüm Türkiye)" hint="Bakanlık servisi. İl, ilçe, mahalle, ada ve parsel ile sorgulanır; bilgi amaçlıdır." />
            {imar.forDistrict.length > 0 && <ServiceRows items={imar.forDistrict} />}
            {ready && imar.forDistrict.length === 0 && <p className="rounded-xl bg-[#20202c] p-3 text-xs leading-5 text-[#c2c1cc]">{place} için bu rehberde doğrulanmış bir belediye imar servisi yok. Bu, belediyenin sunmadığı anlamına gelmez; aşağıdaki e-Devlet aramasıyla kontrol edebilirsin.</p>}
            {ready && <ExternalLinkRow href={edevletSearchUrl(`${parts.district} imar durum`)} title={`e-Devlet'te "${parts.district} imar durum" ara`} hint="Belediyenin e-Devlet'te imar hizmeti varsa sonuçlarda çıkar." />}
            <ExternalLinkRow href={NATIONAL_SERVICES.parcel.url} title="TKGM Parsel Sorgu" hint="Parselin konumu, yüzölçümü ve niteliği." />
            {imar.otherInProvince.length > 0 && (
              <details className="text-xs text-[#c2c1cc]">
                <summary className="cursor-pointer font-semibold">{parts.city} ilinde doğrulanan diğer belediyeler ({imar.otherInProvince.length})</summary>
                <div className="mt-2 space-y-2"><ServiceRows items={imar.otherInProvince} /></div>
              </details>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-[.14em] text-[#ffb21a]">Rayiç bedel</h3>
            {rayic.forDistrict.length > 0 && <ServiceRows items={rayic.forDistrict} />}
            {ready && <ExternalLinkRow href={edevletSearchUrl(`${parts.district} arsa metrekare birim değeri`)} title={`e-Devlet'te "${parts.district} arsa metrekare birim değeri" ara`} hint="Belediye sunuyorsa mahalle, cadde/sokak ve yıl seçilerek m² rayiç değeri görülür." />}
            <ExternalLinkRow href={edevletSearchUrl('emlak vergisi bildirim sureti rayiç bedel')} title="Emlak Vergisi Bildirim Sureti / Rayiç Bedel (e-Devlet)" hint="Taşınmazın maliki olarak e-Devlet girişiyle, ada/parsel bazlı kendi taşınmazının değeri." />
            <p className="rounded-xl bg-[#20202c] p-3 text-xs leading-5 text-[#c2c1cc]">
              Ada/parsel ile herkesin sorgulayabildiği ulusal bir rayiç bedel servisi yoktur. Belediyelerin e-Devlet'teki arsa m² birim değeri sorgusu mahalle, cadde/sokak ve yıl ile çalışır.
              Tapu veya kredi gibi resmi işlemlerde belediyeden alınan imzalı "rayiç bedel yazısı" esas alınır.
            </p>
          </section>

          <details className="text-sm">
            <summary className="cursor-pointer text-xs font-bold uppercase tracking-[.14em] text-[#ffb21a]">81 il kapsama durumu ({verifiedCount} ilde doğrulanmış belediye hizmeti var)</summary>
            <p className="mt-3 text-xs leading-5 text-[#aaa9b6]">Doğrulanan hizmetler e-Devlet Kapısı arama sonuçlarından derlendi. "Doğrulanmadı" olan illerde belediyelerin servisi olabilir; e-Plan tüm iller için kullanılabilir.</p>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {coverage.map((item) => (
                <li key={item.province} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs">
                  <span className="font-semibold">{item.province}</span>
                  {item.verified
                    ? <span className="rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[10px] font-bold text-[#4ade80]">{item.imarCount > 0 ? `${item.imarCount} imar` : ''}{item.imarCount > 0 && item.arsaDegerCount > 0 ? ' · ' : ''}{item.arsaDegerCount > 0 ? `${item.arsaDegerCount} rayiç` : ''}</span>
                    : <a href={edevletSearchUrl(`${item.province} imar durum`)} target="_blank" rel="noopener noreferrer" className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#aaa9b6] hover:text-white">Doğrulanmadı · ara</a>}
                </li>
              ))}
            </ul>
          </details>

          <p className="text-[11px] leading-4 text-[#777687]">Bu bölüm resmi sorgu sayfalarına yönlendirir; sonuçları EMLAKTAKAZAN üretmez veya garanti etmez. Resmi işlemlerde ilgili belediyeden alınan belge esas alınır.</p>
        </div>
      </div>
    </div>
  );
}
