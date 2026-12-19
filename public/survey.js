// Booking survey: six steps, live estimate, submit to /api/book.
// Pricing comes from src/pricing.ts (bundled to pricing.js by `npm run build`),
// the same module the server uses to reprice every request.
import {
  PACKAGES, activePackages, HOLIDAY_ENABLED, ORIGINS, REGIONS, COLD_BREW_FLAVORS, COLD_BREW_INFO, LOAF_FLAVORS, COOKIE_FLAVORS, CHARTER_DRINKS, CHARTER_INCLUDED, HOT_ROASTS, charterDrinkName, charterExtras,
  ROASTS, DEFAULT_AVAILABILITY, normalizeAvailability, originsWithRoast, hotOrigins, kegOrigins, kegPicksRequired, roastLabel,
  ORG_TYPES, discountEligible, OCCASIONS, QTY_LABELS, ADDON_LABELS, HOTLINE, PRICES,
  estimate, recommendedPackage, startingQuantities, money,
  BUDGETS, budgetById, recommendForBudget, packageStartEstimate, fitsBudget,
  startingAddons, emptyAddons, includedOatMilk, flightNeeds, serviceArea, serviceAreaNote, ZIP_RE, splitTreats, treatMixFor, TREAT_MIX_LABEL,
} from "./pricing.js?v=db8295d5cb";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const STEP_NAMES = ["Passenger", "Itinerary", "Flight", "Destination", "Upgrades", "Review and board"];
const QTY_HINTS = { c96: "$27 · serves 12", c25: "$80 · serves 40", bottles: "", loaf: "$4.50 · steps of 6", packs: "$192 · serves 24" };
const ADDON_HINTS = { hours: "$30 per hour", favors: "$7.00 / $6.50 / $6.25 by volume", loaf: "$4.50 each", cookies: "$4.00 each", oat: "$4.50 per carton", almond: "$4.50 per carton", coconut: "$4.50 per carton", water8: "$12 per 24 pack", water16: "$24 per 24 pack" };

const blank = () => ({
  name: "", organization: "", email: "", ccEmails: "", phone: "", orgType: "business",
  eventDate: "", arrivalTime: "", guests: "", address: "", zip: "", occasion: "", budget: "",
  package: null, origins: [], originRoasts: {}, coldBrewFlavors: [], loafFlavors: [], cookieFlavors: [],
  charterMenu: { medium: "", dark: "", coldOrigins: [], coffees: [], teas: [] },
  qty: { c96: 0, c25: 0, bottles: 0, loaf: 0, packs: 0 },
  addons: emptyAddons(), menuBoard: false, notes: "",
});

let state = blank();
// Roast and keg availability. Starts from the defaults, then loads the team's live settings from /api/menu.
let availability = normalizeAvailability(DEFAULT_AVAILABILITY);
/** Small flag image next to an origin name (decorative: the name is always shown in text). */
const flag = (id) => `<img class="flag" src="/images/flags/${esc(id)}.png" width="24" height="18" alt="" loading="lazy">`;
const originsIn = (ids) => ORIGINS.filter((o) => ids.includes(o.id));
let step = 1;
let seededFor = "";
let turnstileWidget = null;
let turnstileToken = "";
let submitting = false;

const form = $("#survey");

// ---------- Static page pieces driven by the catalog ----------

function renderCharterMenu() {
  const box = $("#charter-drinks");
  if (!box) return;
  box.innerHTML = CHARTER_DRINKS.map((d) => `<li class="menu-drink">
    <img src="${esc(d.img)}" alt="${esc(d.name)}" width="150" height="210" loading="lazy">
    <span class="tag ${d.kind === "tea" ? "tag-jade" : "tag-red"}">${d.kind === "tea" ? "Tea" : "Cold coffee"}</span>
    <h4>${esc(d.name)}</h4><p>${esc(d.desc)}</p></li>`).join("");
}

function renderOriginCards() {
  // Destinations grouped by region; empty regions (like Asia, for now) are skipped.
  $("#origin-cards").innerHTML = REGIONS.map((r) => {
    const list = ORIGINS.filter((o) => o.region === r.id);
    if (!list.length) return "";
    return `<section class="region" aria-labelledby="region-${r.id}">
      <h3 class="region-name" id="region-${r.id}">${esc(r.name)}<span class="region-count">${list.length} ${list.length === 1 ? "destination" : "destinations"}</span></h3>
      <ul class="origins">${list.map((o) => `
        <li class="origin">
          <h4>${flag(o.id)}${esc(o.name)}</h4>
          <p class="detail">${esc(o.detail)}</p>
          <p class="notes">${esc(o.notes)}</p>
        </li>`).join("")}</ul>
    </section>`;
  }).join("");
}


async function loadMenu() {
  try {
    const res = await fetch("/api/menu");
    if (!res.ok) return;
    const data = await res.json();
    availability = normalizeAvailability(data.availability);
  } catch { return; }
  if (step === 4 && state.package) renderDestination();
}

function applySeasonal() {
  if (!HOLIDAY_ENABLED) $$('[data-seasonal="holiday"]').forEach((el) => el.remove());
}

