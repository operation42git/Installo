import { z } from "zod";

/**
 * Mints a short-lived Soniox key. The permanent SONIOX_API_KEY stays on the
 * server; the browser streams audio straight to Soniox with the temporary
 * key. Ported from KISDentalChart server/routes/tablet/voice-routes.ts.
 * TODO(auth): require a signed-in installer once login exists.
 */
const SONIOX_API_BASE = "https://api.soniox.com";
const EXPIRES_IN_SECONDS = 300;
const MAX_SESSION_SECONDS = 3600;
const bodySchema = z.object({ usage_type: z.enum(["transcribe_websocket", "tts_rt"]) });

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "invalid_body" }, { status: 400 });
  const apiKey = process.env.SONIOX_API_KEY;
  if (!apiKey) return Response.json({ error: "voice_not_configured" }, { status: 503 });
  try {
    const res = await fetch(`${SONIOX_API_BASE}/v1/auth/temporary-api-key`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        usage_type: parsed.data.usage_type,
        expires_in_seconds: EXPIRES_IN_SECONDS,
        max_session_duration_seconds: MAX_SESSION_SECONDS,
      }),
    });
    if (!res.ok) {
      console.error("[voice] Soniox temp-key mint failed:", res.status, await res.text().catch(() => ""));
      return Response.json({ error: "voice_upstream_error" }, { status: 502 });
    }
    const data = (await res.json()) as { api_key?: string; expires_at?: string };
    if (!data.api_key) return Response.json({ error: "voice_upstream_error" }, { status: 502 });
    return Response.json({ api_key: data.api_key, expires_at: data.expires_at });
  } catch (err) {
    console.error("[voice] soniox-token error:", err);
    return Response.json({ error: "internal_server_error" }, { status: 500 });
  }
}

/** Lets the client ask whether Soniox is configured without minting a key. */
export async function GET() {
  return Response.json({ soniox: Boolean(process.env.SONIOX_API_KEY) });
}
