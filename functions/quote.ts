// /quote?ref=CDM-1001&t=<signature>
// GET  → private page to review and edit the draft quote for a booking.
// POST → { ref, t, action, ... }
//        "save" | "approve" { quote }: save the quote; "approve" also emails finance (QUOTE_APPROVAL_TO).
//        "reopen": unlock an approved quote and email finance to hold invoicing.
//        "details" { order }: edit every booking detail (locked while approved).
//        "rebuild": replace the line items with a fresh draft from the current order (locked while approved).
//        "notes" { teamNotes }: private team notes, editable any time.
// Links are signed with QUOTE_SIGNING_SECRET and only appear in the team notification email.

import { estimate, money, PACKAGES } from "../src/pricing";
import { draftFromEstimate, quoteTotals, sanitizeQuote, type Quote } from "../src/quote";
import { rowToBooking } from "../src/rows";
import { currentQuote } from "../src/quote-current";
import { verifyRef, addressList } from "../src/sign";
import { approvedQuote } from "../emails/approved-quote";
import { validateBooking } from "../src/validate";
import { orderEditorHtml, orderEditorScript, ADMIN_AVAILABILITY } from "../src/order-editor";
import { esc, orgTypeLabel, longDate, time12, menuRows, budgetLabel } from "../emails/shared";

interface Env {
  DB: D1Database;
  RESEND_API_KEY: string;
  FROM_EMAIL: string;
  QUOTE_SIGNING_SECRET: string;
  QUOTE_APPROVAL_TO: string;
  QUOTE_APPROVAL_BCC?: string;
  RESEND_API_URL?: string;
}

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function load(env: Env, ref: string) {
  return env.DB.prepare("SELECT * FROM bookings WHERE ref = ?").bind(ref).first<Record<string, any>>();
}



const dollars = (c: number) => (c / 100).toFixed(2);

