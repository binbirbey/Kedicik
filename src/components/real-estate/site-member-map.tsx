import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { MapMember, MapVisitor } from '@/lib/real-estate/member-map';

export const ONLINE_COLOR = '#22c55e';
export const ROLE_COLORS: Record<string, string> = { agent: '#ef4444', owner: '#f59e0b', visitor: '#3b82f6' };
const VISITOR_COLOR = '#94a3b8';

export function roleColor(role: string): string {
  return ROLE_COLORS[role] ?? ROLE_COLORS.visitor;
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toLocaleUpperCase('tr-TR')).join('') || '?';
}

/** Güvenlik: kullanıcı verisi HTML olarak değil, DOM düğümü olarak eklenir. */
function buildMemberIcon(member: MapMember): L.DivIcon {
  const color = member.online ? ONLINE_COLOR : roleColor(member.role);
  const root = document.createElement('div');
  root.style.cssText = 'position:relative;width:40px;height:40px;cursor:pointer';

  const ring = document.createElement('div');
  ring.style.cssText = `width:40px;height:40px;border-radius:50%;border:3px solid ${color};background:#1c1c28;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#fff;font:700 12px system-ui,sans-serif;box-sizing:border-box;box-shadow:${member.online ? `0 0 0 4px ${ONLINE_COLOR}40,0 0 16px ${ONLINE_COLOR}` : '0 2px 8px rgba(0,0,0,.55)'}`;
  const showInitials = () => { ring.replaceChildren(document.createTextNode(initials(member.displayName))); };
  if (member.avatarUrl) {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.style.cssText = 'width:100%;height:100%;object-fit:cover';
    img.onerror = showInitials;
    img.src = member.avatarUrl;
    ring.appendChild(img);
  } else {
    showInitials();
  }
  root.appendChild(ring);

  if (member.online) {
    const badge = document.createElement('span');
    badge.style.cssText = `position:absolute;right:-2px;bottom:-2px;width:13px;height:13px;border-radius:50%;background:${roleColor(member.role)};border:2px solid #fff;box-sizing:border-box`;
    root.appendChild(badge);
  }
  return L.divIcon({ html: root, className: '', iconSize: [40, 40], iconAnchor: [20, 20] });
}

function textNode(text: string): HTMLElement {
  const el = document.createElement('span');
  el.textContent = text;
  return el;
}

const LEGEND: Array<{ color: string; label: string }> = [
  { color: ONLINE_COLOR, label: 'Çevrimiçi' },
  { color: ROLE_COLORS.agent, label: 'Emlakçı' },
  { color: ROLE_COLORS.owner, label: 'Mülk sahibi' },
  { color: ROLE_COLORS.visitor, label: 'Kullanıcı' },
  { color: VISITOR_COLOR, label: 'Kayıtsız ziyaretçi' },
];

export function SiteMemberMap({ members, visitors, onOpenProfile }: {
  members: MapMember[];
  visitors: MapVisitor[];
  onOpenProfile: (userId: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const openRef = useRef(onOpenProfile);
  openRef.current = onOpenProfile;
  const [onlineOnly, setOnlineOnly] = useState(false);

  useEffect(() => {
    if (!container.current || mapRef.current) return;
    const map = L.map(container.current, { center: [39.0, 35.5], zoom: 6, minZoom: 5, zoomControl: true, attributionControl: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap katkıda bulunanları' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const shownMembers = useMemo(() => (onlineOnly ? members.filter((m) => m.online) : members), [members, onlineOnly]);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const visitor of visitors) {
      L.circleMarker([visitor.lat, visitor.lng], { radius: 6, color: '#fff', weight: 2, fillColor: VISITOR_COLOR, fillOpacity: 0.95 })
        .bindTooltip(textNode(`Kayıtsız ziyaretçi${visitor.city ? ` · ${visitor.city}` : ''}`))
        .addTo(layer);
    }

    // Çevrimdışılar altta, çevrimiçiler üstte çizilsin.
    [...shownMembers].sort((a, b) => Number(a.online) - Number(b.online)).forEach((member) => {
      const place = [member.neighborhood, member.district, member.city].filter(Boolean).join(' / ');
      L.marker([member.lat, member.lng], { icon: buildMemberIcon(member), zIndexOffset: member.online ? 1000 : 0, title: member.displayName })
        .bindTooltip(textNode(`${member.displayName} · ${place}`), { direction: 'top', offset: [0, -18] })
        .on('click', () => openRef.current(member.id))
        .addTo(layer);
    });
  }, [shownMembers, visitors]);

  const onlineCount = members.filter((m) => m.online).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#aaa9b6]">
          <strong className="text-white">{members.length}</strong> üye haritada · <strong className="text-[#4ade80]">{onlineCount}</strong> çevrimiçi · <strong className="text-white">{visitors.length}</strong> kayıtsız ziyaretçi
        </p>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#c8d0e6]">
          <input type="checkbox" checked={onlineOnly} onChange={(event) => setOnlineOnly(event.target.checked)} className="h-3.5 w-3.5 accent-[#22c55e]" />
          Yalnızca çevrimiçi
        </label>
      </div>
      <div ref={container} className="h-[360px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d13]" role="application" aria-label="Üye ve ziyaretçi haritası" />
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#aaa9b6]">
        {LEGEND.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border-2 border-white/80" style={{ background: item.color }} />{item.label}</li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-4 text-[#777687]">Konumlar kayıt sırasında seçilen mahalleye göre yaklaşık gösterilir. Bir simgeye dokunarak üyenin profilini açabilirsin.</p>
    </div>
  );
}