function renderStaticControls() {
  $("#org-types").innerHTML = Object.entries(ORG_TYPES).map(([id, label]) => `
    <label class="chip"><input type="radio" name="orgType" value="${id}" ${id === "business" ? "checked" : ""}><span>${esc(label)}</span></label>`).join("");
  $("#f-occasion").innerHTML = `<option value="">Select an occasion</option>` +
    OCCASIONS.map((o) => `<option>${esc(o)}</option>`).join("");
  $("#budgets").innerHTML = BUDGETS.map((b) => `
    <label class="chip"><input type="radio" name="budget" value="${b.id}"><span>${esc(b.label)}</span></label>`).join("");
}

// ---------- Helpers ----------

function todayISO(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString("en-CA");
}

function hoursUntil(dateStr, timeStr) {
  if (!dateStr) return Infinity;
  const at = new Date(`${dateStr}T${timeStr || "09:00"}`);
  return (at.getTime() - Date.now()) / 3600000;
}

function guestsNum() {
  const g = Math.floor(Number(state.guests));
  return Number.isFinite(g) && g > 0 ? g : 0;
}

function currentEstimate() {
  if (!state.package) return null;
  return estimate({
    package: state.package, guests: guestsNum() || 1, orgType: state.orgType,
    qty: state.qty, addons: state.addons, menuBoard: state.menuBoard,
  });
}

function totalText(est) {
  if (!est) return "";
  if (est.customQuote) return "Custom quote";
  return est.totalLabel + (est.delivery.kind === "Quoted" ? " + delivery" : "");
}

// Soft service area note: we cater in LA County, but anyone can still send a request.
function showAreaNote() {
  const note = $("#area-note");
  const text = ZIP_RE.test(state.zip) ? serviceAreaNote(serviceArea(state.zip)) : "";
  note.textContent = text;
  note.hidden = !text;
}

function syncFromInputs() {
  const fd = new FormData(form);
  for (const k of ["name", "organization", "email", "ccEmails", "phone", "eventDate", "arrivalTime", "guests", "address", "zip", "occasion", "notes"]) {
    if (fd.has(k)) state[k] = String(fd.get(k)).trim();
  }
  state.orgType = fd.get("orgType") || "business";
  state.budget = fd.get("budget") || "";
}

function syncToInputs() {
  for (const k of ["name", "organization", "email", "ccEmails", "phone", "eventDate", "arrivalTime", "guests", "address", "zip", "occasion", "notes"]) {
    const el = form.elements.namedItem(k);
    if (el) el.value = state[k];
  }
  form.querySelectorAll('input[name="budget"]').forEach((i) => { i.checked = i.value === state.budget; });
  const org = form.querySelector(`input[name="orgType"][value="${state.orgType}"]`);
  if (org) org.checked = true;
}

// ---------- Step rendering ----------

function budgetMax() {
  return budgetById(state.budget)?.maxCents ?? null;
}

function renderPackages() {
  const g = guestsNum() || 1;
  const max = budgetMax();
  const advice = recommendForBudget(g, state.occasion, HOLIDAY_ENABLED, state.orgType, max);
  const rec = advice.recommended;
  const budget = budgetById(state.budget);

  // Guidance banner above the cards.
  const guide = $("#budget-guide");
  guide.className = "guide";
  if (!budget || max === null) {
    guide.innerHTML = budget
      ? `With a ${esc(budget.label)} budget, every flight is open to you. For ${g} guests we recommend <strong>${esc(PACKAGES[rec].name)}</strong>.`
      : "";
  } else if (advice.overBudget) {
    const est = packageStartEstimate(rec, g, state.orgType, state.arrivalTime);
    guide.classList.add("over");
    guide.innerHTML = `For ${g} guests, our lightest flight starts around <strong>${esc(totalText(est))}</strong>, above your ${esc(budget.label)} budget. You can lower the quantities in the next step, or call <a href="tel:+13233664005">${esc(HOTLINE)}</a> and we will build something that fits.`;
  } else {
    guide.classList.add("fits");
    guide.innerHTML = rec === advice.ideal
      ? `Good news: <strong>${esc(PACKAGES[rec].name)}</strong> fits your ${esc(budget.label)} budget for ${g} guests. Flights marked "Within budget" all work.`
      : `For ${g} guests on a ${esc(budget.label)} budget, we recommend <strong>${esc(PACKAGES[rec].name)}</strong>. ${esc(PACKAGES[advice.ideal].name)} is our full experience for a group this size if you can stretch the budget.`;
  }

  $("#package-picks").innerHTML = activePackages().map((id) => {
    const p = PACKAGES[id];
    const est = packageStartEstimate(id, g, state.orgType, state.arrivalTime);
    const fits = fitsBudget(est, max);
    const showFit = max !== null;
    return `<button type="button" class="pick ${p.holiday ? "holiday" : ""} ${showFit && !fits ? "over" : ""}" role="radio" aria-checked="${state.package === id}" data-pkg="${id}">
      ${id === rec ? `<span class="pick-badge">Recommended</span>` : ""}
      <span class="pick-name">${esc(p.name)}</span>
      <span class="pick-short">${esc(p.short)}</span>
      <span class="pick-price">${esc(p.priceHint)}</span>
      ${id === "custom" ? `<span class="pick-est">Choose each item and quantity yourself</span>` : `<span class="pick-est">About ${esc(totalText(est))} for ${g} guests</span>
      ${showFit ? `<span class="pick-fit ${fits ? "yes" : "no"}">${fits ? "Within budget" : "Over budget"}</span>` : ""}`}
    </button>`;
  }).join("");
}

