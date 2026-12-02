import { createClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  serve: (handler: (request: Request) => Response | Promise<Response>) => void;
  env: { get: (name: string) => string | undefined };
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MIN_WRITE_GAP_MS = 20 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function clientIp(req: Request): string | null {
  const forwarded = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim();
  if (!ip || /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(ip)) return null;
  return ip;
}

/** IP -> yaklaşık konum. Servis GEOIP_URL_TEMPLATE ile değiştirilebilir ({ip} yer tutucusu). */
async function lookupLocation(ip: string): Promise<{ city: string | null; region: string | null; lat: number; lng: number } | null> {
  const template = Deno.env.get("GEOIP_URL_TEMPLATE") ?? "https://ipwho.is/{ip}";
  try {
    const response = await fetch(template.replace("{ip}", encodeURIComponent(ip)), { headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    const data = await response.json() as { success?: boolean; country_code?: string; city?: string; region?: string; latitude?: number; longitude?: number };
    if (data.success === false || data.country_code !== "TR") return null;
    if (typeof data.latitude !== "number" || typeof data.longitude !== "number") return null;
    // Gizlilik: koordinat ~11 km'ye yuvarlanır, IP hiçbir yerde saklanmaz.
    return {
      city: data.city ?? null,
      region: data.region ?? null,
      lat: Math.round(data.latitude * 10) / 10,
      lng: Math.round(data.longitude * 10) / 10,
    };
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Yöntem desteklenmiyor." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Sunucu yapılandırması eksik." }, 500);

  let visitorId = "";
  try {
    visitorId = String((await req.json() as { visitorId?: string }).visitorId ?? "");
  } catch {
    return json({ error: "Geçersiz istek." }, 400);
  }
  if (!UUID_RE.test(visitorId)) return json({ error: "Geçersiz ziyaretçi kimliği." }, 400);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: existing } = await admin.from("visitor_presence").select("lat, last_seen").eq("visitor_id", visitorId).maybeSingle();
  if (existing && Date.now() - new Date(existing.last_seen as string).getTime() < MIN_WRITE_GAP_MS) return json({ ok: true });

  let place: { city: string | null; region: string | null; lat: number; lng: number } | null = null;
  if (!existing || existing.lat === null) {
    const ip = clientIp(req);
    if (ip) place = await lookupLocation(ip);
  }

  const row: Record<string, unknown> = { visitor_id: visitorId, last_seen: new Date().toISOString() };
  if (place) Object.assign(row, { city: place.city, region: place.region, lat: place.lat, lng: place.lng });
  await admin.from("visitor_presence").upsert(row, { onConflict: "visitor_id" });

  // Küçük bir olasılıkla bir günden eski kayıtları temizle.
  if (Math.random() < 0.02) {
    await admin.from("visitor_presence").delete().lt("last_seen", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  }
  return json({ ok: true });
});
