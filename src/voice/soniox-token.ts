/**
* Ported from KISDentalChart packages/tablet-shell (MIT, same owner).
 * soniox-token.ts — fetches and caches short-lived Soniox temporary API keys.
 *
 * App-agnostic: the caller supplies the fetch function (so auth headers from
 * the app's own API client are automatically included).
 */

export type SonioxUsageType = 'transcribe_websocket' | 'tts_rt';

interface CachedKey {
  apiKey: string;
  expiresAtMs: number;
}

/** Re-mint this long before expiry so an in-flight connection is never refused. */
const REFRESH_MARGIN_MS = 30_000;

function parseExpiry(expiresAt: string | undefined): number {
  if (expiresAt) {
    const t = Date.parse(expiresAt);
    if (!Number.isNaN(t)) return t;
  }
  return Date.now() + 300_000;
}

/**
 * Per-app Soniox token manager. Create one instance per tablet app and pass
 * the app's own authenticated fetch function so auth headers are included.
 *
 * Usage:
 *   const sonioxTokens = new SonioxTokenManager('/api/tablet/voice/soniox-token', tabletFetch);
 *   const apiKey = await sonioxTokens.getToken('transcribe_websocket');
 */
export class SonioxTokenManager {
  private readonly cache = new Map<SonioxUsageType, CachedKey>();
  private readonly inFlight = new Map<SonioxUsageType, Promise<string>>();

  constructor(
    private readonly tokenPath: string,
    private readonly fetcher: (url: string, init: RequestInit) => Promise<Response>,
  ) {}

  private async mint(usageType: SonioxUsageType): Promise<string> {
    const res = await this.fetcher(this.tokenPath, {
      method: 'POST',
      body: JSON.stringify({ usage_type: usageType }),
    });
    if (!res.ok) throw new Error(`Failed to obtain Soniox token (${res.status})`);
    const body = (await res.json()) as { api_key?: string; expires_at?: string };
    if (!body.api_key) throw new Error('Soniox token response missing api_key');
    this.cache.set(usageType, { apiKey: body.api_key, expiresAtMs: parseExpiry(body.expires_at) });
    return body.api_key;
  }

  async getToken(usageType: SonioxUsageType): Promise<string> {
    const cached = this.cache.get(usageType);
    if (cached && cached.expiresAtMs - Date.now() > REFRESH_MARGIN_MS) {
      return cached.apiKey;
    }
    const existing = this.inFlight.get(usageType);
    if (existing) return existing;
    const p = this.mint(usageType).finally(() => this.inFlight.delete(usageType));
    this.inFlight.set(usageType, p);
    return p;
  }

  invalidate(usageType: SonioxUsageType): void {
    this.cache.delete(usageType);
  }
}
