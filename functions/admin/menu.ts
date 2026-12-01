// GET  /admin/menu → edit which roasts each origin comes in and which origins are on cold brew keg
// POST /admin/menu → save; the landing page, survey, and server checks pick it up automatically
// Protected with the same Basic auth as /admin.

import { checkAdmin } from "../../src/admin-auth";
import { loadAvailability, saveAvailability } from "../../src/menu-store";
import { ORIGINS, ROASTS, normalizeAvailability, originsWithRoast, kegOrigins, type Availability } from "../../src/catalog";
import { esc } from "../../emails/shared";

interface Env {
  DB: D1Database;
  ADMIN_PASSWORD: string;
}

const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

function warnings(av: Availability): string[] {
  const w: string[] = [];
  if (!originsWithRoast(av, "medium").length) w.push("No origin is set to medium roast, so Private Charter bookings cannot be completed.");
  if (!originsWithRoast(av, "dark").length) w.push("No origin is set to dark roast, so Private Charter bookings cannot be completed.");
  if (kegOrigins(av).length < 2) w.push("Fewer than 2 origins are on keg. Charters will be asked for only what is available.");
  if (!ORIGINS.some((o) => av[o.id].roasts.length)) w.push("No origin has a roast, so Economy and First Class bookings cannot be completed.");
  return w;
}

function page(av: Availability, msg: string): string {
  const rows = ORIGINS.map((o) => `<tr>
    <th scope="row">${esc(o.name)}<br><small>${esc(o.detail)} · ${esc(o.notes)}</small></th>
    ${ROASTS.map((r) => `<td><label class="box"><input type="checkbox" name="roast:${o.id}" value="${r.id}" ${av[o.id].roasts.includes(r.id) ? "checked" : ""}><span class="sr">${esc(o.name)} ${esc(r.label)}</span></label></td>`).join("")}
    <td><label class="box"><input type="checkbox" name="keg:${o.id}" value="1" ${av[o.id].keg ? "checked" : ""}><span class="sr">${esc(o.name)} on keg</span></label></td>
  </tr>`).join("");
  const warn = warnings(av);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Menu settings | CDM Catering</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f5f7;font:15px/1.45 Barlow,Arial,sans-serif;color:#000}
header{background:#000;color:#f5f5f7;padding:18px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
header p{margin:0;font:12px JetBrains Mono,monospace;letter-spacing:.2em;color:#ffba00}h1,h2{font-family:"Barlow Condensed",sans-serif;text-transform:uppercase;letter-spacing:.04em;margin:.2em 0}
main{max-width:900px;margin:0 auto;padding:20px 16px 60px}.card{background:#fff;border:1px solid #d0d0d0;border-radius:8px;padding:16px;margin-bottom:20px;overflow-x:auto}
table{width:100%;border-collapse:collapse}thead th{text-align:center;font:11px JetBrains Mono,monospace;color:#555;padding:8px 6px;border-bottom:1.5px solid #000;text-transform:uppercase}
thead th:first-child{text-align:left}tbody th{text-align:left;font-weight:600;padding:12px 6px;border-bottom:1px solid #ececec}tbody th small{font-weight:400;color:#555}
td{text-align:center;border-bottom:1px solid #ececec}.box{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;cursor:pointer}@media(max-width:480px){thead th{font-size:10px;letter-spacing:0;padding:8px 2px}tbody th small{display:none}}
.box input{width:22px;height:22px;accent-color:#000;margin:0}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.btn{display:inline-flex;align-items:center;min-height:44px;padding:8px 18px;border-radius:4px;background:#ffba00;color:#000;border:2px solid #ffba00;font:600 14px Barlow,sans-serif;text-transform:uppercase;letter-spacing:.05em;text-decoration:none;cursor:pointer}
.btn.dark{background:#000;color:#fff;border-color:#000}.msg{padding:12px 14px;border-radius:4px;margin-bottom:16px;font-weight:600;background:rgba(0,148,115,.1);color:#00775c}
.warn{padding:12px 14px;border-radius:4px;margin-bottom:16px;background:rgba(192,57,43,.08);border-left:4px solid #C0392B;color:#8e2a1f;font-weight:600}.warn p{margin:0 0 4px}
p.help{color:#555;margin:0 0 12px}
</style></head><body>
<header><div><p>CDM CATERING</p><h1>Menu settings</h1></div><a class="btn dark" href="/admin">Back to inquiries</a></header>
<main>
${msg ? `<div class="msg" role="status">${esc(msg)}</div>` : ""}
${warn.length ? `<div class="warn" role="alert">${warn.map((w) => `<p>${esc(w)}</p>`).join("")}</div>` : ""}
<form method="post" class="card">
<h2>Roasts and kegs</h2>
<p class="help">Check every roast you currently have for each destination, and which destinations are on cold brew keg. The website updates within a minute of saving: Economy and First Class clients pick from these roasts, and Private Charter clients pick their medium roast, dark roast, and keg destinations from them.</p>
<table><thead><tr><th>Destination</th>${ROASTS.map((r) => `<th>${esc(r.label)}</th>`).join("")}<th>On keg</th></tr></thead><tbody>${rows}</tbody></table>
<p style="margin-top:16px"><button class="btn" type="submit">Save menu</button></p>
</form>
</main></body></html>`;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const denied = checkAdmin(request, env.ADMIN_PASSWORD);
  if (denied) return denied;
  const msg = new URL(request.url).searchParams.get("msg") ?? "";
  return new Response(page(await loadAvailability(env.DB), msg), { headers });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = checkAdmin(request, env.ADMIN_PASSWORD);
  if (denied) return denied;
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return new Response("Forbidden", { status: 403 });

  const form = await request.formData();
  const raw: Record<string, { roasts: string[]; keg: boolean }> = {};
  for (const o of ORIGINS) {
    raw[o.id] = { roasts: form.getAll(`roast:${o.id}`).map(String), keg: form.get(`keg:${o.id}`) === "1" };
  }
  await saveAvailability(env.DB, normalizeAvailability(raw));
  return Response.redirect(`${url.origin}/admin/menu?msg=${encodeURIComponent("Menu saved. The website will show the change within a minute.")}`, 303);
};
