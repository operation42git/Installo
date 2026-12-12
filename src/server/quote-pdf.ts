import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { getFormatter, getTranslations } from "next-intl/server";
import type { Company } from "@/db/schema";
import type { CountryConfig } from "@/domain/tax";
import { DEFAULT_INCLUDED_PIPE_M } from "@/domain/outdoor";
import type { summarise } from "@/domain/quote";
import { fmtKw, makeFmt } from "@/lib/format";
import type { PdfPhoto } from "./photos";
import { fmtCents, materialName, materialQty } from "@/lib/materials";
import type { CatalogSeries } from "./queries";

/**
 * Quote PDF (A4), built with PDFKit like KISDentalChart's treatment-plan PDF.
 * Same content as the customer link: rooms, offered units with prices,
 * extra work, total and what the price includes.
 */
type Quote = ReturnType<typeof summarise>;
type Input = {
  company: Company;
  country: CountryConfig;
  project: { quoteNumber: string | null; customerName: string; customerPhone: string; customerEmail: string; siteAddress: string; sentAt: Date | null; multiSplit: boolean };
  q: Quote;
  series: CatalogSeries[];
  /** Photos the installer marked for the quote, with their bytes. */
  photos?: PdfPhoto[];
};

const C = { ink: "#09090B", muted: "#71717A", line: "#E4E4E7", soft: "#F4F4F5", blue: "#2563EB", green: "#059669" };
const M = 48;