function seedQuantities(force = false) {
  const key = `${state.package}:${guestsNum()}:${state.arrivalTime}`;
  if (!force && key === seededFor) return;
  state.qty = startingQuantities(state.package, guestsNum(), state.arrivalTime);
  // First Class: the cookie share of one treat per guest goes into add-ons.
  if (state.package === "first") state.addons.cookies = startingAddons("first", guestsNum(), state.arrivalTime).cookies;
  seededFor = key;
}

function checkboxGroup(name, items, selected, max) {
  const full = max && selected.length >= max;
  return `<div class="opt-grid">${items.map((it) => {
    const value = typeof it === "string" ? it : it.id;
    const label = typeof it === "string" ? it : `${flag(it.id)}${esc(it.name)} <small>${esc(it.detail)}</small><small>${esc(it.notes)}</small>`;
    const on = selected.includes(value);
    return `<label class="opt"><input type="checkbox" name="${name}" value="${esc(value)}" ${on ? "checked" : ""} ${full && !on ? "disabled" : ""}><span>${typeof it === "string" ? esc(label) : label}</span></label>`;
  }).join("")}</div>`;
}

// Cold brew flavor choices as photo tiles.
function coldBrewTiles(selected) {
  return `<div class="flavor-grid">${COLD_BREW_FLAVORS.map((f) => {
    const info = COLD_BREW_INFO[f] || {};
    const on = selected.includes(f);
    return `<label class="flavor-tile"><input type="checkbox" name="coldBrewFlavors" value="${esc(f)}" ${on ? "checked" : ""}>
      <span class="flavor-img">${info.img ? `<img src="${esc(info.img)}" alt="${esc(f)} cold brew bottle" width="80" height="240" loading="lazy">` : `<span class="flavor-noimg" aria-hidden="true"></span>`}</span>
      <span class="flavor-name">${esc(f)}</span>${info.origin ? `<small>${esc(info.origin)}</small>` : ""}</label>`;
  }).join("")}</div>`;
}

function stepper(group, key, label, hint, value, stepBy = 1, min = 0) {
  const id = `q-${group}-${key}`;
  return `<div class="qty-row">
    <label for="${id}">${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ""}</label>
    <div class="stepper" data-group="${group}" data-key="${key}" data-step="${stepBy}" data-min="${min}">
      <button type="button" data-delta="-1" aria-label="Decrease ${esc(label)}">−</button>
      <input id="${id}" type="number" inputmode="numeric" min="${min}" step="${stepBy}" value="${value}">
      <button type="button" data-delta="1" aria-label="Increase ${esc(label)}">+</button>
    </div>
  </div>`;
}

// One photo card per bar drink. Extra picks beyond the included count are allowed (additional cost).
function drinkCards(kind, name, selected) {
  return `<div class="drink-grid">${CHARTER_DRINKS.filter((d) => d.kind === kind).map((d) => {
    const on = selected.includes(d.id);
    return `<label class="drink-card"><input type="checkbox" name="${name}" value="${d.id}" ${on ? "checked" : ""}>
      <img src="${esc(d.img)}" alt="${esc(d.name)}" width="150" height="210" loading="lazy">
      <span class="drink-name">${esc(d.name)}</span><span class="drink-desc">${esc(d.desc)}</span></label>`;
  }).join("")}</div>`;
}

// Single origin tiles with the tasting notes front and center.
function originTiles(name, type, selected, list = ORIGINS) {
  return `<div class="origin-grid">${list.map((o) => {
    const on = type === "radio" ? selected === o.id : selected.includes(o.id);
    return `<label class="origin-tile"><input type="${type}" name="${name}" value="${o.id}" ${on ? "checked" : ""}>
      <span class="origin-tile-name">${flag(o.id)}${esc(o.name)}</span>
      <span class="origin-tile-notes">${esc(o.notes)}</span>
      <small>${esc(o.detail)}</small></label>`;
  }).join("")}</div>`;
}

function charterExtrasNote() {
  const n = charterExtras(state.charterMenu);
  return n ? `${n} extra ${n === 1 ? "option" : "options"} selected. Extras are an additional cost, priced on your boarding pass.` : "";
}

function charterMenuFields() {
  const cm = state.charterMenu;
  const inc = CHARTER_INCLUDED;
  return `<p class="charter-intro">Every charter is a tasting flight of single origins. Each destination has its own distinct flavor, so pick the ones your guests will love. Your charter includes the picks below; more options are welcome at an additional cost.</p>
    ${HOT_ROASTS.map((r) => `<fieldset class="field"><legend>Hot coffee, ${esc(r.label.toLowerCase())}: choose 1 destination</legend>${originTiles(`charter_${r.id}`, "radio", cm[r.id], originsIn(originsWithRoast(availability, r.id)))}</fieldset>`).join("")}
    <fieldset class="field"><legend>Cold brew keg: choose ${kegPicksRequired(availability)} ${kegPicksRequired(availability) === 1 ? "destination" : "destinations"}</legend>${originTiles("charterCold", "checkbox", cm.coldOrigins, originsIn(kegOrigins(availability)))}</fieldset>
    <fieldset class="field"><legend>Drink flavors: choose ${inc.coffees}</legend>${drinkCards("coffee", "charterCoffee", cm.coffees)}</fieldset>
    <fieldset class="field"><legend>Tea: choose ${inc.teas}</legend>${drinkCards("tea", "charterTea", cm.teas)}</fieldset>
    <p class="warn extras-line" id="charter-extras" role="status">${charterExtrasNote()}</p>`;
}

