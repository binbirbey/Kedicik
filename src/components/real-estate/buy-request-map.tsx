import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { roleColor, ROLE_COLORS } from '@/components/real-estate/site-member-map';
import { formatBudget, formatExpiry } from '@/lib/real-estate/buy-requests';
import type { SeekerMapData, SeekerPoint } from '@/lib/real-estate/buy-request-map';

const LABEL_MIN_ZOOM = 9;

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toLocaleUpperCase('tr-TR')).join('') || '?';
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Güvenlik: kullanıcı verisi HTML olarak değil, DOM düğümü (textContent) olarak eklenir. */
function buildSeekerIcon(point: SeekerPoint): L.DivIcon {
  const { seeker, request } = point;
  const color = roleColor(seeker.role);
  const root = document.createElement('div');
  root.style.cssText = 'position:relative;width:44px;height:44px;cursor:pointer';

  const ring = document.createElement('div');
  ring.style.cssText = `width:44px;height:44px;border-radius:50%;border:3px solid ${color};background:#1c1c28;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#fff;font:700 13px system-ui,sans-serif;box-sizing:border-box;box-shadow:0 2px 10px rgba(0,0,0,.6)`;
  const showInitials = () => { ring.replaceChildren(document.createTextNode(initials(seeker.displayName))); };
  if (seeker.avatarUrl) {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.style.cssText = 'width:100%;height:100%;object-fit:cover';
    img.onerror = showInitials;
    img.src = seeker.avatarUrl;
    ring.appendChild(img);
  } else {
    showInitials();
  }
  root.appendChild(ring);

  const label = document.createElement('div');
  label.className = 'seeker-label';
  label.style.cssText = 'position:absolute;left:50px;top:2px;max-width:170px;padding:4px 8px;border-radius:10px;background:#fff;color:#1b241e;font:600 11px/1.3 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  const strong = document.createElement('b');
  strong.textContent = request.listing_mode;
  label.appendChild(strong);
  label.appendChild(document.createTextNode(` · ${shorten(request.description || point.place, 40)}`));
  root.appendChild(label);

  return L.divIcon({ html: root, className: '', iconSize: [44, 44], iconAnchor: [22, 22] });
}

function buildPopup(point: SeekerPoint, onOpenProfile: (userId: string) => void): HTMLElement {
  const { seeker, request } = point;
  const box = document.createElement('div');
  box.style.cssText = 'min-width:200px;max-width:260px;font:12px/1.45 system-ui,sans-serif;color:#1b241e';
  const add = (tag: string, text: string, css = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (css) el.style.cssText = css;
    box.appendChild(el);
    return el;
  };
  add('div', seeker.displayName, 'font-weight:700;font-size:14px');
  add('div', seeker.role === 'agent' ? 'Emlakçı' : 'Üye', 'opacity:.6;margin-bottom:6px');
  add('div', [request.listing_mode, request.property_type].filter(Boolean).join(' · '), 'font-weight:600');
  if (request.max_budget > 0) add('div', `Bütçe: ${formatBudget(request.max_budget)}`);
  add('div', `Bölge: ${point.place}`);
  if (request.description) add('p', request.description, 'margin:8px 0 0;white-space:pre-wrap');
  add('div', `Son tarih: ${formatExpiry(request.expires_at)}`, 'margin-top:8px;opacity:.6;font-size:11px');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Profili aç';
  button.style.cssText = 'margin-top:10px;width:100%;padding:8px;border:0;border-radius:10px;background:#f43f68;color:#fff;font-weight:700;cursor:pointer';
  button.onclick = () => onOpenProfile(seeker.id);
  box.appendChild(button);
  return box;
}

export function BuyRequestMap({ data, onOpenProfile }: { data: SeekerMapData; onOpenProfile: (userId: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const fittedRef = useRef(false);
  const openRef = useRef(onOpenProfile);
  openRef.current = onOpenProfile;
  const [mode, setMode] = useState('');

  const modes = useMemo(() => Array.from(new Set(data.points.map((point) => point.request.listing_mode))), [data.points]);
  const shown = useMemo(() => (mode ? data.points.filter((point) => point.request.listing_mode === mode) : data.points), [data.points, mode]);

  useEffect(() => {
    const element = container.current;
    if (!element || mapRef.current) return;
    const map = L.map(element, { center: [39.0, 35.5], zoom: 6, minZoom: 5, zoomControl: true, attributionControl: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap katkıda bulunanları' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const syncLabels = () => element.classList.toggle('labels-off', map.getZoom() < LABEL_MIN_ZOOM);
    map.on('zoomend', syncLabels);
    syncLabels();
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    for (const point of shown) {
      L.marker([point.lat, point.lng], { icon: buildSeekerIcon(point), title: point.seeker.displayName })
        .bindPopup(buildPopup(point, (id) => openRef.current(id)), { maxWidth: 280 })
        .addTo(layer);
    }
    if (!fittedRef.current && shown.length > 0) {
      fittedRef.current = true;
      map.fitBounds(L.latLngBounds(shown.map((point) => [point.lat, point.lng] as [number, number])), { padding: [40, 40], maxZoom: 10 });
    }
  }, [shown]);

  return (
    <div>
      <style>{'.seeker-map.labels-off .seeker-label{display:none}'}</style>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#aaa9b6]"><strong className="text-white">{shown.length}</strong> arayış haritada{data.unplaced.length > 0 && <> · <strong className="text-white">{data.unplaced.length}</strong> arayış belirli bir yer içermiyor</>}</p>
        {modes.length > 1 && (
          <select value={mode} onChange={(event) => setMode(event.target.value)} aria-label="Arayış tipine göre filtrele"
            className="rounded-xl border border-white/10 bg-[#20202c] px-3 py-2 text-xs font-semibold text-white outline-none">
            <option value="">Tüm arayışlar</option>
            {modes.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        )}
      </div>
      <div ref={container} className="seeker-map h-[420px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d13]" role="application" aria-label="Arayış haritası" />
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#aaa9b6]">
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border-2 border-white/80" style={{ background: ROLE_COLORS.agent }} />Emlakçı</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border-2 border-white/80" style={{ background: ROLE_COLORS.owner }} />Mülk sahibi</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border-2 border-white/80" style={{ background: ROLE_COLORS.visitor }} />Üye</li>
      </ul>
      <p className="mt-2 text-[11px] leading-4 text-[#777687]">Simge, arayışı giren kişinin profil fotoğrafıdır ve arayışın seçtiği bölgeye yerleşir. Yakınlaştırınca açıklama yanında görünür; simgeye dokunarak ayrıntıyı ve profili açabilirsin.</p>
    </div>
  );
}
