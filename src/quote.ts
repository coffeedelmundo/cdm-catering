// Draft quotes: built from the repriced estimate, editable by the team, approved for finance.

import { money, type Estimate } from "./pricing";

export interface QuoteLine {
  label: string;
  qty: number;
  unitCents: number;
}

export interface Quote {
  lines: QuoteLine[];
  /** Delivery in cents; null means "to be confirmed". */
  deliveryCents: number | null;
  discountCents: number;
  discountLabel: string;
  /** Free text for finance (not shown to the client). */
  notes: string;
}

export function draftFromEstimate(est: Estimate, orgLabel: string): Quote {
  if (est.customQuote) {
    return {
      lines: [{ label: "Private Charter, 200+ passengers (custom quote)", qty: 1, unitCents: 0 }],
      deliveryCents: 0, discountCents: 0, discountLabel: "", notes: "Custom quote: set pricing before approving.",
    };
  }
  return {
    lines: est.lines.map((l) => ({ label: l.label, qty: l.qty, unitCents: l.unitCents })),
    deliveryCents: est.delivery.kind === "Quoted" ? null : est.delivery.cents,
    discountCents: est.discountCents,
    discountLabel: est.discountApplies ? `Community discount (10%, ${orgLabel})` : "",
    notes: est.delivery.kind === "Quoted" ? "Delivery fee needs to be set." : "",
  };
}

export interface QuoteTotals {
  subtotalCents: number;
  discountCents: number;
  deliveryCents: number;
  totalCents: number;
  deliveryText: string;
}

export function quoteTotals(q: Quote): QuoteTotals {
  const subtotalCents = q.lines.reduce((s, l) => s + Math.round(l.qty * l.unitCents), 0);
  const discountCents = Math.max(0, Math.min(q.discountCents, subtotalCents));
  const deliveryCents = q.deliveryCents ?? 0;
  return {
    subtotalCents, discountCents, deliveryCents,
    totalCents: subtotalCents - discountCents + deliveryCents,
    deliveryText: q.deliveryCents === null ? "To be confirmed" : q.deliveryCents === 0 ? "Included" : money(q.deliveryCents),
  };
}

/** Clean an edited quote coming from the review form. */
export function sanitizeQuote(input: any): Quote | null {
  if (!input || !Array.isArray(input.lines)) return null;
  const cents = (v: unknown) => {
    const n = Math.round(Number(v) * 100);
    return Number.isFinite(n) && n >= 0 && n < 100_000_000 ? n : 0;
  };
  const lines: QuoteLine[] = input.lines
    .map((l: any) => ({
      label: String(l?.label ?? "").trim().slice(0, 200),
      qty: Math.max(0, Math.min(100000, Number(l?.qty) || 0)),
      unitCents: cents(l?.unit),
    }))
    .filter((l: QuoteLine) => l.label && l.qty > 0)
    .slice(0, 50);
  const deliveryRaw = String(input.delivery ?? "").trim();
  return {
    lines,
    deliveryCents: deliveryRaw === "" ? null : cents(deliveryRaw),
    discountCents: cents(input.discount),
    discountLabel: String(input.discountLabel ?? "").trim().slice(0, 120),
    notes: String(input.notes ?? "").trim().slice(0, 4000),
  };
}
