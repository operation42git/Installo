# Installo

All-in-one app for HVAC installers. This is the MVP, built from the **simple
prototype** (v0.4): Kontakt → Uvjeti montaže → Prostorije → Ponuda (with PDF) → customer
picks a unit per room via a link → Zakaži montažu → Raspored (week calendar).

## Deploy

See [DEPLOY.md](DEPLOY.md): Docker image on DigitalOcean App Platform with a
Neon Postgres; pushes to `main` deploy (only through a green pull request, see [AGENTS.md](AGENTS.md)), and open apps update themselves.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

Open it and press **Demo prijava**: you are signed in as Marko Horvat of the
demo company with six sample projects in every stage (draft, sent, customer
chose, scheduled), a crew of three and a week of appointments. "Vrati demo podatke" in the user menu (sidebar, or
Postavke on a phone) puts the demo back to the start.

No setup needed: with no `DATABASE_URL` the app uses an embedded Postgres
(PGlite) in `./.data` and fills it with demo data (company "Klima Horvat
d.o.o.", sample catalog, one sample project). Delete `./.data` to start over.
Optional keys are in `.env.example` (copy it to `.env.local`).

```bash
npm run precheck   # all of the below, once before every push (CI runs it on PRs)
npm test           # domain logic and parser tests (vitest)
npm run lint
npm run typecheck
npm run db:check   # migrations match src/db/schema.ts
npm run build
```

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript | one codebase for the installer app, the AI server calls and the public customer page |
| PWA | `app/manifest.ts` + `public/sw.js` | installable on phone/tablet/laptop; online-first now |
| UI | Tailwind 4 + shadcn/ui components (taken from KISDentalChart), Lucide, Inter | approved design direction: neutral + blue accent, violet for AI |
| Data | Postgres via Drizzle ORM; PGlite locally, Supabase (EU) in production | same SQL everywhere, migrations in `drizzle/` |
| i18n | next-intl, `messages/hr.json` (default) and `messages/en.json` | language switch in the header (cookie) |
| AI | Claude (`@anthropic-ai/sdk`, structured outputs) with a local fallback parser | AI rule: AI, manual, confirm/edit |
| Voice | Soniox real-time STT (ported from KISDentalChart) with browser speech recognition as fallback | one `useDictation` hook for every voice input |

## Where things are

```
src/domain/      pure business logic, no framework: money, tax per country,
                 sizing (kW classes, R32), install conditions and extras,
                 quote maths, unit suggestions. Unit tested.
src/db/          Drizzle schema, DB client (PGlite or Postgres), seed data
src/server/      queries, server actions (all scoped to the current company),
                 company.ts = the single place where login plugs in
src/ai/          Claude extraction + local heuristics
src/voice/       Soniox session/token manager + useDictation hook
src/app/(app)/   installer screens: projekti, the 4 steps, montaza, postavke
src/app/p/       public customer quote link (no login)
messages/        UI text, Croatian first
```

## Design rules carried over from the prototype

- Every input step has three modes: AI (dictate / paste), fully manual, and an
  explicit confirm step for anything AI filled (purple "AI" marks).
- Install conditions are "standard unless tapped"; each exception becomes a
  priced line on the quote.
- Every flow screen has a way back and a "save and exit" (X in the step bar).
- Money is integer cents with a currency; VAT and currency come from the
  company's country (`src/domain/tax.ts`). Croatian quotes show gross prices.

## Calendar and PDF

- **Raspored** (`/raspored`): week grid on tablet and laptop, day agenda on a
  phone, filter by crew member, and a "Čeka termin" list of accepted quotes.
- **Zakaži montažu**: dictate ("petak popodne, Luka") or pick day, start and
  duration; busy slots are blocked per crew member; optional message to the
  customer by WhatsApp, SMS or email. Bookings can be moved or cancelled.
  Crew is managed in Postavke (tables `technicians`, `appointments`).
- **Quote PDF**: `/projekti/[id]/ponuda/pdf` for the installer and
  `/p/[token]/pdf` for the customer, rendered with pdfkit (`src/server/quote-pdf.ts`).

## Not in this slice yet

Real login (Supabase Auth; the demo login and signed session are in place), real catalog data and photos,
offline drafts and photo queue, editing service visits in the calendar,
installation passport (QR), heat pumps. Catalog prices are SAMPLE values.