function page(row: Record<string, any>, q: Quote, ref: string, t: string, approvers: string[]): string {
  const b = rowToBooking(row);
  const approved = row.quote_status === "approved";
  const reopened = row.quote_status === "reopened";
  const pt = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" }) + " PT";
  const info: [string, string][] = [
    ["Client", b.organization ? `${b.name}, ${b.organization}` : b.name],
    ["Email", b.email], ...(b.ccEmails?.length ? [["CC on emails", b.ccEmails.join(", ")] as [string, string]] : []),
    ["Phone", b.phone || "Not provided"], ["Booking for", orgTypeLabel(b)],
    ["Event", `${longDate(b.eventDate)}, ${time12(b.arrivalTime)}`], ["Guests", String(b.guests)], ["Budget", budgetLabel(b)],
    ["Address", b.zip ? `${b.address} ${b.zip}` : b.address], ...menuRows(b),
  ];
  const rows = q.lines.map((l) => `<tr>
    <td><input aria-label="Item" class="label" value="${esc(l.label)}"></td>
    <td><input aria-label="Quantity" class="qty" type="number" min="0" step="any" value="${l.qty}"></td>
    <td><input aria-label="Unit price" class="unit" type="number" min="0" step="0.01" value="${dollars(l.unitCents)}"></td>
    <td class="amt"></td>
    <td><button type="button" class="rm" aria-label="Remove line">×</button></td></tr>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Quote ${esc(ref)} | CDM</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--jade:#00775c;--gold:#ffba00;--red:#C0392B;--muted:#555;--border:#d0d0d0}
*{box-sizing:border-box}body{margin:0;background:#f5f5f7;font:16px/1.5 Barlow,Arial,sans-serif;color:#000}
header{background:#000;color:#f5f5f7;padding:20px}header p{margin:0;font:12px JetBrains Mono,monospace;letter-spacing:.2em;color:var(--gold)}
h1,h2{font-family:"Barlow Condensed",sans-serif;text-transform:uppercase;letter-spacing:.04em;margin:.2em 0}
main{max-width:900px;margin:0 auto;padding:20px 16px 60px}.card{background:#fff;border:1px solid var(--border);border-radius:8px;padding:20px;margin-bottom:16px}
dl{display:grid;grid-template-columns:160px 1fr;gap:6px 12px;margin:0}dt{color:var(--muted)}dd{margin:0;font-weight:600;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse}th{text-align:left;font:11px JetBrains Mono,monospace;color:var(--muted);padding:6px 4px;border-bottom:1.5px solid #000}
td{padding:6px 4px;border-bottom:1px solid #ececec;vertical-align:middle}td.amt{font-family:JetBrains Mono,monospace;text-align:right;white-space:nowrap;color:var(--jade)}
input,textarea{width:100%;min-height:44px;padding:8px 10px;font:inherit;border:1.5px solid var(--border);border-radius:4px}input:focus,textarea:focus{outline:2px solid var(--jade);border-color:var(--jade)}
.qty{width:90px}.unit{width:120px}button{min-height:44px;min-width:44px;font:600 15px Barlow,sans-serif;border-radius:4px;cursor:pointer;border:2px solid #000;background:#fff;padding:8px 16px}
.rm{border-color:var(--border)}.primary{background:var(--gold);border-color:var(--gold);text-transform:uppercase;letter-spacing:.06em}.dark{background:#000;color:#fff;text-transform:uppercase;letter-spacing:.06em}
.row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px}label{display:block;font-weight:600;margin-bottom:4px}
.total{display:flex;justify-content:space-between;font:700 24px "Barlow Condensed",sans-serif;text-transform:uppercase;margin-top:12px}.total span:last-child{font-family:JetBrains Mono,monospace;color:var(--jade)}
.actions{display:flex;flex-wrap:wrap;gap:12px;justify-content:flex-end}.msg{padding:12px 14px;border-radius:4px;margin-bottom:16px;font-weight:600}.ok{background:rgba(0,148,115,.1);color:var(--jade)}.warn{background:rgba(255,186,0,.15);color:#5c4300}.qhead{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
.pdf{display:inline-flex;align-items:center;min-height:44px;padding:8px 16px;border-radius:4px;background:var(--gold);color:#000;font:600 14px Barlow,sans-serif;text-transform:uppercase;letter-spacing:.06em;text-decoration:none}
fieldset.lock{border:0;padding:0;margin:0;min-width:0}
summary{cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary h2{display:inline-block;margin-right:12px}summary h2::before{content:"+ ";color:var(--jade)}details[open] summary h2::before{content:"− "}
fieldset.group{border:1px solid var(--border);border-radius:6px;padding:12px 14px;margin:14px 0}fieldset.group legend{font-weight:600;padding:0 6px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px}select{width:100%;min-height:44px;padding:8px 10px;font:inherit;border:1.5px solid var(--border);border-radius:4px;background:#fff}
.checks{display:flex;flex-wrap:wrap;gap:6px 16px}.check{display:inline-flex;align-items:center;gap:8px;min-height:40px;font-weight:400;margin:0}.check input{width:20px;min-height:20px;height:20px}
.origin-row{display:grid;grid-template-columns:1fr 160px;gap:10px;align-items:center;border-bottom:1px solid #ececec;padding:4px 0}
.nums{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 14px}.num input{width:100%}.sub{font-weight:600;margin:14px 0 6px}.mini{margin:10px 0 2px;color:var(--muted);font-size:14px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}fieldset.lock:disabled input,fieldset.lock:disabled textarea{background:#f5f5f7;color:#333}fieldset.lock:disabled #add,fieldset.lock:disabled .rm{display:none}.err{background:rgba(192,57,43,.08);color:#8e2a1f}
.fine{font-size:13px;color:var(--muted)}@media(max-width:640px){.grid2,.nums{grid-template-columns:1fr}.origin-row{grid-template-columns:1fr 130px}dl{grid-template-columns:1fr}.row{grid-template-columns:1fr}.qty,.unit{width:70px}}
</style></head><body>
<header class="qhead"><div><p>QUOTE ${esc(ref)} · ${esc(PACKAGES[b.package].name.toUpperCase())}</p><h1>Review and approve quote</h1></div>
<a class="pdf" href="/quote-pdf?ref=${encodeURIComponent(ref)}&amp;t=${encodeURIComponent(t)}" download>Download PDF</a></header>
<main>
${approved ? `<div class="msg ok">Approved ${esc(pt(row.quote_approved_at))} and sent to finance. This quote is locked. To change anything, reopen it below and finance will be asked to hold invoicing.</div>` : ""}
${reopened ? `<div class="msg warn">Reopened for changes ${esc(pt(row.quote_reopened_at))}. Finance was asked to hold invoicing. Make your edits, then approve again to send the revised quote.</div>` : ""}
<div id="msg" role="alert"></div>
<section class="card"><h2>Team notes</h2>
<p class="fine">Private to the Coffee Del Mundo team. Clients and finance never see these. You can edit them any time, even after approval.</p>
<label for="teamNotes" class="sr">Team notes</label><textarea id="teamNotes" rows="4" placeholder="Call notes, setup details, follow ups">${esc(row.team_notes ?? "")}</textarea>
<p class="fine" id="teamNotesSaved">${row.team_notes_updated_at ? `Last saved ${esc(pt(row.team_notes_updated_at))}` : ""}</p>
<div class="actions"><button type="button" id="saveNotes">Save notes</button></div>
</section>
<section class="card"><h2>Request</h2><dl>${info.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
${b.notes ? `<p><strong>Notes from client:</strong></p><p style="white-space:pre-wrap">${esc(b.notes)}</p>` : ""}</section>
<fieldset class="lock" ${approved ? "disabled" : ""}>
<details class="card" id="editOrder"><summary><h2>Edit order details</h2><span class="fine">Change the client, event, flight, flavors, quantities, or client notes</span></summary>
<form id="order" onsubmit="return false">${orderEditorHtml(b)}
<div id="orderMsg" role="alert"></div>
<div class="actions"><button type="button" class="dark" id="saveOrder">Save order details</button></div>
<p class="fine" style="text-align:right">The PDF shows the last saved quote, so save your draft before downloading. Saving updates the request above and the estimate. Line items below do not change until you click "Update line items to match order".</p>
</form></details>
<section class="card"><h2>Line items</h2>
<p><button type="button" id="rebuild">Update line items to match order</button> <span class="fine">Replaces the line items, discount, and delivery with fresh pricing from the order. Your notes for finance are kept.</span></p>
<table><thead><tr><th>Item</th><th>Qty</th><th>Unit ($)</th><th style="text-align:right">Amount</th><th></th></tr></thead><tbody id="lines">${rows}</tbody></table>
<p><button type="button" id="add">Add line</button></p>
<div class="row">
<div><label for="discountLabel">Discount label</label><input id="discountLabel" value="${esc(q.discountLabel)}" placeholder="Community discount (10%)"></div>
<div><label for="discount">Discount ($)</label><input id="discount" type="number" min="0" step="0.01" value="${dollars(q.discountCents)}"></div>
<div><label for="delivery">Delivery ($, blank = to be confirmed)</label><input id="delivery" type="number" min="0" step="0.01" value="${q.deliveryCents === null ? "" : dollars(q.deliveryCents)}"></div>
</div>
<p class="fine" id="breakdown"></p>
<div class="total"><span>Total</span><span id="total"></span></div>
<label for="notes" style="margin-top:12px">Notes for finance</label><textarea id="notes" rows="3">${esc(q.notes)}</textarea>
</section>
</fieldset>
<div class="actions">
${approved ? `<button type="button" class="dark" id="reopen">Reopen for changes</button>` : `<button type="button" class="dark" id="save">Save draft</button>
<button type="button" class="primary" id="approve">${reopened ? "Approve and send revised quote" : "Approve and send to finance"}</button>`}
</div>
<p class="fine" style="text-align:right">${approved ? `Reopening emails ${esc(approvers.join(" and "))} to hold invoicing until the revised quote arrives.` : `Approving emails the ${reopened ? "revised" : "final"} quote to ${esc(approvers.join(" and "))}. The client is not emailed.`}</p>
</main>
<script>
const REF=${JSON.stringify(ref)},T=${JSON.stringify(t)};
const $=s=>document.querySelector(s),fmt=c=>"$"+(c/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
function rowHTML(){return '<td><input aria-label="Item" class="label"></td><td><input aria-label="Quantity" class="qty" type="number" min="0" step="any" value="1"></td><td><input aria-label="Unit price" class="unit" type="number" min="0" step="0.01" value="0.00"></td><td class="amt"></td><td><button type="button" class="rm" aria-label="Remove line">×</button></td>'}
function collect(){return{lines:[...document.querySelectorAll("#lines tr")].map(r=>({label:r.querySelector(".label").value,qty:r.querySelector(".qty").value,unit:r.querySelector(".unit").value})),discountLabel:$("#discountLabel").value,discount:$("#discount").value,delivery:$("#delivery").value,notes:$("#notes").value}}
function recalc(){let sub=0;document.querySelectorAll("#lines tr").forEach(r=>{const a=Math.round((+r.querySelector(".qty").value||0)*(+r.querySelector(".unit").value||0)*100);r.querySelector(".amt").textContent=fmt(a);sub+=a});
const d=Math.min(Math.round((+$("#discount").value||0)*100),sub),dv=$("#delivery").value===""?null:Math.round((+$("#delivery").value||0)*100);
$("#breakdown").textContent="Subtotal "+fmt(sub)+(d?" · Discount −"+fmt(d):"")+" · Delivery "+(dv===null?"to be confirmed":dv===0?"included":fmt(dv));
$("#total").textContent=fmt(sub-d+(dv||0))+(dv===null?" + delivery":"")}
document.addEventListener("input",recalc);
$("#lines").addEventListener("click",e=>{if(e.target.classList.contains("rm")){e.target.closest("tr").remove();recalc()}});
$("#add").onclick=()=>{const tr=document.createElement("tr");tr.innerHTML=rowHTML();$("#lines").appendChild(tr);tr.querySelector(".label").focus();recalc()};
async function send(action){const m=$("#msg");m.className="";m.textContent="";
if(action==="approve"&&!confirm("Approve this quote and email it to finance?"))return;
if(action==="reopen"&&!confirm("Reopen this quote for changes? Finance will be emailed to hold invoicing."))return;
document.querySelectorAll(".actions button").forEach(b=>b.disabled=true);
try{const r=await fetch(location.pathname,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({ref:REF,t:T,action,quote:collect()})});const o=await r.json();
m.className="msg "+(o.ok?"ok":"err");m.textContent=o.message||(o.ok?"Saved.":"Something went wrong.");if(o.ok&&(action==="approve"||action==="reopen"))setTimeout(()=>location.reload(),1500)}catch(e){m.className="msg err";m.textContent="Could not reach the server. Try again."}
document.querySelectorAll(".actions button").forEach(b=>b.disabled=false);m.scrollIntoView({behavior:"smooth"})}
${orderEditorScript()}
async function post(payload){const r=await fetch(location.pathname,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({ref:REF,t:T,...payload})});return r.json().catch(()=>({ok:false,message:"Something went wrong."}))}
function flash(o){const m=$("#msg");m.className="msg "+(o.ok?"ok":"err");m.innerHTML="";const lines=o.errors&&o.errors.length?o.errors:[o.message||(o.ok?"Saved.":"Something went wrong.")];
lines.forEach(t=>{const p=document.createElement("div");p.textContent=t;m.appendChild(p)});m.scrollIntoView({behavior:"smooth"})}
function reloadWith(o){try{sessionStorage.setItem("quoteMsg",JSON.stringify(o))}catch(e){}location.reload()}
try{const s=sessionStorage.getItem("quoteMsg");if(s){sessionStorage.removeItem("quoteMsg");flash(JSON.parse(s))}}catch(e){}
$("#saveNotes").onclick=async()=>{const b=$("#saveNotes");b.disabled=true;const o=await post({action:"notes",teamNotes:$("#teamNotes").value});b.disabled=false;
if(o.ok)$("#teamNotesSaved").textContent=o.message;else flash(o)};
if($("#saveOrder"))$("#saveOrder").onclick=async()=>{const b=$("#saveOrder");b.disabled=true;b.textContent="Saving...";const o=await post({action:"details",order:collectOrder()});b.disabled=false;b.textContent="Save order details";
if(o.ok)return reloadWith(o);const m=$("#orderMsg");m.className="msg err";m.innerHTML="";[o.message||"Not saved."].concat(o.errors||[]).forEach(t=>{const d=document.createElement("div");d.textContent=t;m.appendChild(d)});m.scrollIntoView({behavior:"smooth",block:"center"})};
if($("#rebuild"))$("#rebuild").onclick=async()=>{if(!confirm("Replace the line items with fresh pricing from the order? Unsaved line item edits will be lost."))return;const o=await post({action:"rebuild"});if(o.ok)reloadWith(o);else flash(o)};
if($("#save"))$("#save").onclick=()=>send("save");if($("#approve"))$("#approve").onclick=()=>send("approve");if($("#reopen"))$("#reopen").onclick=()=>send("reopen");recalc();
</script></body></html>`;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (!(await verifyRef(ref, t, env.QUOTE_SIGNING_SECRET))) return html("<h1>Link not valid</h1>", 403);
  const row = await load(env, ref);
  if (!row) return html("<h1>Booking not found</h1>", 404);
  return html(page(row, currentQuote(row), ref, t, addressList(env.QUOTE_APPROVAL_TO)));
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: any;
  try { body = await request.json(); } catch { return json({ ok: false, message: "Bad request." }, 400); }
  const ref = String(body?.ref ?? "");
  if (!(await verifyRef(ref, String(body?.t ?? ""), env.QUOTE_SIGNING_SECRET))) return json({ ok: false, message: "Link not valid." }, 403);
  const row = await load(env, ref);
  if (!row) return json({ ok: false, message: "Booking not found." }, 404);

  const from = env.FROM_EMAIL || "Fuel Your Mundo Catering <hello@fuelyourmundo.com>";
  const sender = (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
  const to = addressList(env.QUOTE_APPROVAL_TO);
  const sendMail = async (mail: { subject: string; html: string; text: string }, replyTo: string, bcc: string[] = []) => {
    const res = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `CDM Quotes <${sender}>`, to, ...(bcc.length ? { bcc } : {}), reply_to: replyTo, ...mail }),
    }).catch(() => null);
    const out = res ? ((await res.json().catch(() => ({}))) as { id?: string; message?: string }) : {};
    if (!res || !res.ok || !out.id) console.error("Quote email failed", res?.status, out.message ?? out);
    return res && res.ok && out.id ? out.id : null;
  };

  // Reopen an approved quote so it can be changed; finance is told to hold invoicing.
  if (body.action === "reopen") {
    if (row.quote_status !== "approved") return json({ ok: false, message: "This quote is not approved, so there is nothing to reopen." }, 409);
    const total = row.quote_total != null ? money(Math.round(Number(row.quote_total) * 100)) : "";
    const who = row.organization || row.name;
    const mailed = to.length ? await sendMail({
      subject: `Hold invoicing: quote ${ref} reopened for changes`,
      html: `<p>Quote <strong>${esc(ref)}</strong> for ${esc(who)}${total ? ` (${esc(total)})` : ""} was reopened for changes.</p><p>Please hold invoicing. A revised quote will follow.</p>`,
      text: `Quote ${ref} for ${who}${total ? ` (${total})` : ""} was reopened for changes.\n\nPlease hold invoicing. A revised quote will follow.`,
    }, sender) : null;
    await env.DB.prepare("UPDATE bookings SET quote_status = 'reopened', quote_reopened_at = ? WHERE id = ?").bind(new Date().toISOString(), row.id).run();
    return json({ ok: true, message: mailed
      ? `Reopened. Finance (${to.join(" and ")}) was emailed to hold invoicing. You can edit the quote now.`
      : "Reopened, but the email to finance failed. Let them know directly to hold invoicing. You can edit the quote now." });
  }
  // Private team notes: editable any time, even on an approved quote.
  if (body.action === "notes") {
    const notes = String(body.teamNotes ?? "").slice(0, 10000);
    const at = new Date().toISOString();
    await env.DB.prepare("UPDATE bookings SET team_notes = ?, team_notes_updated_at = ? WHERE id = ?").bind(notes, at, row.id).run();
    return json({ ok: true, message: `Notes saved ${new Date(at).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" })} PT` });
  }

  if (row.quote_status === "approved") return json({ ok: false, message: "This quote is approved and locked. Reopen it before making changes." }, 409);

  // Edit every booking detail. Same checks as the survey, but any roast or keg is allowed and past dates are kept.
  if (body.action === "details") {
    const v = validateBooking({ ...(body.order ?? {}), sourcePage: row.source_page ?? "" }, new Date(0), ADMIN_AVAILABILITY, { relaxed: true });
    if (!v.ok) return json({ ok: false, message: "Not saved.", errors: v.errors }, 400);
    const d = v.data;
    const est = estimate({ package: d.package, guests: d.guests, orgType: d.orgType, qty: d.qty, addons: d.addons, menuBoard: d.menuBoard });
    await env.DB.prepare(`UPDATE bookings SET
      name = ?, organization = ?, org_type = ?, email = ?, cc_emails = ?, phone = ?, event_date = ?, arrival_time = ?, address = ?, zip = ?, service_area = ?,
      guests = ?, event_type = ?, budget = ?, package = ?, origins = ?, origin_roasts = ?, cold_brew_flavors = ?, loaf_flavors = ?, cookie_flavors = ?,
      charter_menu = ?, qty_c96 = ?, qty_c25 = ?, qty_bottles = ?, qty_loaf = ?, qty_packs = ?, addon_hours = ?, addon_favors = ?, addon_loaf = ?,
      addon_cookies = ?, addon_oat = ?, addon_almond = ?, addon_coconut = ?, addon_water8 = ?, addon_water16 = ?, menu_board = ?, notes = ?,
      subtotal = ?, discount = ?, delivery = ?, total_estimate = ?, details_updated_at = ?
      WHERE id = ?`).bind(
      d.name, d.organization || null, d.orgType, d.email, d.ccEmails.length ? JSON.stringify(d.ccEmails) : null, d.phone || null, d.eventDate, d.arrivalTime || null, d.address, d.zip, d.serviceArea,
      d.guests, d.occasion || null, d.budget || null, d.package, JSON.stringify(d.origins),
      Object.keys(d.originRoasts).length ? JSON.stringify(d.originRoasts) : null,
      JSON.stringify(d.coldBrewFlavors), JSON.stringify(d.loafFlavors), JSON.stringify(d.cookieFlavors),
      d.charterMenu ? JSON.stringify(d.charterMenu) : null, d.qty.c96, d.qty.c25, d.qty.bottles, d.qty.loaf, d.qty.packs,
      d.addons.hours, d.addons.favors, d.addons.loaf, d.addons.cookies, d.addons.oat, d.addons.almond, d.addons.coconut, d.addons.water8, d.addons.water16,
      d.menuBoard ? 1 : 0, d.notes || null,
      est.customQuote ? null : est.subtotalCents / 100, est.customQuote ? null : est.discountCents / 100,
      est.deliveryStored, est.totalLabel, new Date().toISOString(), row.id,
    ).run();
    return json({ ok: true, message: `Order details saved. New estimate: ${est.totalLabel}. Click "Update line items to match order" to reprice the quote.` });
  }

  // Replace the line items with a fresh draft from the order as it is now.
  if (body.action === "rebuild") {
    const b = rowToBooking(row);
    const est = estimate({ package: b.package, guests: b.guests, orgType: b.orgType, qty: b.qty, addons: b.addons, menuBoard: b.menuBoard });
    const fresh = draftFromEstimate(est, orgTypeLabel(b));
    fresh.notes = currentQuote(row).notes || fresh.notes;
    const t = quoteTotals(fresh);
    await env.DB.prepare("UPDATE bookings SET quote_json = ?, quote_total = ? WHERE id = ?").bind(JSON.stringify(fresh), t.totalCents / 100, row.id).run();
    return json({ ok: true, message: `Line items updated from the order. Quote total ${money(t.totalCents)}.` });
  }

  const q = sanitizeQuote(body.quote);
  if (!q || !q.lines.length) return json({ ok: false, message: "Add at least one line item with a quantity." }, 400);
  const totals = quoteTotals(q);

  await env.DB.prepare("UPDATE bookings SET quote_json = ?, quote_total = ? WHERE id = ?")
    .bind(JSON.stringify(q), totals.totalCents / 100, row.id).run();

  if (body.action !== "approve") return json({ ok: true, message: `Draft saved. Total ${money(totals.totalCents)}.` });

  if (!to.length) return json({ ok: false, message: "No finance address is configured (QUOTE_APPROVAL_TO)." }, 500);
  const approvedAt = new Date().toISOString();
  const b = rowToBooking(row);
  const mail = approvedQuote(ref, b, q, approvedAt);
  const revised = row.quote_status === "reopened";
  if (revised) {
    mail.subject = `Revised: ${mail.subject}`;
    mail.text = `REVISED QUOTE: this replaces the earlier approved quote for ${ref}.\n\n${mail.text}`;
    mail.html = mail.html.replace(/<body([^>]*)>/, `<body$1><div style="background:#fff3cd;color:#5c4300;padding:12px 16px;font-family:Arial,sans-serif;font-weight:bold;">Revised quote: this replaces the earlier approved quote for ${esc(ref)}.</div>`);
  }
  const sentId = await sendMail(mail, b.email, addressList(env.QUOTE_APPROVAL_BCC ?? ""));
  if (!sentId) return json({ ok: false, message: "Quote saved, but the email to finance failed. Try again in a few minutes." }, 502);
  await env.DB.prepare("UPDATE bookings SET quote_status = 'approved', quote_approved_at = ?, resend_quote_id = ?, status = CASE WHEN status = 'new' THEN 'quoted' ELSE status END WHERE id = ?")
    .bind(approvedAt, sentId, row.id).run();
  return json({ ok: true, message: `${revised ? "Revised quote approved" : "Approved"}. The quote for ${money(totals.totalCents)} was emailed to ${to.join(" and ")}.` });
};