export async function renderQuotePdf({ company, country, project, q, series, photos = [] }: Input): Promise<Buffer> {
  const [t, tq, te, tm, tp, format] = await Promise.all([getTranslations("pdf"), getTranslations("quote"), getTranslations("extras"), getTranslations("materials"), getTranslations("photos"), getFormatter()]);
  const fmtC = fmtCents(company.currency, country.locale);
  const mat = q.materials.itemised && q.rooms.length ? q.materials.lines : [];
  const fmt = makeFmt(company.currency, country.locale);
  const kw = (k: number) => fmtKw(k, country.locale);
  const issued = project.sentAt ?? new Date();
  const valid = new Date(issued.getTime() + company.settings.quoteValidDays * 86_400_000);
  const date = (d: Date) => format.dateTime(d, { dateStyle: "medium" });

  const doc = new PDFDocument({ size: "A4", margins: { top: M, bottom: M + 10, left: M, right: M }, bufferPages: true, info: { Title: `${t("pdfTitle")} ${project.quoteNumber ?? ""}`, Author: company.name } });
  const fonts = path.join(process.cwd(), "assets", "fonts");
  doc.registerFont("R", path.join(fonts, "OpenSans-Regular.ttf"));
  doc.registerFont("B", path.join(fonts, "OpenSans-Bold.ttf"));
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const W = doc.page.width - 2 * M;
  const ensure = (h: number) => { if (doc.y + h > doc.page.height - M - 20) doc.addPage(); };

  // Header: company left, quote meta right
  doc.font("B").fontSize(16).fillColor(C.ink).text(company.name, M, M, { width: W * 0.6 });
  doc.font("R").fontSize(9).fillColor(C.muted)
    .text([company.taxId && `OIB ${company.taxId}`, company.contactName, company.phone, company.email].filter(Boolean).join(" · "), M, doc.y + 2, { width: W * 0.6 });
  doc.font("B").fontSize(20).fillColor(C.blue).text(t("pdfTitle"), M, M, { width: W, align: "right" });
  doc.font("R").fontSize(9).fillColor(C.muted)
    .text(project.quoteNumber ?? t("draftWatermark"), M, doc.y, { width: W, align: "right" })
    .text(`${t("date")}: ${date(issued)}`, { width: W, align: "right" })
    .text(`${t("validUntil")}: ${date(valid)}`, { width: W, align: "right" });
  doc.moveTo(M, 120).lineTo(M + W, 120).strokeColor(C.line).lineWidth(1).stroke();

  // Customer
  doc.y = 134;
  const colW = W / 2 - 8;
  const top = doc.y;
  doc.font("B").fontSize(8).fillColor(C.muted).text(t("customer").toUpperCase(), M, top);
  doc.font("B").fontSize(11).fillColor(C.ink).text(project.customerName || "—", M, doc.y + 2, { width: colW });
  doc.font("R").fontSize(9).fillColor(C.muted).text([project.customerPhone, project.customerEmail].filter(Boolean).join(" · "), { width: colW });
  const leftBottom = doc.y;
  doc.font("B").fontSize(8).fillColor(C.muted).text(t("site").toUpperCase(), M + colW + 16, top);
  doc.font("R").fontSize(10).fillColor(C.ink).text(project.siteAddress || "—", M + colW + 16, doc.y + 2, { width: colW });
  doc.y = Math.max(leftBottom, doc.y) + 18;

  doc.font("B").fontSize(11).fillColor(C.ink).text(t("options"), M, doc.y);
  doc.moveDown(0.6);

  // Rooms
  const cols = [0, W * 0.46, W * 0.68, W * 0.8];
  for (const { room, options } of q.rooms) {
    ensure(40 + options.length * 22);
    const y0 = doc.y;
    doc.rect(M, y0, W, 22).fill(C.soft);
    doc.font("B").fontSize(10).fillColor(C.ink).text(room.name, M + 8, y0 + 6, { width: W * 0.6 });
    doc.font("R").fontSize(9).fillColor(C.muted).text(kw(room.kw), M, y0 + 6, { width: W - 8, align: "right" });
    doc.y = y0 + 26;
    doc.font("R").fontSize(8).fillColor(C.muted);
    const hy = doc.y;
    doc.text("", M + 8, hy).text(t("model"), M + cols[1], hy).text(t("class"), M + cols[2], hy).text(t("price"), M + cols[3], hy, { width: W - cols[3], align: "right" });
    doc.y = hy + 13;
    for (const o of options) {
      const s = series.find((x) => x.id === o.seriesId);
      const u = s?.units.find((x) => x.kw === room.kw);
      const chosen = room.chosen === o.seriesId;
      const y = doc.y;
      doc.font(chosen ? "B" : "R").fontSize(9.5).fillColor(chosen ? C.green : C.ink)
        .text(`${s?.brand ?? ""} ${s?.name ?? o.seriesId}${chosen ? `  ✓ ${t("chosen")}` : ""}`, M + 8, y, { width: cols[1] - 12 });
      doc.font("R").fontSize(9).fillColor(C.muted).text(u?.model ?? "—", M + cols[1], y).text(s?.energyClass ?? "—", M + cols[2], y);
      doc.font("B").fontSize(9.5).fillColor(C.ink).text(fmt(o.total), M + cols[3], y, { width: W - cols[3], align: "right" });
      doc.y = y + 18;
      doc.moveTo(M, doc.y - 4).lineTo(M + W, doc.y - 4).strokeColor(C.line).lineWidth(0.5).stroke();
    }
    doc.moveDown(0.6);
  }

  // Extras
  if (q.extras.length || project.multiSplit) {
    ensure(30 + q.extras.length * 16);
    doc.font("B").fontSize(10).fillColor(C.ink).text(tq("extras"), M, doc.y);
    doc.moveDown(0.3);
    for (const x of q.extras) {
      const y = doc.y;
      doc.font("R").fontSize(9.5).fillColor(C.ink).text(te(x.key as "crane", { qty: x.qty }), M + 8, y, { width: W * 0.7 });
      doc.text(fmt(x.amount), M, y, { width: W, align: "right" });
      doc.y = y + 16;
    }
    if (project.multiSplit) doc.font("R").fontSize(8.5).fillColor(C.muted).text(tq("multiNote"), M + 8, doc.y, { width: W - 8 });
    doc.moveDown(0.6);
  }

  // Installation material, when charged separately
  if (mat.length) {
    ensure(46 + Math.min(mat.length, 6) * 16);
    doc.font("B").fontSize(10).fillColor(C.ink).text(tm("title"), M, doc.y);
    doc.moveDown(0.3);
    for (const l of mat) {
      ensure(16);
      const y = doc.y;
      doc.font("R").fontSize(9.5).fillColor(C.ink).text(materialName(tm, l), M + 8, y, { width: W * 0.55 });
      const h = doc.y - y;
      doc.fillColor(C.muted).text(materialQty(tm, l, country.locale), M + W * 0.6, y, { width: W * 0.15, align: "right" });
      doc.fillColor(C.ink).text(fmtC(l.amount), M, y, { width: W, align: "right" });
      doc.y = y + Math.max(16, h + 4);
    }
    const y = doc.y;
    doc.font("B").fontSize(9.5).fillColor(C.ink).text(tm("total"), M + 8, y).text(fmtC(q.materials.total), M, y, { width: W, align: "right" });
    doc.y = y + 16;
    doc.moveDown(0.6);
  }

  // Total
  ensure(70);
  const ty = doc.y + 4;
  doc.rect(M, ty, W, 34).fill("#EFF6FF");
  const totalLabel = q.chosenTotal !== null ? t("total") : t("totalRange");
  const totalValue = q.chosenTotal !== null ? fmt(q.chosenTotal) : q.rooms.length ? `${fmt(q.min)}${q.max > q.min ? ` – ${fmt(q.max)}` : ""}` : "—";
  doc.font("B").fontSize(11).fillColor(C.ink).text(totalLabel, M + 10, ty + 11);
  doc.font("B").fontSize(14).fillColor(C.blue).text(totalValue, M, ty + 9, { width: W - 10, align: "right" });
  doc.y = ty + 44;
  doc.font("R").fontSize(8.5).fillColor(C.muted)
    .text((mat.length ? tm : tq)(mat.length ? "includesItemised" : "includes", { m: company.settings.includedPipeM ?? DEFAULT_INCLUDED_PIPE_M, vat: country.vatLabel, days: company.settings.quoteValidDays }), M, doc.y, { width: W });

  // Photos: two per row, each scaled into its cell, caption below
  if (photos.length) {
    doc.y += 24;
    ensure(40 + 200);
    doc.font("B").fontSize(11).fillColor(C.ink).text(tp("pdfTitle"), M, doc.y);
    doc.moveDown(0.5);
    const gap = 14, cellW = (W - gap) / 2, cellH = 190;
    const roomName = (id: string | null) => (id ? q.rooms.find((r) => r.room.id === id)?.room.name : undefined);
    for (let i = 0; i < photos.length; i += 2) {
      ensure(cellH + 30);
      const y = doc.y;
      for (const [j, p] of photos.slice(i, i + 2).entries()) {
        const x = M + j * (cellW + gap);
        const k = Math.min(cellW / p.width, cellH / p.height);
        const w = p.width * k, h = p.height * k;
        doc.rect(x, y, cellW, cellH).fill(C.soft);
        try {
          doc.image(p.body, x + (cellW - w) / 2, y + (cellH - h) / 2, { width: w, height: h });
        } catch (e) {
          console.warn("[pdf] photo skipped", p.id, e);
        }
        const label = [roomName(p.roomId), p.caption || tp(`kind.${p.kind}`)].filter(Boolean).join(" · ");
        doc.font("R").fontSize(8.5).fillColor(C.muted).text(label, x, y + cellH + 4, { width: cellW, height: 22, ellipsis: true });
      }
      doc.y = y + cellH + 28;
    }
  }

  // Footer on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // Writing below the bottom margin makes pdfkit add a page, so lift the margin while drawing the footer.
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - M + 4;
    doc.font("R").fontSize(8).fillColor(C.muted)
      .text(`${company.name}${company.phone ? ` · ${company.phone}` : ""}`, M, y, { width: W / 2, lineBreak: false })
      .text(`${t("page")} ${i + 1} ${t("of")} ${range.count}`, M + W / 2, y, { width: W / 2, align: "right", lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
  doc.end();
  return done;
}
