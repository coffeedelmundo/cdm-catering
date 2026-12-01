// Edit form for every detail of a booking, shown on the private quote page.
// The browser collects the form into the same shape the survey submits, and the server
// runs it through validateBooking with ADMIN_AVAILABILITY (the team may pick any roast or keg).

import {
  PACKAGES, PACKAGE_ORDER, HOLIDAY_ENABLED, ORIGINS, ROASTS, COLD_BREW_FLAVORS, LOAF_FLAVORS, COOKIE_FLAVORS,
  CHARTER_DRINKS, ORG_TYPES, OCCASIONS, BUDGETS, QTY_LABELS, ADDON_LABELS, type Availability, type QtyKey, type AddonKey,
} from "./catalog";
import type { Booking } from "./validate";

/** The team is not limited by the public roast and keg settings when editing an order. */
export const ADMIN_AVAILABILITY: Availability = Object.fromEntries(
  ORIGINS.map((o) => [o.id, { roasts: ["light", "medium", "dark"], keg: true }]),
);

const e = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const QTY_KEYS: QtyKey[] = ["c96", "c25", "bottles", "loaf", "packs"];
const ADDON_KEYS: AddonKey[] = ["hours", "favors", "loaf", "cookies", "oat", "almond", "coconut", "water8", "water16"];

function text(id: string, label: string, value: string, attrs = ""): string {
  return `<div><label for="o-${id}">${e(label)}</label><input id="o-${id}" name="o_${id}" value="${e(value)}" ${attrs}></div>`;
}
function select(id: string, label: string, value: string, options: [string, string][]): string {
  return `<div><label for="o-${id}">${e(label)}</label><select id="o-${id}" name="o_${id}">${options
    .map(([v, l]) => `<option value="${e(v)}" ${v === value ? "selected" : ""}>${e(l)}</option>`).join("")}</select></div>`;
}
function checks(name: string, items: [string, string][], selected: string[]): string {
  return `<div class="checks">${items.map(([v, l]) =>
    `<label class="check"><input type="checkbox" name="${name}" value="${e(v)}" ${selected.includes(v) ? "checked" : ""}> ${e(l)}</label>`).join("")}</div>`;
}
function num(group: string, key: string, label: string, value: number): string {
  return `<div class="num" data-${group}="${key}"><label for="o-${group}-${key}">${e(label)}</label><input id="o-${group}-${key}" type="number" min="0" step="1" value="${value}"></div>`;
}

export function orderEditorHtml(b: Booking): string {
  const pkgs = PACKAGE_ORDER.filter((id) => HOLIDAY_ENABLED || !PACKAGES[id].holiday || id === b.package);
  const cm = b.charterMenu ?? { medium: "", dark: "", coldOrigins: [], coffees: [], teas: [] };
  const originOpts: [string, string][] = ORIGINS.map((o) => [o.id, o.name]);
  return `
<fieldset class="group"><legend>Client</legend><div class="grid2">
${text("name", "Full name", b.name, "required autocomplete=off")}
${text("organization", "Company, organization, or host", b.organization)}
${text("email", "Email", b.email, 'type="email" required')}
${text("phone", "Phone", b.phone, 'type="tel"')}
${text("cc", "CC on emails and invoice (comma separated)", (b.ccEmails ?? []).join(", "), 'autocomplete="off" placeholder="ap@company.com, manager@company.com"')}
${select("orgType", "Booking for", b.orgType, Object.entries(ORG_TYPES))}
</div></fieldset>

<fieldset class="group"><legend>Event</legend><div class="grid2">
${text("eventDate", "Event date", b.eventDate, 'type="date" required')}
${text("arrivalTime", "Arrival time", b.arrivalTime, 'type="time"')}
${text("guests", "Guests", String(b.guests), 'type="number" min="1" required')}
${select("occasion", "Occasion", b.occasion, [["", "Not specified"], ...OCCASIONS.map((o): [string, string] => [o, o])])}
${text("address", "Delivery or event address", b.address, "required")}
${text("zip", "ZIP code", b.zip, 'inputmode="numeric" maxlength="5" required')}
${select("budget", "Budget", b.budget, [["", "Not given"], ...BUDGETS.map((x): [string, string] => [x.id, x.label])])}
</div></fieldset>

<fieldset class="group"><legend>Flight</legend>
${select("package", "Package", b.package, pkgs.map((id): [string, string] => [id, PACKAGES[id].name]))}

<div data-when="origins"><p class="sub">Destinations and roast</p>
<div class="origins">${ORIGINS.map((o) => `<div class="origin-row">
<label class="check"><input type="checkbox" name="o_origin" value="${o.id}" ${b.origins.includes(o.id) ? "checked" : ""}> ${e(o.name)}</label>
<select aria-label="${e(o.name)} roast" name="o_roast_${o.id}"><option value="">Roast</option>${ROASTS.map((r) =>
  `<option value="${r.id}" ${b.originRoasts?.[o.id] === r.id ? "selected" : ""}>${e(r.label)}</option>`).join("")}</select></div>`).join("")}</div></div>

<div data-when="setMenu"><p class="sub">Charter bar menu</p><div class="grid2">
${select("medium", "Hot, medium roast", cm.medium, [["", "Choose"], ...originOpts])}
${select("dark", "Hot, dark roast", cm.dark, [["", "Choose"], ...originOpts])}
</div>
<p class="mini">Cold brew on tap</p>${checks("o_keg", originOpts, cm.coldOrigins)}
<p class="mini">Drink flavors</p>${checks("o_coffee", CHARTER_DRINKS.filter((d) => d.kind === "coffee").map((d): [string, string] => [d.id, d.name]), cm.coffees)}
<p class="mini">Tea</p>${checks("o_tea", CHARTER_DRINKS.filter((d) => d.kind === "tea").map((d): [string, string] => [d.id, d.name]), cm.teas)}
</div>

<div data-when="coldBrew"><p class="sub">Cold brew flavors</p>${checks("o_cb", COLD_BREW_FLAVORS.map((f): [string, string] => [f, f]), b.coldBrewFlavors)}</div>
<div data-when="loafFlavors"><p class="sub">Loaf flavors</p>${checks("o_loaf", LOAF_FLAVORS.map((f): [string, string] => [f, f]), b.loafFlavors)}</div>

<p class="sub">Quantities</p><div class="nums">${QTY_KEYS.map((k) => num("qty", k, QTY_LABELS[k], b.qty[k] ?? 0)).join("")}</div>
<p class="sub">Add-ons</p><div class="nums">${ADDON_KEYS.map((k) => num("addon", k, ADDON_LABELS[k], b.addons[k] ?? 0)).join("")}</div>
<div data-when="cookies"><p class="sub">Cookie flavors</p>${checks("o_cookie", COOKIE_FLAVORS.map((f): [string, string] => [f, f]), b.cookieFlavors)}</div>
<label class="check" data-when="menuBoard"><input type="checkbox" id="o-menuBoard" ${b.menuBoard ? "checked" : ""}> Custom branded menu board ($75)</label>
</fieldset>

<fieldset class="group"><legend>Client notes</legend>
<label for="o-notes" class="sr">Notes from the client</label><textarea id="o-notes" name="o_notes" rows="3">${e(b.notes)}</textarea>
</fieldset>`;
}