function renderDestination() {
  const p = PACKAGES[state.package];
  let html = `<div class="callout"><strong>Our recommendation:</strong> ${esc(p.recommendation)}</div>`;
  if (p.coldBrew || p.setMenu) html += `<p class="learn-line">New to cold brew? <a href="/faq#cold-brew" target="_blank" rel="noopener">Learn what makes it different</a> (opens in a new tab, your answers stay here).</p>`;
  const custom = state.package === "custom";
  const qtyHtml = p.quantities.length ? `<fieldset class="field"><legend>${custom ? "Build your order: choose any items" : "Quantities"}</legend>` + p.quantities.map((k) => {
    const hint = k === "bottles" ? "$7.00 / $6.50 / $6.25 by volume" : QTY_HINTS[k];
    return k === "loaf" ? stepper("qty", k, QTY_LABELS[k], hint, state.qty[k], 6, 0) : stepper("qty", k, QTY_LABELS[k], hint, state.qty[k]);
  }).join("") + (custom ? `<p class="fine">Cookies, plant milk, and water are on the next step.</p>` : "") + `</fieldset>` : "";
  if (custom) html += qtyHtml;
  if (p.origins) {
    const [min, max] = p.origins;
    html += `<fieldset class="field"><legend>${custom ? `Hot coffee destinations: choose up to ${max} if you order carafes` : min === max ? `Choose exactly ${max} destinations` : `Choose up to ${max} destinations`}</legend>${checkboxGroup("origins", originsIn(hotOrigins(availability)), state.origins, max)}</fieldset>`;
    if (state.origins.length) html += `<fieldset class="field"><legend>Choose your roast</legend>${state.origins.map((id) => {
      const o = ORIGINS.find((x) => x.id === id);
      return `<div class="roast-row"><span class="roast-origin">${flag(o.id)}${esc(o.name)}</span><div class="chips">${availability[id].roasts.map((r) =>
        `<label class="chip"><input type="radio" name="roast:${id}" value="${r}" ${state.originRoasts[id] === r ? "checked" : ""}><span>${esc(roastLabel(r))}</span></label>`).join("")}</div></div>`;
    }).join("")}</fieldset>`;
  }
  if (p.setMenu) html += charterMenuFields();
  if (p.coldBrew) html += `<fieldset class="field"><legend>Cold brew flavors${custom ? " (if you order bottles)" : ""}</legend>${coldBrewTiles(state.coldBrewFlavors)}</fieldset>`;
  if (p.loafFlavors) html += `<fieldset class="field"><legend>Loaf flavors${custom ? " (if you order loaf)" : ""}</legend>${checkboxGroup("loafFlavors", LOAF_FLAVORS, state.loafFlavors)}</fieldset>`;
  if (qtyHtml && !custom) {
    html += qtyHtml;
  } else if (state.package === "h2") {
    html += `<p class="fine">One cold brew and one pastry for each of your ${guestsNum()} guests.</p>`;
  }
  $("#destination-step").innerHTML = html;
}

// Suggest pastries and cookies based on arrival time (one treat per guest).
function treatSuggestion() {
  const mix = treatMixFor(state.arrivalTime);
  const g = guestsNum();
  if (!mix || !g) return "";
  const p = PACKAGES[state.package];
  const t = TREAT_MIX_LABEL[mix];
  if (state.package === "first") {
    return `<div class="callout"><strong>Treats for a ${esc(state.arrivalTime)} arrival:</strong> ${esc(t)}, so your First Class order includes ${state.qty.loaf} vegan loaf slices and ${state.addons.cookies} cookies. Adjust the cookie count below if you like.</div>`;
  }
  if (state.package === "h1" || state.package === "h2" || state.package === "custom") return ""; // pastries already included, or picked item by item
  const split = splitTreats(g, state.arrivalTime);
  const canLoaf = p.addons.includes("loaf");
  if (split.loaf > 0 && !canLoaf) return ""; // this flight has no pastry add-on
  const parts = [split.loaf ? `${split.loaf} vegan loaf slices` : "", split.cookies ? `${split.cookies} cookies` : ""].filter(Boolean).join(" and ");
  return `<div class="callout"><strong>Treats for a ${esc(state.arrivalTime)} arrival:</strong> ${esc(t)}. For ${g} guests we suggest ${parts}.
    <br><button type="button" class="btn btn-outline btn-sm" id="apply-treats" data-loaf="${split.loaf}" data-cookies="${split.cookies}" style="margin-top:8px">Add these</button></div>`;
}

