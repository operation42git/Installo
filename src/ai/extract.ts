import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { parseContact, parseRooms, type ContactFields, type RoomDraft } from "./heuristics";

/**
 * AI extraction. With ANTHROPIC_API_KEY set, Claude extracts structured fields
 * from dictated or pasted text; without it (or on any failure) a local
 * heuristic parser runs. AI never saves anything by itself: results are
 * shown as "AI filled, please confirm" in the form.
 */
const MODEL = "claude-opus-5-5";
const enabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

const ContactSchema = z.object({
  name: z.string().describe("Customer full name, empty if not mentioned"),
  phone: z.string().describe("Phone number as written, empty if not mentioned"),
  email: z.string().describe("Email address, empty if not mentioned"),
  address: z.string().describe("Installation site address: street, number, postcode, city; empty if not mentioned"),
});

const RoomsSchema = z.object({
  rooms: z.array(
    z.object({
      name: z.string().describe("Room name in the language of the text, e.g. 'Dnevni boravak'"),
      m2: z.number().nullable().describe("Floor area in square metres, null if not mentioned"),
    }),
  ),
});

export type ExtractResult<T> = { data: T; source: "ai" | "local" };

export async function extractContact(text: string): Promise<ExtractResult<ContactFields>> {
  if (enabled()) {
    try {
      const res = await getClient().messages.parse({
        model: MODEL,
        max_tokens: 2000,
        output_config: { effort: "low", format: zodOutputFormat(ContactSchema) },
        system:
          "You extract customer contact details for an air-conditioning installer's quote from a dictated note or a pasted customer message (usually Croatian). Return only what the text states; never invent values.",
        messages: [{ role: "user", content: text }],
      });
      const p = res.parsed_output;
      if (p) {
        const clean = Object.fromEntries(Object.entries(p).filter(([, v]) => v.trim())) as ContactFields;
        return { data: clean, source: "ai" };
      }
    } catch (e) {
      console.error("[ai] contact extraction failed, using local parser", e);
    }
  }
  return { data: parseContact(text), source: "local" };
}

export async function extractRooms(text: string): Promise<ExtractResult<RoomDraft[]>> {
  if (enabled()) {
    try {
      const res = await getClient().messages.parse({
        model: MODEL,
        max_tokens: 2000,
        output_config: { effort: "low", format: zodOutputFormat(RoomsSchema) },
        system:
          "An air-conditioning installer dictates the rooms that need an indoor unit, often with their size (usually Croatian, e.g. 'dnevni boravak 30 kvadrata, spavaća 14'). List each room once with its area. Never invent rooms.",
        messages: [{ role: "user", content: text }],
      });
      const p = res.parsed_output;
      if (p) return { data: p.rooms.map((r) => ({ name: r.name, m2: r.m2 ?? undefined })), source: "ai" };
    } catch (e) {
      console.error("[ai] room extraction failed, using local parser", e);
    }
  }
  return { data: parseRooms(text), source: "local" };
}