/** Browser script: show only the fields the chosen package uses, and collect the form. */
export function orderEditorScript(): string {
  const defs = Object.fromEntries(Object.values(PACKAGES).map((p) => [p.id, {
    origins: !!p.origins, setMenu: p.setMenu, coldBrew: p.coldBrew, loafFlavors: p.loafFlavors,
    quantities: p.quantities, addons: p.addons, menuBoard: !p.menuBoardIncluded,
  }]));
  return `
const PKG=${JSON.stringify(defs)};
function orderShow(){const f=document.getElementById("order");const d=PKG[f.elements.o_package.value];if(!d)return;
f.querySelectorAll("[data-when]").forEach(el=>{const k=el.dataset.when;el.hidden=k==="cookies"?!d.addons.includes("cookies"):!d[k]});
f.querySelectorAll("[data-qty]").forEach(el=>el.hidden=!d.quantities.includes(el.dataset.qty));
f.querySelectorAll("[data-addon]").forEach(el=>el.hidden=!d.addons.includes(el.dataset.addon));}
function collectOrder(){const f=document.getElementById("order");const v=n=>(f.elements[n]?.value??"").trim();
const c=n=>[...f.querySelectorAll('input[name="'+n+'"]:checked')].map(i=>i.value);
const d=PKG[v("o_package")]||{quantities:[],addons:[]};const n=(g,k)=>Number(f.querySelector("#o-"+g+"-"+k)?.value||0);
const origins=c("o_origin"),originRoasts={};origins.forEach(id=>originRoasts[id]=v("o_roast_"+id));
const qty={},addons={};["c96","c25","bottles","loaf","packs"].forEach(k=>qty[k]=d.quantities.includes(k)?n("qty",k):0);
["hours","favors","loaf","cookies","oat","almond","coconut","water8","water16"].forEach(k=>addons[k]=d.addons.includes(k)?n("addon",k):0);
return{name:v("o_name"),organization:v("o_organization"),email:v("o_email"),ccEmails:v("o_cc"),phone:v("o_phone"),orgType:v("o_orgType"),
eventDate:v("o_eventDate"),arrivalTime:v("o_arrivalTime"),guests:Number(v("o_guests")),occasion:v("o_occasion"),address:v("o_address"),zip:v("o_zip"),budget:v("o_budget"),
package:v("o_package"),origins:d.origins?origins:[],originRoasts,coldBrewFlavors:d.coldBrew?c("o_cb"):[],loafFlavors:d.loafFlavors?c("o_loaf"):[],
cookieFlavors:addons.cookies>0?c("o_cookie"):[],charterMenu:d.setMenu?{medium:v("o_medium"),dark:v("o_dark"),coldOrigins:c("o_keg"),coffees:c("o_coffee"),teas:c("o_tea")}:null,
qty,addons,menuBoard:d.menuBoard?document.getElementById("o-menuBoard").checked:false,notes:document.getElementById("o-notes").value}}
document.getElementById("o-package").addEventListener("change",orderShow);orderShow();`;
}
