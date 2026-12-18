// Product pages for the bottled cold brew, served at /product/<slug>.
// The QR codes on our bottles point here (for example /product/cacao).
// Built into public/product/<slug>.html by scripts/build-products.ts during `npm run build`,
// so the flavor list, origins, and bottle prices always match src/catalog.ts and src/pricing.ts.

import { COLD_BREW_FLAVORS, COLD_BREW_INFO, ORIGINS, PACKAGES } from "./catalog";
import { BOTTLE_TIERS, PRICES } from "./pricing";

export interface ProductPage { slug: string; html: string }

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Black (no flavor)" -> "black", "Cafe de Olla" -> "cafe-de-olla". */
export function productSlug(flavor: string): string {
  return flavor.replace(/\(.*?\)/g, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Display name: drops the "(no flavor)" note used in the survey. */
const displayName = (flavor: string) => flavor.replace(/\s*\(.*?\)/g, "").trim();

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
/** Whole dollar amounts without cents, as the site copy writes them ($25, $150). */
const dollars = (cents: number) => (cents % 100 ? money(cents) : `$${cents / 100}`);

const head = (title: string, description: string, image: string) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="icon" href="/images/brand/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="icon" href="/images/brand/favicon-64.png" sizes="64x64" type="image/png">
  <link rel="apple-touch-icon" href="/images/brand/apple-touch-icon.png">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="https://fuelyourmundo.com${esc(image)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css">
</head>`;

const nav = `<a class="skip" href="#product-main">Skip to content</a>

<header class="nav">
  <div class="wrap nav-inner">
    <a class="brand" href="/" aria-label="Coffee Del Mundo home">
      <img class="mark" src="/images/brand/cdm-badge-white.png" width="56" height="53" alt="">
      <span class="wordmark">COFFEE DEL MUNDO</span>
    </a>
    <nav aria-label="Main">
      <ul class="nav-links">
        <li><a href="/#destinations">Destinations</a></li>
        <li><a href="/#flights">Flights</a></li>
        <li><a href="/faq">FAQ</a></li>
        <li><a class="btn btn-gold btn-sm" href="/#book">Book your flight</a></li>
      </ul>
    </nav>
  </div>
</header>`;

const footer = (year: number) => `<footer class="footer">
  <div class="wrap footer-inner">
    <div>
      <img class="footer-logo" src="/images/brand/fym-badge-white.png" width="112" height="106" alt="Fuel Your Mundo" loading="lazy">
      <p class="footer-brand">COFFEE DEL MUNDO</p>
      <p class="footer-est">EST. 2018 · SOUTH CENTRAL LOS ANGELES</p>
      <p>Black &amp; Latino owned award winning coffee experience. 100% plant-based menu.</p>
      <p>Roasted and brewed in South Central Los Angeles.</p>
    </div>
    <div>
      <p>South Central Los Angeles, CA</p>
      <p><a href="mailto:jon@coffeedelmundo.com">jon@coffeedelmundo.com</a></p>
      <p><a href="https://instagram.com/coffeedelmundoLA" rel="noopener">@coffeedelmundoLA</a></p>
      <p><a href="/faq">Coffee FAQ</a></p>
    </div>
  </div>
  <div class="wrap">
    <p class="legal">© ${year} Coffee Del Mundo Inc. All prices subject to change. Estimates are not final until confirmed on your boarding pass. Gratuity not included.</p>
  </div>
</footer>`;

function originBlock(originName: string): string {
  const o = ORIGINS.find((x) => x.name === originName);
  if (!o) {
    return `<div class="origin">
          <h3>${esc(originName)}</h3>
        </div>`;
  }
  return `<div class="origin">
          <h3><img class="flag" src="/images/flags/${esc(o.id)}.png" width="24" height="18" alt="">${esc(o.name)}</h3>
          <p class="detail">${esc(o.detail)}</p>
          <p class="notes">${esc(o.notes)}</p>
        </div>`;
}

export function renderProductPage(flavor: string, year: number): ProductPage {
  const info = COLD_BREW_INFO[flavor];
  const slug = productSlug(flavor);
  const name = displayName(flavor);
  const img = info?.img ?? "/images/cold-brew/lineup.jpg";
  const others = COLD_BREW_FLAVORS.filter((f) => f !== flavor);
  const biz = PACKAGES.business;
  const description = `${name} bottled cold brew from Coffee Del Mundo. Our signature cold brew, bottled and chilled. 100% plant-based, roasted and brewed in South Central Los Angeles.`;

  const html = `${head(`${name} Cold Brew | Coffee Del Mundo`, description, img)}
<body>
${nav}

<main id="product-main">
<section class="hero hero-short">
  <div class="wrap">
    <p class="eyebrow">BOTTLED COLD BREW</p>
    <h1>${esc(name)}</h1>
    <p class="subline">Our signature cold brew, bottled and chilled. An award winning 100% plant-based coffee experience birthed in South Central, Los Angeles.</p>
    <div class="hero-ctas">
      <a class="btn btn-gold" href="/?flight=business#book">Order for your event</a>
      <a class="btn btn-outline-light" href="tel:+13233664005">Call (323) 366-4005</a>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap product">
    <div class="product-shot">
      <img src="${esc(img)}" width="292" height="600" alt="${esc(name)} cold brew bottle">
    </div>
    <div class="product-info">
      <div class="tear"><span>DESTINATION</span></div>
      ${originBlock(info?.origin ?? "")}
      <p class="product-tags"><span class="tag tag-jade">100% plant-based</span> <span class="tag tag-jade">Dairy free</span></p>
      <div class="learn-card">
        <h2>What is cold brew?</h2>
        <p>Coffee steeped in cold water for hours, never heated. Smooth, naturally sweet, and full of the bean's true flavor.</p>
        <a href="/faq#cold-brew">Learn more in the Coffee FAQ</a>
      </div>
    </div>
  </div>
</section>

<section class="section learn-band">
  <div class="wrap">
    <div class="tear"><span>CATERING</span></div>
    <h2>Bring It to Your Event</h2>
    <article class="pkg product-pkg">
      <header class="pkg-head">
        <span class="tag tag-red">Grab and go</span>
        <h3>${esc(biz.name)}</h3>
        <p class="pkg-sub">${esc(biz.short)}</p>
      </header>
      <p>Our signature cold brew, bottled and chilled. Grab and go for meetings, conferences, and team days.</p>
      <div class="callout"><strong>Our recommendation:</strong> ${esc(biz.recommendation)}</div>
      <dl class="prices">
${BOTTLE_TIERS.map((t) => `        <div><dt>${t.max ? `${t.min} to ${t.max}` : `${t.min}+`} bottles</dt><dd>${money(t.rate)} each</dd></div>`).join("\n")}
      </dl>
      <p class="fine">Whole order billed at one rate. ${dollars(PRICES.smallOrderDelivery)} delivery on orders under ${dollars(PRICES.freeDeliveryAt)}, free at ${dollars(PRICES.freeDeliveryAt)} or more.</p>
      <a class="btn btn-black" href="/?flight=business#book">Book ${esc(biz.name)}</a>
    </article>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="tear"><span>THE LINEUP</span></div>
    <h2>More Cold Brew</h2>
    <ul class="lineup">
${others.map((f) => {
  const o = COLD_BREW_INFO[f];
  return `      <li><a href="/product/${productSlug(f)}">
        <img src="${esc(o?.img ?? "/images/cold-brew/lineup.jpg")}" width="146" height="300" alt="" loading="lazy">
        <span class="lineup-name">${esc(displayName(f))}</span>
        <span class="lineup-origin">${esc(o?.origin ?? "")}</span>
      </a></li>`;
}).join("\n")}
    </ul>
  </div>
</section>
</main>

${footer(year)}
</body>
</html>
`;
  return { slug, html };
}

export function renderAllProductPages(year: number): ProductPage[] {
  return COLD_BREW_FLAVORS.map((f) => renderProductPage(f, year));
}
