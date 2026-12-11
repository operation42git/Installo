import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * A signed session cookie holding the user id. This is the only piece that
 * changes when Supabase Auth comes in: the session will then come from
 * Supabase, and everything after "which user is this" stays the same.
 */
const COOKIE = "installo_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    console.warn("[auth] AUTH_SECRET is not set; using the development secret");
  }
  return "installo-dev-secret-change-me";
}

const sign = (value: string) => createHmac("sha256", secret()).update(value).digest("base64url");

export async function setSession(userId: string) {
  const value = `${userId}.${sign(userId)}`;
  (await cookies()).set(COOKIE, value, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function sessionUserId(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const i = raw.lastIndexOf(".");
  if (i < 1) return null;
  const id = raw.slice(0, i), mac = Buffer.from(raw.slice(i + 1)), want = Buffer.from(sign(id));
  return mac.length === want.length && timingSafeEqual(mac, want) ? id : null;
}

/** Demo login is on unless DEMO_LOGIN=off (turn it off for real customers). */
export const demoLoginEnabled = () => process.env.DEMO_LOGIN !== "off";
