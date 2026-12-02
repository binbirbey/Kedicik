// EMLAKTAKAZAN nearby distances v1
// İlan konumundan şehir merkezi, plaj, hastane, okul ve AVM gibi yerlere kuş uçuşu mesafe (km) hesaplar.
// Veri kaynağı: OpenStreetMap (Overpass API). Mesafe haritadaki iki nokta arası düz çizgidir, yol mesafesi değildir.
export {};

declare const Deno: { serve: (handler: (request: Request) => Response | Promise<Response>) => void };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

type Category = { key: string; label: string; main: boolean; radius: number; filter: string };

// Sıra önemlidir: ilk beşi "ana konumlar"dır.
const CATEGORIES: Category[] = [
  { key: "center", label: "Şehir merkezi", main: true, radius: 60000, filter: '["place"~"^(city|town)$"]["name"]' },
  { key: "beach", label: "Plaj", main: true, radius: 50000, filter: '["natural"="beach"]' },
  { key: "hospital", label: "Hastane", main: true, radius: 20000, filter: '["amenity"="hospital"]' },
  { key: "school", label: "Okul", main: true, radius: 6000, filter: '["amenity"="school"]' },
  { key: "mall", label: "AVM", main: true, radius: 40000, filter: '["shop"="mall"]' },
  { key: "university", label: "Üniversite", main: false, radius: 30000, filter: '["amenity"="university"]' },
  { key: "rail", label: "Raylı sistem durağı", main: false, radius: 10000, filter: '["railway"~"^(station|tram_stop|subway_entrance)$"]' },
  { key: "airport", label: "Havalimanı", main: false, radius: 150000, filter: '["aeroway"="aerodrome"]["iata"]' },
];

type Element = { type: string; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
type Item = { key: string; label: string; name: string | null; km: number };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(a));
}

function buildQuery(lat: number, lng: number): string {
  const statements = CATEGORIES.map((category) => `nwr(around:${category.radius},${lat},${lng})${category.filter};out center tags 250;`);
  return `[out:json][timeout:25];${statements.join("")}`;
}

function matches(category: Category, tags: Record<string, string>): boolean {
  switch (category.key) {
    case "center": return tags.place === "city" || tags.place === "town";
    case "beach": return tags.natural === "beach";
    case "hospital": return tags.amenity === "hospital";
    case "school": return tags.amenity === "school";
    case "mall": return tags.shop === "mall";
    case "university": return tags.amenity === "university";
    case "rail": return ["station", "tram_stop", "subway_entrance"].includes(tags.railway ?? "");
    case "airport": return tags.aeroway === "aerodrome" && Boolean(tags.iata);
    default: return false;
  }
}

export function nearestByCategory(lat: number, lng: number, elements: Element[]): Item[] {
  const best = new Map<string, Item>();
  for (const element of elements) {
    const point = element.type === "node" ? { lat: element.lat, lon: element.lon } : element.center;
    if (!point || typeof point.lat !== "number" || typeof point.lon !== "number") continue;
    const tags = element.tags ?? {};
    const km = haversineKm(lat, lng, point.lat, point.lon);
    for (const category of CATEGORIES) {
      if (!matches(category, tags)) continue;
      const current = best.get(category.key);
      if (!current || km < current.km) best.set(category.key, { key: category.key, label: category.label, name: tags["name:tr"] ?? tags.name ?? null, km });
    }
  }
  return CATEGORIES.filter((category) => best.has(category.key)).map((category) => {
    const item = best.get(category.key)!;
    return { ...item, km: Math.round(item.km * 10) / 10 };
  });
}

const cache = new Map<string, { at: number; value: unknown }>();
const CACHE_MS = 24 * 60 * 60 * 1000;

async function overpass(query: string): Promise<Element[]> {
  const endpoints = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
  for (const endpoint of endpoints) {
    try {
      const result = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "EMLAKTAKAZAN-nearby/1.0" },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!result.ok) continue;
      const data = await result.json() as { elements?: Element[] };
      return data.elements ?? [];
    } catch (_error) {
      // sıradaki sunucuyu dene
    }
  }
  throw new Error("overpass-unavailable");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const body = await request.json() as Record<string, unknown>;
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    // Türkiye sınırlarını kapsayan kaba kutu
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 35 || lat > 43 || lng < 25 || lng > 45.5) {
      return json({ error: "Geçerli bir konum gerekli." }, 400);
    }
    const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return json(hit.value);
    const elements = await overpass(buildQuery(lat, lng));
    const items = nearestByCategory(lat, lng, elements);
    const value = {
      method: "kuş uçuşu",
      source: "OpenStreetMap",
      main: items.filter((item) => CATEGORIES.find((category) => category.key === item.key)?.main),
      extra: items.filter((item) => !CATEGORIES.find((category) => category.key === item.key)?.main),
    };
    cache.set(key, { at: Date.now(), value });
    return json(value);
  } catch (_error) {
    return json({ error: "Çevre bilgisi şu anda alınamadı." }, 502);
  }
});
