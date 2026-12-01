// GET /admin            → private list of every catering request and unfinished lead
// GET /admin?format=csv → the same requests as a CSV download
// Protected with HTTP Basic auth (user "cdm", password = ADMIN_PASSWORD secret).

import { checkAdmin } from "../../src/admin-auth";
import { reviewLink, type MailEnv } from "../../src/notify";
import { PACKAGES, budgetById, ORG_TYPES, type PackageId, type OrgType } from "../../src/catalog";
import { esc } from "../../emails/shared";
import { serviceAreaFlag } from "../../src/service-area";

interface Env extends MailEnv {
  DB: D1Database;
  ADMIN_PASSWORD: string;
}

const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "same-origin" };

const pt = (iso: string) => iso
  ? new Date(iso).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
  : "";
const day = (d: string) => d
  ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" })
  : "";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const denied = checkAdmin(request, env.ADMIN_PASSWORD);
  if (denied) return denied;
  const url = new URL(request.url);

  const bookings = (await env.DB.prepare("SELECT * FROM bookings ORDER BY id DESC LIMIT 500").all<Record<string, any>>()).results;

  if (url.searchParams.get("format") === "csv") {
    const cols = ["ref", "created_at", "status", "quote_status", "name", "organization", "org_type", "email", "phone", "event_date", "arrival_time", "guests", "budget", "address", "zip", "service_area", "event_type", "package", "total_estimate", "quote_total", "notes", "team_notes"];
    const csv = [cols.join(","), ...bookings.map((r) => cols.map((c) => csvCell(c === "budget" ? budgetById(r.budget)?.label ?? "" : r[c])).join(","))].join("\n");
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="cdm-catering-requests.csv"`, "cache-control": "no-store" } });
  }

  const leads = (await env.DB.prepare("SELECT * FROM leads WHERE booking_ref IS NULL ORDER BY updated_at DESC LIMIT 200").all<Record<string, any>>()).results;

  const rows = await Promise.all(bookings.map(async (r) => {
    const link = await reviewLink(env, url.origin, r.ref);
    const quote = r.quote_status === "approved" ? `<span class="pill ok">Approved</span>` : r.quote_status === "reopened" ? `<span class="pill warn">Reopened</span>` : `<span class="pill">Draft</span>`;
    return `<tr>
      <td><strong>${esc(r.ref)}</strong><br><small>${esc(pt(r.created_at))}</small></td>
      <td>${esc(r.name)}${r.organization ? `<br><small>${esc(r.organization)}</small>` : ""}<br><small>${esc(ORG_TYPES[r.org_type as OrgType] ?? r.org_type)}</small>${r.team_notes ? `<br><small class="tnote" title="${esc(r.team_notes)}">Note: ${esc(String(r.team_notes).slice(0, 80))}${String(r.team_notes).length > 80 ? "..." : ""}</small>` : ""}</td>
      <td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.phone ? `<br><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ""}</td>
      <td>${esc(day(r.event_date))}<br><small>${esc(r.guests)} guests${r.zip ? ` · ${esc(r.zip)}` : ""}</small>${serviceAreaFlag(r.service_area) ? `<br><span class="pill warn">${esc(serviceAreaFlag(r.service_area))}</span>` : ""}</td>
      <td>${esc(PACKAGES[r.package as PackageId]?.name ?? r.package)}<br><small>Budget: ${esc(budgetById(r.budget)?.label ?? "Not given")}</small></td>
      <td class="num">${esc(r.quote_total != null ? "$" + Number(r.quote_total).toFixed(2) : r.total_estimate)}<br>${quote}</td>
      <td class="actions">
        ${link ? `<a class="btn" href="${esc(link)}">Review quote</a><a class="btn light" href="${esc(link.replace("/quote?", "/quote-pdf?"))}" download>Download PDF</a>` : ""}
        <form method="post" action="/admin/resend" onsubmit="return confirm('Resend both emails for ${esc(r.ref)} to the client and the team?')">
          <input type="hidden" name="ref" value="${esc(r.ref)}"><button class="btn light">Resend emails</button>
        </form>
      </td>
    </tr>`;
  }));

  const leadRows = leads.map((l) => `<tr>
    <td>${esc(pt(l.updated_at))}</td>
    <td>${esc(l.name ?? "")}${l.organization ? `<br><small>${esc(l.organization)}</small>` : ""}</td>
    <td><a href="mailto:${esc(l.email)}">${esc(l.email)}</a>${l.phone ? `<br><a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>` : ""}</td>
    <td>${esc(l.guests ?? "")}${l.event_date ? `<br><small>${esc(day(l.event_date))}</small>` : ""}</td>
    <td>${esc(budgetById(l.budget)?.label ?? "")}</td>
  </tr>`).join("");

  const msg = url.searchParams.get("msg");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Inquiries | CDM Catering</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f5f7;font:15px/1.45 Barlow,Arial,sans-serif;color:#000}
