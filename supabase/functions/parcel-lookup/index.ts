export {};

declare const Deno: {
  serve: (handler: (request: Request) => Response | Promise<Response>) => void;
  env: { get: (name: string) => string | undefined };
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const TKGM_CBS_BASE = "https://cbsapi.tkgm.gov.tr/megsiswebapi.v3.1/api";
const TKGM_IL_LISTE_URL = "https://parselsorgu.tkgm.gov.tr/app/modules/administrativeQuery/data/ilListe.json";

interface TkgmCoordinate { lat: number; lng: number; }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase("tr-TR").replace(/ı/g, "i");
}

function extractCenter(geometry: unknown): TkgmCoordinate | null {
  if (!geometry || typeof geometry !== "object") return null;
  const geom = geometry as Record<string, unknown>;
  if (geom.type === "Feature") return extractCenter(geom.geometry);
  const type = geom.type as string | undefined;
  const coords = geom.coordinates;
  if (!coords) return null;

  if (type === "Point" && Array.isArray(coords) && coords.length >= 2) {
    return { lng: Number(coords[0]), lat: Number(coords[1]) };
  }

  let rings: number[][][] = [];
  if (type === "Polygon" && Array.isArray(coords)) {
    rings = coords as number[][][];
  } else if (type === "MultiPolygon" && Array.isArray(coords)) {
    const polys = coords as number[][][][];
    rings = polys[0] ?? [];
  } else {
    return null;
  }

  const ring = rings[0];
  if (!Array.isArray(ring) || ring.length === 0) return null;
  let latSum = 0, lngSum = 0, validPoints = 0;
  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    lngSum += lng;
    latSum += lat;
    validPoints += 1;
  }
  return validPoints ? { lat: latSum / validPoints, lng: lngSum / validPoints } : null;
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, {
    ...init,
    headers: { "Accept": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function parseGeoJsonFeatures(data: unknown): { id: number; text: string }[] {
  if (!data || typeof data !== "object") return [];
  const obj = data as Record<string, unknown>;
  const features = obj.features;
  if (!Array.isArray(features)) return [];
  return features
    .map((f) => {
      const props = (f as Record<string, unknown>)?.properties as Record<string, unknown> | undefined;
      if (!props) return null;
      const id = Number(props.id);
      const text = String(props.text ?? props.ad ?? "");
      if (!id || !text) return null;
      return { id, text };
    })
    .filter((x): x is { id: number; text: string } => x !== null);
}

async function findIlId(cityName: string): Promise<number | null> {
  const data = await fetchJson(TKGM_IL_LISTE_URL);
  const list = parseGeoJsonFeatures(data);
  const target = normalizeName(cityName);
  const match = list.find((il) => normalizeName(il.text) === target);
  return match?.id ?? null;
}

async function findIlceId(ilId: number, districtName: string): Promise<number | null> {
  const data = await fetchJson(`${TKGM_CBS_BASE}/idariYapi/ilceListe/${ilId}`);
  const list = parseGeoJsonFeatures(data);
  const target = normalizeName(districtName);
  const match = list.find((ilce) => normalizeName(ilce.text) === target);
  return match?.id ?? null;
}

async function findMahalleId(ilceId: number, neighborhoodName: string): Promise<{ id: number; ad: string } | null> {
  const data = await fetchJson(`${TKGM_CBS_BASE}/idariYapi/mahalleListe/${ilceId}`);
  const list = parseGeoJsonFeatures(data);
  const target = normalizeName(neighborhoodName);
  const match = list.find((m) => normalizeName(m.text) === target);
  return match ? { id: match.id, ad: match.text } : null;
}

async function resolveMahalleId(city: string, district: string, neighborhood: string): Promise<number | null> {
  const ilId = await findIlId(city);
  if (!ilId) return null;
  const ilceId = await findIlceId(ilId, district);
  if (!ilceId) return null;
  const mahalle = await findMahalleId(ilceId, neighborhood);
  return mahalle?.id ?? null;
}

interface ParcelProperties {
  adaNo?: string;
  parselNo?: string;
  mahalleAd?: string;
  ilAd?: string;
  ilceAd?: string;
  nitelik?: string;
  alan?: string;
}

async function queryParcel(mahalleId: number, ada: string, parsel: string): Promise<{ coordinates: TkgmCoordinate | null; geometry: unknown; properties: ParcelProperties | null } | null> {
  const url = `${TKGM_CBS_BASE}/parsel/${mahalleId}/${ada}/${parsel}`;
  const data = await fetchJson(url) as Record<string, unknown>;
  if (data?.Message) return null;
  const feature = data?.type === "Feature" ? data : null;
  const geometry = data?.geometry ?? data?.geom ?? feature?.geometry ?? null;
  const properties = (data?.properties ?? feature?.properties ?? null) as ParcelProperties | null;
  const center = extractCenter(geometry);
  if (center) return { coordinates: center, geometry, properties };
  if (data && typeof data === "object" && "lat" in data && "lng" in data) {
    return { coordinates: { lat: Number((data as Record<string, unknown>).lat), lng: Number((data as Record<string, unknown>).lng) }, geometry: null, properties: null };
  }
  return null;
}

async function queryParcelByCoordinate(lat: number, lng: number): Promise<{ coordinates: TkgmCoordinate; geometry: unknown; properties: ParcelProperties | null } | null> {
  const url = `${TKGM_CBS_BASE}/parsel/${lat}/${lng}/`;
  const data = await fetchJson(url) as Record<string, unknown>;
  if (data?.Message) return null;
  const feature = data?.type === "Feature" ? data : null;
  const geometry = data?.geometry ?? data?.geom ?? feature?.geometry ?? null;
  const properties = (data?.properties ?? feature?.properties ?? null) as ParcelProperties | null;
  const center = extractCenter(geometry);
  return { coordinates: center ?? { lat, lng }, geometry, properties };
}

async function nominatimSearch(query: string): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&countrycodes=tr`,
    { headers: { "User-Agent": "EMLAKTAKAZAN/1.0", "Accept-Language": "tr" } },
  );
  if (!response.ok) return null;
  const data = await response.json();
  if (Array.isArray(data) && data.length > 0) {
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), displayName: data[0].display_name ?? "" };
  }
  return null;
}

async function photonSearch(query: string): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const response = await fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1`,
    { headers: { "User-Agent": "EMLAKTAKAZAN/1.0", "Accept-Language": "tr" } },
  );
  if (!response.ok) return null;
  const data = await response.json();
  const feature = Array.isArray(data?.features) ? data.features[0] : null;
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const p = feature.properties ?? {};
  const displayName = [p.name ?? p.street, p.locality ?? p.district, p.city ?? p.state, "Türkiye"].filter(Boolean).join(", ");
  return { lat: Number(coords[1]), lng: Number(coords[0]), displayName };
}