function renderUpgrades() {
  const p = PACKAGES[state.package];
  let html = treatSuggestion();
  if (p.addons.length) {
    const freeOat = includedOatMilk(state.qty);
    html += `<fieldset class="field"><legend>Add-ons</legend>${freeOat ? `<p class="ok-line">${freeOat} oat milk ${freeOat === 1 ? "carton is" : "cartons are"} included free with your carafes. Add more below if you need them.</p>` : ""}${p.addons.map((k) => stepper("addons", k, ADDON_LABELS[k], ADDON_HINTS[k], state.addons[k])).join("")}</fieldset>`;
  }
  if (p.addons.includes("cookies")) {
    html += `<fieldset class="field"><legend>Cookie flavors <span class="req">if adding cookies</span></legend>${checkboxGroup("cookieFlavors", COOKIE_FLAVORS, state.cookieFlavors)}<p class="fine">Mundo Cookies contain pecans.</p></fieldset>`;
  }
  html += p.menuBoardIncluded
    ? `<p class="ok-line">Custom branded menu board included with your charter.</p>`
    : `<label class="toggle"><input type="checkbox" id="menu-board" ${state.menuBoard ? "checked" : ""}> Custom branded menu board (${money(PRICES.menuBoard)})</label>`;
  $("#upgrade-step").innerHTML = html;
}

function estimateHTML(est) {
  if (est.customQuote) {
    return `<div class="est-line"><span>200 or more passengers</span><span>Custom quote</span></div>
      <div class="est-total"><span>Estimated total</span><span>Custom quote</span></div>`;
  }
  const lines = est.lines.map((l) => `<div class="est-line"><span>${esc(l.label)}${l.qty > 1 ? ` × ${l.qty}` : ""}</span><span>${l.included ? "Included" : money(l.cents)}</span></div>`).join("");
  const disc = est.discountApplies ? `<div class="est-line"><span>Community discount (10%)</span><span>−${money(est.discountCents)}</span></div>` : "";
  return `${lines}
    <div class="est-line"><span>Subtotal</span><span>${money(est.subtotalCents)}</span></div>
    ${disc}
    <div class="est-line"><span>Delivery</span><span>${esc(est.delivery.label)}</span></div>
    <div class="est-total"><span>Estimated total</span><span>${esc(totalText(est))}</span></div>`;
}

