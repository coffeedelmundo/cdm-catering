// GET /quote-pdf?ref=CDM-1001&t=<signature> → downloads the quote as a PDF.
// Uses the same signed links as /quote, so it works from /admin and from the quote page.

import { verifyRef } from "../src/sign";
import { rowToBooking } from "../src/rows";
import { currentQuote } from "../src/quote-current";
import { buildQuotePdf } from "../src/quote-pdf";

interface Env {
  DB: D1Database;
  QUOTE_SIGNING_SECRET: string;
  ASSETS: Fetcher;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (!(await verifyRef(ref, t, env.QUOTE_SIGNING_SECRET))) return new Response("Link not valid.", { status: 403 });
  const row = await env.DB.prepare("SELECT * FROM bookings WHERE ref = ?").bind(ref).first<Record<string, any>>();
  if (!row) return new Response("Booking not found.", { status: 404 });

  let logo: Uint8Array | null = null;
  try {
    const res = await env.ASSETS.fetch(new URL("/images/brand/cdm-badge-white.png", url.origin));
    if (res.ok) logo = new Uint8Array(await res.arrayBuffer());
  } catch { /* the PDF still works without the logo */ }

  const status = row.quote_status === "approved" ? "approved" : row.quote_status === "reopened" ? "reopened" : "draft";
  const pdf = await buildQuotePdf({
    ref, booking: rowToBooking(row), quote: currentQuote(row), status,
    issuedAt: row.quote_approved_at && status === "approved" ? new Date(row.quote_approved_at) : new Date(),
    logoPng: logo,
  });
  const name = `${ref} Coffee Del Mundo Quote.pdf`;
  return new Response(pdf as unknown as BodyInit, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
};