interface AddressHit { lat: number; lng: number; displayName: string; hasHouseNumber: boolean; hasStreet: boolean; precisionHint?: "kapi" | "sokak" | "mahalle"; }

async function nominatimAddress(query: string): Promise<AddressHit | null> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1&addressdetails=1&countrycodes=tr`,
    { headers: { "User-Agent": "EMLAKTAKAZAN/1.0", "Accept-Language": "tr" } },
  );
  if (!response.ok) return null;
  const data = await response.json();
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  const addr = (hit.address ?? {}) as Record<string, string>;
  return {
    lat: parseFloat(hit.lat),
    lng: parseFloat(hit.lon),
    displayName: hit.display_name ?? "",
    hasHouseNumber: Boolean(addr.house_number),
    hasStreet: Boolean(addr.road),
  };
}

async function photonAddress(query: string): Promise<AddressHit | null> {
  const response = await fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lang=tr`,
    { headers: { "User-Agent": "EMLAKTAKAZAN/1.0", "Accept-Language": "tr" } },
  );
  if (!response.ok) return null;
  const data = await response.json();
  const feature = Array.isArray(data?.features) ? data.features[0] : null;
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const p = feature.properties ?? {};
  return {
    lat: Number(coords[1]),
    lng: Number(coords[0]),
    displayName: [p.name ?? p.street, p.locality ?? p.district, p.city ?? p.state, "Türkiye"].filter(Boolean).join(", "),
    hasHouseNumber: Boolean(p.housenumber),
    hasStreet: Boolean(p.street) || p.type === "street",
  };
}