function renderReview() {
  const p = PACKAGES[state.package];
  const originNames = state.origins.map((id) => {
    const name = ORIGINS.find((o) => o.id === id)?.name;
    return name && state.originRoasts[id] ? `${name} (${roastLabel(state.originRoasts[id]).toLowerCase()} roast)` : name;
  }).filter(Boolean);
  const rows = [
    ["Passenger", state.name], ["Organization", state.organization || "Not provided"],
    ["Email", state.email], ...(state.ccEmails ? [["CC on emails", state.ccEmails.split(/[\s,;]+/).filter(Boolean).join(", ")]] : []), ["Phone", state.phone || "Not provided"],
    ["Booking for", ORG_TYPES[state.orgType]], ["Event date", state.eventDate],
    ["Arrival", state.arrivalTime || "Not specified"], ["Guests", String(guestsNum())],
    ["Budget", budgetById(state.budget)?.label ?? "Not given"],
    ["Occasion", state.occasion || "Not specified"], ["Flight", p.name],
  ];
  const needs = flightNeeds(state.package, state.qty);
  if (needs.origins) rows.push(["Destinations", originNames.join(", ")]);
  if (p.setMenu) {
    const cm = state.charterMenu;
    const o = (id) => ORIGINS.find((x) => x.id === id)?.name ?? "";
    rows.push(["Hot coffee", `Medium: ${o(cm.medium)}, Dark: ${o(cm.dark)}`]);
    rows.push(["Cold brew keg", cm.coldOrigins.map(o).join(", ")]);
    rows.push(["Drink flavors", cm.coffees.map(charterDrinkName).join(", ")]);
    rows.push(["Tea", cm.teas.map(charterDrinkName).join(", ")]);
    const extra = charterExtras(cm);
    if (extra) rows.push(["Extra menu options", `${extra} (additional cost, priced on your boarding pass)`]);
  }
  if (needs.coldBrew || (p.coldBrew && state.package !== "custom")) rows.push(["Cold brew flavors", state.coldBrewFlavors.join(", ")]);
  if (needs.loafFlavors || (p.loafFlavors && state.package !== "custom")) rows.push(["Loaf flavors", state.loafFlavors.join(", ") || "None"]);
  if (state.addons.cookies > 0) rows.push(["Cookies", `${state.addons.cookies}: ${state.cookieFlavors.join(", ")}`]);
  const wide = [["Address", `${state.address} ${state.zip}`.trim()]];
  if (state.notes) wide.push(["Notes for your flight crew", state.notes]);
  $("#summary").innerHTML =
    rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("") +
    wide.map(([k, v]) => `<div class="wide"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  $("#estimate-full").innerHTML = estimateHTML(currentEstimate());
  mountTurnstile();
}

function renderLiveEstimate() {
  const box = $("#live-estimate");
  const est = currentEstimate();
  if (!est || step < 3 || step === 6) { box.hidden = true; return; }
  box.hidden = false;
  const budget = budgetById(state.budget);
  const max = budgetMax();
  const over = max !== null && !fitsBudget(est, max);
  box.classList.toggle("over", over);
  const note = max === null ? "" : over
    ? `<small>Above your ${esc(budget.label)} budget. Try lowering quantities or add-ons.</small>`
    : `<small>Within your ${esc(budget.label)} budget.</small>`;
  box.innerHTML = `<span>Estimated total${note}</span><span>${esc(totalText(est))}</span>`;
}

function showStep(n, focus = true) {
  step = n;
  $$(".step", form).forEach((fs) => { fs.hidden = Number(fs.dataset.step) !== n; });
  $("#progress-bar").style.width = `${(n / 6) * 100}%`;
  $("#step-label").textContent = `Step ${n} of 6 · ${STEP_NAMES[n - 1]}`;
  $("#back-btn").disabled = n === 1;
  $("#next-btn").textContent = n === 6 ? "Request boarding pass" : "Continue";
  if (n === 3) renderPackages();
  if (n === 4) { seedQuantities(); renderDestination(); }
  if (n === 5) renderUpgrades();
  if (n === 6) renderReview();
  renderLiveEstimate();
  if (focus) {
    const first = $(`.step[data-step="${n}"]`, form).querySelector("input, select, textarea, button");
    $("#survey-root").scrollIntoView({ behavior: "smooth", block: "start" });
    first?.focus({ preventScroll: true });
  }
}

// ---------- Validation ----------

function showErrors(list) {
  const box = $("#form-errors");
  box.innerHTML = list.length ? `<ul>${list.map((e) => `<li>${e}</li>`).join("")}</ul>` : "";
  if (list.length) box.focus();
}

function markInvalid(name, bad) {
  const el = form.elements.namedItem(name);
  if (el && "setAttribute" in el) el.setAttribute("aria-invalid", bad ? "true" : "false");
}

function validateStep(n) {
  const errs = [];
  if (n === 1) {
    const badName = !state.name, badEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(state.email);
    markInvalid("name", badName); markInvalid("email", badEmail);
    if (badName) errs.push("Please enter your full name.");
    if (badEmail) errs.push("Please enter a valid email address.");
    const ccList = state.ccEmails.split(/[\s,;]+/).filter(Boolean);
    const badCc = ccList.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e));
    markInvalid("ccEmails", badCc.length > 0 || ccList.length > 5);
    if (badCc.length) errs.push(`Please check the CC email${badCc.length > 1 ? "s" : ""}: ${badCc.slice(0, 3).join(", ")}.`);
    else if (ccList.length > 5) errs.push("Please add up to 5 CC emails.");
  }
  if (n === 2) {
    const badDate = !state.eventDate || state.eventDate < todayISO();
    const badGuests = guestsNum() < 1;
    const badZip = !ZIP_RE.test(state.zip);
    markInvalid("eventDate", badDate); markInvalid("guests", badGuests); markInvalid("address", !state.address); markInvalid("zip", badZip);
    if (badDate) errs.push("Please choose an event date that is today or later.");
    if (badGuests) errs.push("Number of guests must be at least 1.");
    if (!state.budget) errs.push("Please choose a budget range, or pick \"Not sure yet\".");
    if (!state.address) errs.push("Please enter the delivery or event address.");
    if (badZip) errs.push("Please enter a 5 digit ZIP code.");
  }
  if (n === 3 && !state.package) errs.push("Please choose a flight package.");
  if (n === 4) {
    const p = PACKAGES[state.package];
    if (p.setMenu) {
      const cm = state.charterMenu;
      if (!cm.medium) errs.push("Choose a destination for your medium roast.");
      if (!cm.dark) errs.push("Choose a destination for your dark roast.");
      if (cm.coldOrigins.length < kegPicksRequired(availability)) errs.push(`Choose ${kegPicksRequired(availability)} destinations for your cold brew keg.`);
      if (cm.coffees.length < CHARTER_INCLUDED.coffees) errs.push(`Choose ${CHARTER_INCLUDED.coffees} drink flavors.`);
      if (cm.teas.length < CHARTER_INCLUDED.teas) errs.push("Choose a tea.");
    }
    const needs = flightNeeds(state.package, state.qty);
    if (needs.origins) {
      const [min, max] = needs.origins;
      if (state.origins.length < min || state.origins.length > max) {
        errs.push(min === max ? `Please choose exactly ${max} destinations.` : `Please choose ${min} or ${max} destinations.`);
      }
      for (const id of state.origins) {
        if (!state.originRoasts[id]) errs.push(`Choose a roast for ${ORIGINS.find((o) => o.id === id)?.name}.`);
      }
    }
    if (needs.coldBrew && !state.coldBrewFlavors.length) errs.push("Please choose at least one cold brew flavor.");
    if (needs.loafFlavors && !state.loafFlavors.length) errs.push("Please choose at least one loaf flavor.");
    const q = state.qty;
    if (state.package === "economy" && q.c96 + q.c25 < 1) errs.push("Add at least one carafe.");
    if (state.package === "business" && q.bottles < 1) errs.push("Add at least one bottle.");
    if (state.package === "first" && q.c96 + q.c25 + q.bottles < 1) errs.push("Add at least one carafe or bottle.");
    if (state.package === "h1" && q.packs < 1) errs.push("Add at least one holiday package.");
  }
  if (n === 5 && state.addons.cookies > 0 && !state.cookieFlavors.length) errs.push("Please choose at least one cookie flavor.");
  if (n === 5 && state.package === "custom" && Object.values(state.qty).every((v) => !v) && Object.values(state.addons).every((v) => !v) && !state.menuBoard) {
    errs.push("Your Build Your Own order is empty. Go back to add carafes, bottles, or loaf, or add cookies, plant milk, or water here.");
  }
  if (n === 6 && !turnstileToken) errs.push("Please complete the security check above.");
  showErrors(errs);
  return errs.length === 0;
}

// ---------- Turnstile ----------

let siteKeyPromise = null;
function siteKey() {
  siteKeyPromise ??= fetch("/api/config").then((r) => (r.ok ? r.json() : {})).then((c) => c.turnstileSiteKey || "").catch(() => "");
  return siteKeyPromise;
}

async function mountTurnstile() {
  if (turnstileWidget !== null) return;
  const key = await siteKey();
  const el = $("#turnstile");
  if (!key) { el.innerHTML = `<p class="fine">Security check unavailable. Please call ${HOTLINE} to book.</p>`; return; }
  const ready = () => window.turnstile && typeof window.turnstile.render === "function";
  for (let i = 0; i < 50 && !ready(); i++) await new Promise((r) => setTimeout(r, 100));
  if (!ready()) { el.innerHTML = `<p class="fine">Security check did not load. Please refresh the page or call ${HOTLINE}.</p>`; return; }
  turnstileWidget = window.turnstile.render(el, {
    sitekey: key,
    callback: (t) => { turnstileToken = t; },
    "expired-callback": () => { turnstileToken = ""; },
    "error-callback": () => { turnstileToken = ""; },
  });
}

function resetTurnstile() {
  turnstileToken = "";
  if (turnstileWidget !== null && window.turnstile) window.turnstile.reset(turnstileWidget);
}

// ---------- Submit ----------

async function submit() {
  if (submitting) return;
  submitting = true;
  const btn = $("#next-btn");
  btn.disabled = true;
  btn.textContent = "Requesting...";
  try {
    const res = await fetch("/api/book", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...state, guests: guestsNum(), turnstileToken, sourcePage: location.href,
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) {
      const list = out.errors?.length ? out.errors.map(esc) : ["Something went wrong on our side."];
      list.push(`Your answers are saved on this page. Try again, or call <a href="tel:+13233664005">${HOTLINE}</a> to book.`);
      showErrors(list);
      resetTurnstile();
      return;
    }
    form.hidden = true;
    $(".progress").hidden = true;
    $("#step-label").hidden = true;
    $("#cleared-ref").textContent = `Reference ${out.ref}`;
    $("#cleared-email").textContent = `A confirmation with your request details is on its way to ${state.email}.`;
    $("#cleared").hidden = false;
    $("#cleared").focus();
  } catch {
    showErrors([`We could not reach the booking server. Your answers are saved on this page. Try again, or call <a href="tel:+13233664005">${HOTLINE}</a>.`]);
    resetTurnstile();
  } finally {
    submitting = false;
    btn.disabled = false;
    btn.textContent = step === 6 ? "Request boarding pass" : "Continue";
  }
}

function restart() {
  state = blank();
  seededFor = "";
  form.reset();
  syncToInputs();
  resetTurnstile();
  $("#discount-line").hidden = true;
  $("#rush-warning").hidden = true;
  $("#area-note").hidden = true;
  $("#cleared").hidden = true;
  form.hidden = false;
  $(".progress").hidden = false;
  $("#step-label").hidden = false;
  showErrors([]);
  showStep(1);
}

// ---------- Events ----------

function onInput(e) {
  const t = e.target;
  if ($("#form-errors").innerHTML) showErrors([]);
  if (t.closest(".stepper")) return onStepperInput(t);
  if (t.name === "charter_medium" || t.name === "charter_dark") { state.charterMenu[t.name.slice(8)] = t.value; return; }
  const charterLists = { charterCold: "coldOrigins", charterCoffee: "coffees", charterTea: "teas" };
  if (charterLists[t.name]) {
    state.charterMenu[charterLists[t.name]] = $$(`input[name="${t.name}"]:checked`, form).map((i) => i.value);
    const note = $("#charter-extras");
    if (note) note.textContent = charterExtrasNote();
    return;
  }
  if (t.name?.startsWith("roast:")) { state.originRoasts[t.name.slice(6)] = t.value; return; }
  if (["origins", "coldBrewFlavors", "loafFlavors", "cookieFlavors"].includes(t.name)) {
    state[t.name] = $$(`input[name="${t.name}"]:checked`, form).map((i) => i.value);
    if (t.name === "origins") {
      // Keep roasts only for chosen origins; fill in the roast when there is just one.
      const kept = {};
      for (const id of state.origins) {
        const options = availability[id]?.roasts ?? [];
        kept[id] = options.includes(state.originRoasts[id]) ? state.originRoasts[id] : options.length === 1 ? options[0] : undefined;
        if (!kept[id]) delete kept[id];
      }
      state.originRoasts = kept;
    }
    if (t.name === "origins") renderDestinationKeepFocus(t);
    return;
  }
  if (t.id === "menu-board") { state.menuBoard = t.checked; renderLiveEstimate(); return; }
  syncFromInputs();
  if (t.name === "orgType") $("#discount-line").hidden = !discountEligible(state.orgType);
  if (t.name === "zip") showAreaNote();
  if (t.name === "eventDate" || t.name === "arrivalTime") {
    $("#rush-warning").hidden = !(state.eventDate && hoursUntil(state.eventDate, state.arrivalTime) < 48);
  }
}

function renderDestinationKeepFocus(t) {
  const value = t.value;
  renderDestination();
  form.querySelector(`input[name="origins"][value="${value}"]`)?.focus();
}

function clampStepper(box, n) {
  const stepBy = Number(box.dataset.step), min = Number(box.dataset.min);
  n = Math.max(min, Math.floor(Number(n) || 0));
  if (stepBy > 1) n = Math.max(min, Math.ceil(n / stepBy) * stepBy);
  return Math.min(n, 5000);
}

function setStepper(box, n) {
  const v = clampStepper(box, n);
  state[box.dataset.group][box.dataset.key] = v;
  box.querySelector("input").value = v;
  renderLiveEstimate();
}

function onStepperInput(input) {
  if (input.tagName !== "INPUT") return;
  const box = input.closest(".stepper");
  if (input.value === "") return;
  state[box.dataset.group][box.dataset.key] = clampStepper(box, input.value);
  renderLiveEstimate();
}

form.addEventListener("input", onInput);
form.addEventListener("change", (e) => {
  const box = e.target.closest(".stepper");
  if (box && e.target.tagName === "INPUT") setStepper(box, e.target.value);
  else onInput(e);
});
form.addEventListener("click", (e) => {
  const delta = e.target.closest("[data-delta]");
  if (delta) {
    const box = delta.closest(".stepper");
    const cur = state[box.dataset.group][box.dataset.key];
    setStepper(box, cur + Number(delta.dataset.delta) * Number(box.dataset.step));
    return;
  }
  const apply = e.target.closest("#apply-treats");
  if (apply) {
    state.addons.loaf = Number(apply.dataset.loaf) || 0;
    state.addons.cookies = Number(apply.dataset.cookies) || 0;
    renderUpgrades();
    renderLiveEstimate();
    $("#apply-treats")?.focus();
    return;
  }
  const pick = e.target.closest("[data-pkg]");
  if (pick) {
    if (state.package !== pick.dataset.pkg) {
      state.package = pick.dataset.pkg;
      state.origins = []; state.originRoasts = {}; state.coldBrewFlavors = []; state.loafFlavors = []; state.cookieFlavors = [];
      state.charterMenu = { medium: "", dark: "", coldOrigins: [], coffees: [], teas: [] };
      state.addons = emptyAddons();
      seedQuantities(true);
    }
    renderPackages();
    renderLiveEstimate();
    form.querySelector(`[data-pkg="${state.package}"]`)?.focus();
  }
});
form.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox" && e.target.type !== "radio") {
    e.preventDefault();
    $("#next-btn").click();
  }
});

// Save the passenger as a lead as soon as we have their email, in case they stop part way.
function saveLead() {
  const lead = {
    email: state.email, name: state.name, organization: state.organization, phone: state.phone,
    orgType: state.orgType, budget: state.budget, guests: guestsNum() || undefined,
    eventDate: state.eventDate || undefined, sourcePage: location.href,
  };
  fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(lead), keepalive: true }).catch(() => {});
}

$("#next-btn").addEventListener("click", () => {
  syncFromInputs();
  if (!validateStep(step)) return;
  if (step === 1 || step === 2) saveLead();
  if (step === 6) submit();
  else showStep(step + 1);
});
$("#back-btn").addEventListener("click", () => {
  showErrors([]);
  if (step > 1) showStep(step - 1);
});
$("#again-btn").addEventListener("click", restart);

// "Book" buttons on the package cards preselect that flight.
function pickFlight(id) {
  if (id && PACKAGES[id] && (HOLIDAY_ENABLED || !PACKAGES[id].holiday)) {
    state.package = id;
    seededFor = "";
  }
}
$$("[data-pick]").forEach((a) => a.addEventListener("click", () => pickFlight(a.dataset.pick)));
// Links from other pages (for example the product pages) preselect with /?flight=business#book.
pickFlight(new URLSearchParams(location.search).get("flight"));

// ---------- Init ----------
applySeasonal();
renderOriginCards();
loadMenu();
renderCharterMenu();
renderStaticControls();
$("#f-date").min = todayISO();
$("#year").textContent = String(new Date().getFullYear());
showStep(1, false);

// Private Charter video: load and play (muted) only while it is on screen; skip autoplay for reduced motion.
(() => {
  const v = document.getElementById("charter-video");
  if (!v || !("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let userPaused = false;
  v.addEventListener("pause", () => { if (!v.dataset.auto) userPaused = true; delete v.dataset.auto; });
  v.addEventListener("play", () => { userPaused = false; });
  new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && !userPaused) { v.preload = "auto"; v.play().catch(() => {}); }
      else if (!e.isIntersecting && !v.paused) { v.dataset.auto = "1"; v.pause(); }
    }
  }, { threshold: 0.4 }).observe(v);
})();
