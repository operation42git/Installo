/**
 * Offline fallbacks used when no AI key is configured or the AI call fails.
 * They are deliberately simple; every result still goes through the
 * installer's confirm/edit step.
 */
export type ContactFields = { name?: string; phone?: string; email?: string; address?: string };
export type RoomDraft = { name: string; m2?: number };

const PHONE = /(\+?385[\s/-]?|0)\d{1,2}[\s/-]?\d{3}[\s/-]?\d{3,4}/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const POSTCODE = /\b\d{5}\b/;
const STREET = /(ulica|ul\.|cesta|trg|put|avenija|šetalište|\bbb\b)/i;

export function parseContact(text: string): ContactFields {
  const out: ContactFields = {};
  const phone = text.match(PHONE)?.[0];
  if (phone) out.phone = phone.replace(/[\s/-]+/g, " ").trim();
  const email = text.match(EMAIL)?.[0];
  if (email) out.email = email.replace(/[.,;]$/, "");
  const parts = text.split(/[\n;]|\.\s+|,(?!\s*\d{5})/).map((s) => s.trim()).filter(Boolean);
  const addr = parts.find((p) => (STREET.test(p) || POSTCODE.test(p)) && !EMAIL.test(p));
  if (addr) {
    const idx = parts.indexOf(addr);
    const next = parts[idx + 1];
    out.address = next && POSTCODE.test(next) && !POSTCODE.test(addr) ? `${addr}, ${next}` : addr;
    out.address = out.address.replace(/^(adresa|address)[:\s]*/i, "");
  }
  const name = text.match(/\b([A-ZČĆŽŠĐ][a-zčćžšđ]+)\s+([A-ZČĆŽŠĐ][a-zčćžšđ]+(?:-[A-ZČĆŽŠĐ][a-zčćžšđ]+)?)\b/u);
  if (name && !(out.address ?? "").includes(name[0])) out.name = name[0];
  return out;
}

export function parseRooms(text: string): RoomDraft[] {
  return text
    .split(/[\n,;]|\bi\b|\band\b/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((chunk) => {
      const num = chunk.match(/(\d+(?:[.,]\d+)?)\s*(m2|m²|kvadrat\w*|sqm)?/i);
      const m2 = num ? parseFloat(num[1].replace(",", ".")) : undefined;
      const name = chunk.replace(/(\d+(?:[.,]\d+)?)\s*(m2|m²|kvadrat\w*|sqm)?/i, "").replace(/\s+/g, " ").trim();
      const pretty = name ? name[0].toUpperCase() + name.slice(1) : "";
      return { name: pretty, m2 };
    })
    .filter((r) => r.name.length > 1);
}
