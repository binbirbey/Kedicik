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

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_GAP_MS = 60 * 1000;
const MAX_SENDS_PER_HOUR_USER = 5;
const MAX_SENDS_PER_HOUR_PHONE = 3;
const MAX_ATTEMPTS = 5;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

/** 0532..., 532..., +90532..., 90532... -> +90532XXXXXXX (yalnızca Türkiye cep numaraları). */
function normalizePhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return /^5\d{9}$/.test(digits) ? `+90${digits}` : null;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function generateCode(): string {
  return (crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).toString().padStart(6, "0");
}

/**
 * SMS gönderimi. SMS_PROVIDER: "vatansms" (varsayılan) | "console" (yalnızca test: kod fonksiyon loguna yazılır).
 * Başka bir sağlayıcıya (iletiMerkezi, Netgsm...) geçmek için bu fonksiyona yeni bir dal eklemek yeterli.
 */
async function sendSms(phoneE164: string, message: string): Promise<boolean> {
  const provider = (Deno.env.get("SMS_PROVIDER") ?? "vatansms").toLowerCase();

  if (provider === "console") {
    console.log(`[SMS:console] ${phoneE164} -> ${message}`);
    return true;
  }

  if (provider === "vatansms") {
    const apiId = Deno.env.get("VATANSMS_API_ID");
    const apiKey = Deno.env.get("VATANSMS_API_KEY");
    const sender = Deno.env.get("VATANSMS_SENDER");
    if (!apiId || !apiKey || !sender) {
      console.error("VatanSMS ortam değişkenleri eksik (VATANSMS_API_ID, VATANSMS_API_KEY, VATANSMS_SENDER).");
      return false;
    }
    const response = await fetch("https://api.vatansms.net/api/v1/1toN", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        api_id: apiId,
        api_key: apiKey,
        sender,
        message_type: "normal",
        message,
        phones: [phoneE164.slice(3)],
      }),
    });
    const text = await response.text();
    if (!response.ok) {
      console.error("VatanSMS hatası", response.status, text.slice(0, 300));
      return false;
    }
    console.log("VatanSMS yanıtı", text.slice(0, 300));
    return true;
  }

  console.error("Bilinmeyen SMS_PROVIDER:", provider);
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Yöntem desteklenmiyor." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Sunucu yapılandırması eksik." }, 500);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) return json({ error: "Oturum doğrulanamadı. Lütfen tekrar giriş yapın." }, 401);
  const user = userData.user;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Geçersiz istek." }, 400);
  }

  const action = String(body.action ?? "");
  const phone = normalizePhone(String(body.phone ?? ""));
  if (!phone) return json({ error: "Geçerli bir cep telefonu numarası girin (05xx xxx xx xx)." }, 400);

  const pepper = Deno.env.get("PHONE_OTP_PEPPER") ?? serviceKey;

  // ---------------------------------------------------------------- kod gönder
  if (action === "send") {
    const { data: owner } = await admin.from("user_phones").select("user_id").eq("phone", phone).maybeSingle();
    if (owner && owner.user_id !== user.id) return json({ error: "Bu numara başka bir hesapta doğrulanmış." }, 409);
    if (owner && owner.user_id === user.id) return json({ verified: true });

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    const { data: latest } = await admin.from("phone_otps").select("created_at").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (latest) {
      const waitMs = RESEND_GAP_MS - (Date.now() - new Date(latest.created_at as string).getTime());
      if (waitMs > 0) return json({ error: `Yeni kod için ${Math.ceil(waitMs / 1000)} saniye bekleyin.`, retryAfter: Math.ceil(waitMs / 1000) }, 429);
    }

    const { count: userCount } = await admin.from("phone_otps").select("id", { count: "exact", head: true })
      .eq("user_id", user.id).gte("created_at", hourAgo);
    const { count: phoneCount } = await admin.from("phone_otps").select("id", { count: "exact", head: true })
      .eq("phone", phone).gte("created_at", hourAgo);
    if ((userCount ?? 0) >= MAX_SENDS_PER_HOUR_USER || (phoneCount ?? 0) >= MAX_SENDS_PER_HOUR_PHONE) {
      return json({ error: "Çok fazla kod istendi. Lütfen bir saat sonra tekrar deneyin." }, 429);
    }

    const code = generateCode();
    const codeHash = await sha256Hex(`${code}:${user.id}:${phone}:${pepper}`);
    const { data: inserted, error: insertError } = await admin.from("phone_otps").insert({
      user_id: user.id,
      phone,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
    }).select("id").maybeSingle();
    if (insertError || !inserted) return json({ error: "Kod oluşturulamadı. Lütfen tekrar deneyin." }, 500);

    // Türkçe karakter kullanılmaz: standart (GSM) SMS tek parça kalır ve her operatörde sorunsuz gider.
    const message = `EMLAKTAKAZAN dogrulama kodunuz: ${code}. 5 dakika gecerlidir. Kimseyle paylasmayin.`;
    let sent = false;
    try {
      sent = await sendSms(phone, message);
    } catch (error) {
      console.error("SMS gönderim istisnası", error instanceof Error ? error.message : error);
    }
    if (!sent) {
      await admin.from("phone_otps").delete().eq("id", inserted.id);
      return json({ error: "SMS gönderilemedi. Lütfen biraz sonra tekrar deneyin." }, 502);
    }
    return json({ sent: true, expiresInSeconds: OTP_TTL_MS / 1000, resendInSeconds: RESEND_GAP_MS / 1000 });
  }

  // -------------------------------------------------------------- kodu doğrula
  if (action === "confirm") {
    const code = String(body.code ?? "").replace(/\D/g, "");
    if (!/^\d{6}$/.test(code)) return json({ error: "6 haneli kodu girin." }, 400);

    const { data: otp } = await admin.from("phone_otps").select("id, code_hash, expires_at, attempts")
      .eq("user_id", user.id).eq("phone", phone).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!otp || new Date(otp.expires_at as string).getTime() < Date.now()) {
      return json({ error: "Kodun süresi doldu veya kod istenmedi. Yeni kod isteyin." }, 400);
    }
    if ((otp.attempts as number) >= MAX_ATTEMPTS) {
      return json({ error: "Çok fazla hatalı deneme. Yeni kod isteyin." }, 429);
    }

    const expected = await sha256Hex(`${code}:${user.id}:${phone}:${pepper}`);
    if (!safeEqual(expected, otp.code_hash as string)) {
      await admin.from("phone_otps").update({ attempts: (otp.attempts as number) + 1 }).eq("id", otp.id);
      const left = MAX_ATTEMPTS - ((otp.attempts as number) + 1);
      return json({ error: left > 0 ? `Kod hatalı. ${left} deneme hakkın kaldı.` : "Çok fazla hatalı deneme. Yeni kod isteyin." }, 400);
    }

    const { error: saveError } = await admin.from("user_phones").upsert(
      { user_id: user.id, phone, verified_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (saveError) {
      if (saveError.code === "23505") return json({ error: "Bu numara başka bir hesapta doğrulanmış." }, 409);
      return json({ error: "Numara kaydedilemedi. Lütfen tekrar deneyin." }, 500);
    }
    await admin.from("phone_otps").delete().eq("user_id", user.id);
    return json({ verified: true });
  }

  return json({ error: "Geçersiz işlem." }, 400);
});
