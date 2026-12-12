import { createHash, createHmac } from "node:crypto";

/**
 * Minimal S3 client for DigitalOcean Spaces (or any S3-compatible store):
 * put, get and delete one object, signed with AWS Signature Version 4.
 * Written here instead of pulling in the AWS SDK for three calls.
 */
export type S3Config = { endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string };

export function s3ConfigFromEnv(env: Record<string, string | undefined> = process.env): S3Config | null {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  return {
    endpoint: S3_ENDPOINT.replace(/\/+$/, ""),
    region: S3_REGION || "us-east-1",
    bucket: S3_BUCKET,
    accessKeyId: S3_ACCESS_KEY_ID,
    secretAccessKey: S3_SECRET_ACCESS_KEY,
  };
}

const sha256hex = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();
/** RFC 3986 encoding as SigV4 wants it (encodeURIComponent leaves !'()* alone). */
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export type SignInput = {
  method: string;
  url: URL;
  /** Every header to sign, host included. Names in any case. */
  headers: Record<string, string>;
  payloadHash: string;
  region: string;
  service: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** yyyymmddThhmmssZ */
  amzDate: string;
};

/** The Authorization header value for a request (AWS Signature Version 4). */
export function signV4(i: SignInput): string {
  const h = Object.entries(i.headers).map(([k, v]) => [k.toLowerCase(), v.trim().replace(/\s+/g, " ")] as const).sort(([a], [b]) => (a < b ? -1 : 1));
  const signedHeaders = h.map(([k]) => k).join(";");
  const query = [...i.url.searchParams.entries()].map(([k, v]) => [enc(k), enc(v)]).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("&");
  const canonical = [i.method, i.url.pathname || "/", query, h.map(([k, v]) => `${k}:${v}\n`).join(""), signedHeaders, i.payloadHash].join("\n");
  const day = i.amzDate.slice(0, 8);
  const scope = `${day}/${i.region}/${i.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", i.amzDate, scope, sha256hex(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, day), i.region), i.service), "aws4_request");
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  return `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

const amzNow = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function objectUrl(cfg: S3Config, key: string) {
  // Path-style addressing: works for Spaces, MinIO and AWS alike.
  return new URL(`${cfg.endpoint}/${enc(cfg.bucket)}/${key.split("/").map(enc).join("/")}`);
}

async function send(cfg: S3Config, method: "PUT" | "GET" | "DELETE", key: string, body?: Uint8Array, contentType?: string) {
  const url = objectUrl(cfg, key);
  const amzDate = amzNow();
  const payloadHash = sha256hex(body ?? "");
  const headers: Record<string, string> = { host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const authorization = signV4({ method, url, headers, payloadHash, region: cfg.region, service: "s3", accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, amzDate });
  const { host: _host, ...rest } = headers;
  void _host;
  return fetch(url, { method, headers: { ...rest, authorization }, body: body ? new Uint8Array(body) : undefined, cache: "no-store" });
}

export async function s3Put(cfg: S3Config, key: string, body: Uint8Array, contentType: string) {
  const res = await send(cfg, "PUT", key, body, contentType);
  if (!res.ok) throw new Error(`Storage upload failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
}

export async function s3Get(cfg: S3Config, key: string): Promise<{ body: Buffer; contentType: string } | null> {
  const res = await send(cfg, "GET", key);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Storage read failed (${res.status})`);
  return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "application/octet-stream" };
}

export async function s3Delete(cfg: S3Config, key: string) {
  const res = await send(cfg, "DELETE", key);
  if (!res.ok && res.status !== 404) throw new Error(`Storage delete failed (${res.status})`);
}
