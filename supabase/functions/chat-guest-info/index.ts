const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const forwarded = req.headers.get("x-forwarded-for");
    const realIp = req.headers.get("x-real-ip");
    const cfConnecting = req.headers.get("cf-connecting-ip");
    const rawIp = forwarded?.split(",")[0]?.trim() || realIp || cfConnecting || "unknown";

    // Generate a short hash from IP for a stable guest nick
    const hash = Array.from(rawIp).reduce((acc, char) => {
      const h = ((acc << 5) - acc + char.charCodeAt(0)) | 0;
      return h;
    }, 0);
    const shortHash = Math.abs(hash).toString(36).slice(0, 6).toUpperCase();
    const nick = `Misafir-${shortHash}`;

    return new Response(
      JSON.stringify({ ip: rawIp, nick }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