header{background:#000;color:#f5f5f7;padding:18px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
header p{margin:0;font:12px JetBrains Mono,monospace;letter-spacing:.2em;color:#ffba00}h1,h2{font-family:"Barlow Condensed",sans-serif;text-transform:uppercase;letter-spacing:.04em;margin:.2em 0}
main{max-width:1200px;margin:0 auto;padding:20px 16px 60px}.card{background:#fff;border:1px solid #d0d0d0;border-radius:8px;padding:16px;margin-bottom:20px;overflow-x:auto}
table{width:100%;border-collapse:collapse;min-width:760px}th{text-align:left;font:11px JetBrains Mono,monospace;color:#555;padding:8px 6px;border-bottom:1.5px solid #000;text-transform:uppercase}
td{padding:10px 6px;border-bottom:1px solid #ececec;vertical-align:top}small{color:#555}td.num{font-family:JetBrains Mono,monospace;color:#00775c}
a{color:#00775c}.btn{display:inline-flex;align-items:center;min-height:40px;padding:6px 12px;border-radius:4px;background:#ffba00;color:#000;border:2px solid #ffba00;font:600 13px Barlow,sans-serif;text-transform:uppercase;letter-spacing:.05em;text-decoration:none;cursor:pointer;margin:0 6px 6px 0}
.btn.light{background:#fff;border-color:#000}.btn.dark{background:#000;color:#fff;border-color:#000}td.actions form{display:inline}
.pill{display:inline-block;margin-top:4px;padding:1px 8px;border:1.5px solid #d0d0d0;border-radius:3px;font:11px JetBrains Mono,monospace;color:#555}.pill.ok{border-color:#009473;color:#00775c}.tnote{display:inline-block;margin-top:4px;padding:2px 6px;background:#fff3cd;border-radius:3px;color:#5c4300}.pill.warn{border-color:#C0392B;color:#8e2a1f;background:rgba(192,57,43,.08)}
.msg{padding:12px 14px;border-radius:4px;margin-bottom:16px;font-weight:600;background:rgba(0,148,115,.1);color:#00775c}.empty{color:#555;padding:12px 0}
</style></head><body>
<header><div><p>CDM CATERING</p><h1>Inquiries</h1></div><div><a class="btn" href="/admin/menu">Menu settings</a><a class="btn dark" href="/admin?format=csv">Download CSV</a></div></header>
<main>
${msg ? `<div class="msg" role="status">${esc(msg)}</div>` : ""}
<section class="card"><h2>Catering requests (${bookings.length})</h2>
${bookings.length ? `<table><thead><tr><th>Ref</th><th>Client</th><th>Contact</th><th>Event</th><th>Flight</th><th>Total</th><th></th></tr></thead><tbody>${rows.join("")}</tbody></table>` : `<p class="empty">No requests yet.</p>`}
</section>
<section class="card"><h2>Started, not finished (${leads.length})</h2>
<p><small>People who entered their email but did not submit the full request. Worth a follow up.</small></p>
${leads.length ? `<table><thead><tr><th>Last activity</th><th>Name</th><th>Contact</th><th>Guests</th><th>Budget</th></tr></thead><tbody>${leadRows}</tbody></table>` : `<p class="empty">None right now.</p>`}
</section>
</main></body></html>`;
  return new Response(html, { headers });
};