/** Ticari geocoder (Google). GOOGLE_MAPS_API_KEY tanımlı değilse atlanır. */
async function googleAddress(query: string, apiKey: string): Promise<AddressHit | null> {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&components=country:TR&region=tr&language=tr&key=${apiKey}`;
  const response = await fetch(url);
  if (!response.ok) return null;
  const data = await response.json();
  if (data?.status !== "OK" || !Array.isArray(data.results) || !data.results[0]) {
    if (data?.status && data.status !== "ZERO_RESULTS") console.error("Google Geocoding durumu:", data.status);
    return null;
  }
  const r = data.results[0];
  const loc = r.geometry?.location;
  if (!loc || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng))) return null;
  const types: string[] = (r.address_components ?? []).flatMap((c: { types?: string[] }) => c.types ?? []);
  const hasHouseNumber = types.includes("street_number") && r.geometry?.location_type === "ROOFTOP";
  const hasStreet = types.includes("route");
  return {
    lat: Number(loc.lat),
    lng: Number(loc.lng),
    displayName: r.formatted_address ?? "",
    hasHouseNumber,
    hasStreet,
    precisionHint: hasHouseNumber ? "kapi" : hasStreet ? "sokak" : "mahalle",
  };
}

function haversineM(a: TkgmCoordinate, b: TkgmCoordinate): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

interface ParcelCandidate {
  adaNo: string;
  parselNo: string;
  mahalleAd?: string;
  nitelik?: string;
  alan?: string;
  geometry: string | null;
  coordinates: TkgmCoordinate;
  distanceM: number;
  atPoint: boolean;
}

/** Bulunan noktanın çevresindeki parselleri TKGM'den toplar (nokta + 8 yön). */
async function findNearbyParcels(lat: number, lng: number): Promise<ParcelCandidate[]> {
  const offsetsM: Array<[number, number]> = [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20], [14, 14], [14, -14], [-14, 14], [-14, -14]];
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const settled = await Promise.allSettled(
    offsetsM.map(([north, east]) => queryParcelByCoordinate(lat + north / mPerDegLat, lng + east / mPerDegLng)),
  );
  const found = new Map<string, ParcelCandidate>();
  settled.forEach((entry, index) => {
    if (entry.status !== "fulfilled" || !entry.value?.properties) return;
    const p = entry.value.properties;
    if (!p.adaNo || !p.parselNo) return;
    const key = `${p.mahalleAd ?? ""}|${p.adaNo}|${p.parselNo}`;
    const existing = found.get(key);
    if (existing) {
      if (index === 0) existing.atPoint = true;
      return;
    }
    found.set(key, {
      adaNo: String(p.adaNo),
      parselNo: String(p.parselNo),
      mahalleAd: p.mahalleAd,
      nitelik: p.nitelik,
      alan: p.alan,
      geometry: entry.value.geometry ? JSON.stringify(entry.value.geometry) : null,
      coordinates: entry.value.coordinates,
      distanceM: Math.round(haversineM({ lat, lng }, entry.value.coordinates)),
      atPoint: index === 0,
    });
  });
  return [...found.values()]
    .sort((a, b) => Number(b.atPoint) - Number(a.atPoint) || a.distanceM - b.distanceM)
    .slice(0, 6);
}

/** Sokak/cadde + kapı no -> koordinat -> TKGM'den ada/parsel (+ çevre parsel adayları). */
async function handleAddressToParcel(city: string, district: string, neighborhood: string, street: string, streetNo: string): Promise<Response> {
  const withNo = `${street} ${streetNo}`.trim();
  const googleKey = Deno.env.get("GOOGLE_MAPS_API_KEY");
  let hit: AddressHit | null = null;
  let geocoder: "google" | "osm" = "osm";

  if (googleKey) {
    const googleHit = await googleAddress(`${withNo}, ${neighborhood} Mahallesi, ${district}, ${city}, Türkiye`.replace(/ Mahallesi Mahallesi/i, " Mahallesi"), googleKey).catch(() => null);
    if (googleHit && googleHit.hasStreet) { hit = googleHit; geocoder = "google"; }
  }

  if (!hit) {
    const queries: Array<() => Promise<AddressHit | null>> = [
      () => nominatimAddress(`${withNo}, ${neighborhood}, ${district}, ${city}`),
      () => photonAddress(`${withNo} ${neighborhood} ${district} ${city}`),
      () => nominatimAddress(`${withNo}, ${district}, ${city}`),
      () => photonAddress(`${withNo} ${district} ${city}`),
    ];
    for (const run of queries) {
      const candidate = await run().catch(() => null);
      if (!candidate || !Number.isFinite(candidate.lat) || !Number.isFinite(candidate.lng)) continue;
      if (!hit) hit = candidate;
      if (streetNo ? candidate.hasHouseNumber : candidate.hasStreet) { hit = candidate; break; }
    }
  }

  if (!hit) {
    return json({
      coordinates: null, geometry: null, parcelInfo: null, candidates: [], source: "", geocoder, precision: null, mahalleMatch: null,
      note: "Bu sokak/cadde ve kapı numarası için konum bulunamadı. Yazımı kontrol edin ya da haritada binaya dokunarak parsel seçin.",
    });
  }

  let candidates: ParcelCandidate[] = [];
  try {
    candidates = await findNearbyParcels(hit.lat, hit.lng);
  } catch {
    candidates = [];
  }

  const primary = candidates.find((c) => c.atPoint) ?? candidates[0] ?? null;
  const info = primary ? { adaNo: primary.adaNo, parselNo: primary.parselNo, mahalleAd: primary.mahalleAd, nitelik: primary.nitelik, alan: primary.alan } : null;
  const precision = hit.precisionHint ?? (streetNo && hit.hasHouseNumber ? "kapi" : hit.hasStreet ? "sokak" : "mahalle");
  const mahalleMatch = info && neighborhood && info.mahalleAd
    ? normalizeName(info.mahalleAd).replace(/ mah\.?$/, "") === normalizeName(neighborhood).replace(/ mah\.?$/, "")
    : null;

  let note: string;
  if (!primary) note = "Adres konumu bulundu ancak çevresinde TKGM parsel kaydı dönmedi. Haritada binaya dokunarak parseli seçebilirsiniz.";
  else if (!primary.atPoint) note = "Adres noktası bir parselin üzerine denk gelmedi; en yakın parseller listelendi. Doğru olanı seçin.";
  else if (precision === "kapi") note = "Kapı numarası eşleşti; parsel TKGM'den alındı. Yine de haritadan doğrulayın.";
  else note = "Kapı numarası tam eşleşmedi; sokaktaki yaklaşık noktanın parseli gösteriliyor. Komşu parselleri aşağıdaki listeden kontrol edin.";

  return json({
    coordinates: primary?.coordinates ?? { lat: hit.lat, lng: hit.lng },
    geometry: primary?.geometry ?? null,
    parcelInfo: info,
    candidates,
    source: primary ? "TKGM" : "OpenStreetMap",
    geocoder, precision, mahalleMatch,
    displayName: hit.displayName,
    note,
  });
}

async function handleParcelLookup(city: string, district: string, neighborhood: string, ada: string | undefined, parsel: string | undefined, street: string | undefined): Promise<Response> {
  const neighborhoodStr = neighborhood ?? "";
  const streetStr = street ?? "";
  let coordinates: { lat: number; lng: number } | null = null;
  let displayName = "";
  let source = "";
  let geometry: unknown = null;
  let parcelInfo: ParcelProperties | null = null;

  if (ada && parsel) {
    try {
      const mahalleId = await resolveMahalleId(city, district, neighborhoodStr);
      if (mahalleId) {
        const parcel = await queryParcel(mahalleId, String(ada), String(parsel));
        if (parcel) {
          coordinates = parcel.coordinates;
          geometry = parcel.geometry;
          parcelInfo = parcel.properties;
          source = "TKGM";
          displayName = `${neighborhoodStr || parcelInfo?.mahalleAd || ""}, ${district}, ${city}`;
        }
      }
    } catch {
      // TKGM may be down or parcel not found — fall through to geocoders
    }

    if (!coordinates) {
      const fallbackQuery = `${neighborhoodStr} ${district} ${city}`.trim();
      const result = await photonSearch(fallbackQuery).catch(() => null);
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }

    if (!coordinates) {
      const fallbackQuery = `${city} ${district} ${neighborhoodStr} ada ${ada} parsel ${parsel}`.trim();
      const result = await nominatimSearch(fallbackQuery);
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
  }

  if (!coordinates) {
    if (streetStr && neighborhoodStr) {
      const result = await photonSearch(`${neighborhoodStr} ${streetStr} ${district} ${city}`.trim()).catch(() => null);
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
    if (!coordinates && neighborhoodStr) {
      const result = await photonSearch(`${neighborhoodStr} ${district} ${city}`.trim()).catch(() => null);
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
    if (!coordinates && streetStr && neighborhoodStr) {
      const result = await nominatimSearch(`${city} ${district} ${neighborhoodStr} ${streetStr}`.trim());
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
    if (!coordinates && neighborhoodStr) {
      const result = await nominatimSearch(`${city} ${district} ${neighborhoodStr}`.trim());
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
    if (!coordinates) {
      const result = await nominatimSearch(`${city} ${district}`.trim());
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
    if (!coordinates) {
      const result = await nominatimSearch(city.trim());
      if (result) { coordinates = { lat: result.lat, lng: result.lng }; displayName = result.displayName; source = "OpenStreetMap"; }
    }
  }

  const result = {
    city, district,
    neighborhood: neighborhoodStr || parcelInfo?.mahalleAd || null,
    ada: ada ? String(ada) : (parcelInfo?.adaNo ?? null),
    parsel: parsel ? String(parsel) : (parcelInfo?.parselNo ?? null),
    coordinates,
    geometry: geometry ? JSON.stringify(geometry) : null,
    displayName, source,
    parcelInfo,
    query: `${city} ${district} ${neighborhoodStr} ${ada ?? ""} ${parsel ?? ""}`.trim(),
    note: !coordinates
      ? "Belirtilen bilgiler için konum bulunamadı. İl ve ilçe bilgisini kontrol edip tekrar deneyin."
      : source === "TKGM"
        ? "Konum TKGM (Tapu ve Kadastro Genel Müdürlüğü) resmi CBS servisinden alınmıştır."
        : "Konum OpenStreetMap verileri kullanılarak tahmini olarak bulunmuştur. TKGM resmi parselleme verisi için parselsorgu.tkgm.gov.tr adresinden doğrulama yapılması önerilir.",
  };

  return json(result);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const mode = body.mode ?? "lookup";

    if (mode === "ilListe") {
      const data = await fetchJson(TKGM_IL_LISTE_URL);
      const list = parseGeoJsonFeatures(data).sort((a, b) => a.text.localeCompare(b.text, "tr"));
      return json({ locations: list.map((item) => ({ id: item.id, name: item.text })) });
    }

    if (mode === "ilceListe") {
      const ilId = Number(body.ilId);
      if (!ilId) return json({ error: "ilId gerekli." }, 400);
      const data = await fetchJson(`${TKGM_CBS_BASE}/idariYapi/ilceListe/${ilId}`);
      const list = parseGeoJsonFeatures(data).sort((a, b) => a.text.localeCompare(b.text, "tr"));
      return json({ locations: list.map((item) => ({ id: item.id, name: item.text })) });
    }

    if (mode === "mahalleListe") {
      const ilceId = Number(body.ilceId);
      if (!ilceId) return json({ error: "ilceId gerekli." }, 400);
      const data = await fetchJson(`${TKGM_CBS_BASE}/idariYapi/mahalleListe/${ilceId}`);
      const list = parseGeoJsonFeatures(data).sort((a, b) => a.text.localeCompare(b.text, "tr"));
      return json({ locations: list.map((item) => ({ id: item.id, name: item.text })) });
    }

    const city = body.city;
    const district = body.district;
    const neighborhood = body.neighborhood;
    const street = body.street;
    const ada = body.ada;
    const parsel = body.parsel;

    if (mode === "reverse") {
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return json({ error: "lat ve lng değerleri gerekli." }, 400);
      }
      try {
        const parcel = await queryParcelByCoordinate(lat, lng);
        if (parcel && parcel.properties) {
          return json({
            coordinates: parcel.coordinates,
            geometry: parcel.geometry ? JSON.stringify(parcel.geometry) : null,
            parcelInfo: parcel.properties,
            source: "TKGM",
            note: "Parsel bilgisi TKGM CBS servisinden alınmıştır.",
          });
        }
      } catch {
        // fall through
      }
      return json({
        coordinates: { lat, lng },
        geometry: null,
        parcelInfo: null,
        source: "OpenStreetMap",
        note: "Bu koordinat için TKGM parsel bilgisi bulunamadı.",
      });
    }

    if (mode === "addressToParcel") {
      const aCity = String(body.city ?? "").trim();
      const aDistrict = String(body.district ?? "").trim();
      const aStreet = String(body.street ?? "").trim();
      if (!aCity || !aDistrict || !aStreet) return json({ error: "İl, ilçe ve sokak/cadde zorunludur." }, 400);
      return await handleAddressToParcel(aCity, aDistrict, String(body.neighborhood ?? "").trim(), aStreet, String(body.streetNo ?? "").trim());
    }

    if (mode === "geocode") {
      const gCity = String(body.city ?? "").trim();
      const gDistrict = String(body.district ?? "").trim();
      const gNeighborhood = String(body.neighborhood ?? "").trim();
      const gStreet = [String(body.street ?? "").trim(), String(body.streetNo ?? "").trim()].filter(Boolean).join(" ");
      if (!gCity) return json({ error: "İl gerekli." }, 400);
      let gResult: { lat: number; lng: number; displayName: string } | null = null;
      if (gNeighborhood && gStreet) gResult = await photonSearch(`${gNeighborhood} ${gStreet} ${gDistrict} ${gCity}`).catch(() => null);
      if (!gResult && gNeighborhood) gResult = await photonSearch(`${gNeighborhood} ${gDistrict} ${gCity}`).catch(() => null);
      if (!gResult && gStreet) gResult = await nominatimSearch(`${gCity} ${gDistrict} ${gNeighborhood} ${gStreet}`).catch(() => null);
      if (!gResult && gDistrict) gResult = await nominatimSearch(`${gCity} ${gDistrict}`).catch(() => null);
      if (!gResult) gResult = await nominatimSearch(gCity).catch(() => null);
      if (gResult) return json({ coordinates: { lat: gResult.lat, lng: gResult.lng }, displayName: gResult.displayName, source: "OpenStreetMap" });
      return json({ coordinates: null, displayName: "", source: "OpenStreetMap", note: "Konum bulunamadı." });
    }

    if (!city || !district) {
      return json({ error: "İl ve ilçe alanları zorunludur." }, 400);
    }

    return await handleParcelLookup(city, district, neighborhood, ada, parsel, street);
  } catch (err) {
    return json({ error: "Sorgu sırasında bir hata oluştu: " + (err instanceof Error ? err.message : "bilinmeyen hata") }, 500);
  }
});

