# CDM Catering Booking Site: Build Spec

Build the Coffee Del Mundo catering landing page with an embedded booking survey. Clients fill out the survey, every request is stored, and two emails go out: a confirmation to the client and a full notification to the catering team.

Source files in this repo:
- `CDM_Catering_Menu_Handover.md`: all copy, prices, and brand specs. Use its copy word for word.
- `design/`: exported artboards from the Claude Design canvas (landing page, survey, two emails, system map). Match these layouts.
- `public/logo.svg`: the CDM badge (vector, from CDM_Logos_copy.pdf). `public/images/brand/`: reversed CDM badge for the nav and email header, Fuel Your Mundo badge for the footer, favicons. `public/images/flags/`: origin flags (from the MIT licensed flag-icons package) shown next to every origin name.

## Stack

| Piece | Tool | Job |
| --- | --- | --- |
| Code | GitHub repo `cdm-catering` | Source of truth. Every push to `main` deploys. |
| Hosting | Cloudflare Pages | Serves the static landing page at fuelyourmundo.com/catering |
| Backend | Cloudflare Pages Function `functions/api/book.ts` | Receives the survey, validates, reprices, stores, sends emails |
| Storage | Cloudflare D1 database `cdm_catering`, table `bookings` | Every request saved with status `new` |
| Email | Resend | Sends from catering@coffeedelmundo.com |
| Spam | Cloudflare Turnstile | Widget on the last survey step; function rejects requests without a valid token |

Keep it simple: plain HTML, CSS, and vanilla JS (or a light framework only if needed). No paid services beyond the above.

## Repo structure

```
cdm-catering/
  CLAUDE.md
  CDM_Catering_Menu_Handover.md
  design/                     exported artboards
  public/
    index.html                landing page
    styles.css
    survey.js                 survey logic and live estimate
    logo.svg
  functions/
    api/
      book.ts                 POST handler
  emails/
    client-confirmation.ts    HTML + plain text
    team-notification.ts      HTML + plain text
  src/
    pricing.ts                shared pricing rules (used by survey.js and book.ts)
  schema.sql                  D1 table
  wrangler.toml
  README.md                   setup and deploy steps
```

## Landing page sections (in order)

1. **Nav (black):** CDM mark + "COFFEE DEL MUNDO" wordmark. Links: Destinations, Flights, Holiday, FAQ (`/faq`), and a gold "Book your flight" button. All link to anchors on the page.
2. **Hero (black):** eyebrow "COFFEE DEL MUNDO CATERING" in gold; headline "BOOK YOUR FLIGHT"; subline "An award winning 100% plant-based coffee experience birthed in South Central, Los Angeles."; buttons "Start your booking" (gold, jumps to `#book`) and "Call (323) 366-4005" (outline, `tel:` link).
3. **Intro:** removed from the landing page; the three handover paragraphs live on the FAQ page under "Who we are" (bold phrases in jade).
5b. **Coffee 101 (after the packages and charter menu):** "FLIGHT SCHOOL" divider, two teaser cards (What is cold brew? Why 100% dairy free?) linking to `/faq` anchors, plus a "Read the full FAQ" button.
4. **Choose Your Destination (`#destinations`):** heading, description, origin cards grouped by region (`REGIONS` in src/catalog.ts: Latin America with El Salvador/Bourbon, Mexico/Catuai, Colombia/Tabi; Africa with Ethiopia/Guji, Cameroon/Longberry; Asia appears once an origin is added there), each with flag, bean type, and tasting notes. No numbering.
5. **Catering packages (`#flights`):** ticket-tear divider, then Economy, Business Class, and First Class in a row of three (First Class is the featured "Most popular" card: gold border, gold tag, gold button), then a full width Build Your Own (a la carte) card with its price list and a button that preselects the `custom` flight, with Private Charter on its own full width row below. Each has tag, name, subtitle, description, recommendation callout, what's included, pricing, fine print, and a "Book" button to `#book`. Private Charter is the premium card: black background with gold tag and gold button.
6. **Holiday specials (`#holiday`):** "LIMITED TIME" divider, red holiday banner ("Book before December 15 for priority scheduling"), three red-bordered cards. This section is seasonal; make it easy to remove (one block, or a config flag).
7. **Add-ons:** "UPGRADE YOUR FLIGHT" two-column price list.
8. **Book (`#book`, white band):** "HOW TO BOOK" heading, three steps (Request, Choose, Confirm), then a two-column row: the survey (wide column) and a sidebar with the VoiceFly hotline card, the community discount card, and a "Before you board" policy list.
9. **Footer:** brand name, tagline lines, address, jon@coffeedelmundo.com, @coffeedelmundoLA, legal fine print.

Must work at phone width: grids stack, sidebar drops below the survey, nav wraps.

## FAQ page (`public/faq.html`, served at `/faq`)

Education is core to the brand. Sections: Who we are (the three handover intro paragraphs), What is cold brew, Why cold brew coffee, Why 100% dairy free, Why no espresso, What is specialty coffee, What does single origin mean, Which roast should I choose (flavor by roast; light roast has slightly more caffeine per scoop), Booking questions. Linked from the nav, footer, Coffee 101 cards, the charter menu lede, and step 4 of the survey (opens in a new tab so answers are kept).

## Booking survey

A six-step form with a progress bar. Black header reads "BOARDING PASS / Request your catering flight". Back and Continue buttons on every step; the last button reads "Request boarding pass".

### Step 1: Passenger
- Full name (required)
- Company or organization
- Email (required, valid format)
- CC others on emails and the invoice (optional, up to 5, comma separated): copied on the client confirmation, shown to the team and finance, printed on the PDF
- Phone
- Booking for: Business, Private event or home, Wedding, Nonprofit, School or university, Government agency, Service workers, Other (default Business). Nonprofit, School or university, Government agency, and Service workers apply the 10% community discount (`DISCOUNT_ORG_TYPES`) and show a confirmation line.

### Step 2: Itinerary
- Event date (required). If less than 48 hours away, show a red warning to call (323) 366-4005.
- Arrival time
- Number of guests (required, at least 1)
- Delivery or event address (required) and ZIP code (required, 5 digits)
- Service area: LA County by ZIP (`src/service-area.ts`, lists in `src/la-zips.ts`). Outside or border ZIPs are never blocked: the survey shows a soft note, and the booking is saved with `service_area` (`la`, `border`, `outside`) and flagged in red in the team email and on /admin
- Occasion: Team meeting, Celebration, Wedding, Private party, Holiday party, Community event, Brand activation, Other
- Fine print: "48-hour minimum notice. 7-day notice for orders exceeding current inventory."

### Step 3: Flight
Eight package cards (seven plus Build Your Own). Mark one "Recommended":
- Holiday party: 75+ guests → Holiday Private Charter; 25+ → Holiday Cold Brew and Pastry; else Holiday Hot Coffee and Pastries
- Otherwise: 75+ → Private Charter; 25+ → First Class; else Economy

Picking a package fills in starting quantities from the guest count (g):
- Economy: if g ≥ 40, 2.5 gallon × ceil(g/40); else 96 oz × max(2, ceil(g/12))
- Business: bottles = max(g, 10)
- First Class: 50/50 cold brew to hot. 96 oz × max(1, ceil(ceil(0.5g)/12)); bottles = ceil(0.5g); one treat per guest split by arrival time (see Treats below): loaf in sixes, cookies as an add-on
- Holiday Hot Coffee and Pastries: packages = max(1, ceil(g/24))

### Step 4: Destination
Show only what the package needs:

| Package | Origins | Cold brew flavors | Loaf flavors | Quantities |
| --- | --- | --- | --- | --- |
| Economy | up to 2 (min 1) | | | 96 oz, 2.5 gal |
| Business | | yes | | bottles |
| First Class | up to 2 (min 1) | yes | yes | 96 oz, 2.5 gal, bottles, loaf |
| Private Charter | | bar menu (see below) | | |
| Build Your Own (`custom`) | up to 2 if carafes | if bottles | if loaf | 96 oz, 2.5 gal, bottles, loaf |
| Holiday Hot Coffee and Pastries | | | yes | packages |
| Holiday Cold Brew and Pastry | | yes | yes | (per guest) |
| Holiday Private Charter | | bar menu (see below) | | |

- Origins: Ethiopia, El Salvador, Mexico, Colombia, Cameroon (show tasting notes)
- Roast and keg availability: each origin comes in any of light, medium, dark, and may be on cold brew keg. The team edits this at `/admin/menu` (D1 table `origin_settings`, migration 0006, `src/menu-store.ts`); `/api/menu` serves it, and survey options and server validation follow it. Landing page copy never names which origins are on roast or keg; it says clients choose single origins from our curated batch. The landing page origin cards do not show roasts or kegs; clients only see the available options while ordering. `DEFAULT_AVAILABILITY` in src/catalog.ts is the fallback. Economy and First Class ask for a roast per chosen origin (stored in `bookings.origin_roasts` as JSON); origins with no roast are hidden.
- Cold brew flavors: Black (no flavor), Cafe Da (Ethiopia), Cacao (El Salvador), Cafe de Olla (Mexico), Cacao Blanco (Nicaragua). Photo tiles from public/images/cold-brew/
- Loaf flavors: Sweet Plantain and Banana Nut, Blueberry, Lemon, Seasonal
- Charter bar menu (`CHARTER_DRINKS` in src/catalog.ts, photos in public/images/charter/): every charter includes hot: one medium roast and one dark roast origin; cold brew keg: 2 different origins (medium, dark, and keg choices come from the roast and keg settings above); 3 drink flavors (Cafe Da, Cafe de Olla, Cacao Blanco, Cacao, Caramelo) and 1 tea (Japan Matcha, Thailand Tea). Origins are shown as tiles with tasting notes highlighted. Picks beyond those counts are allowed as extra options at additional cost (`CHARTER_INCLUDED`, `charterExtras`); the team email flags them (no extra price set yet). Shown as photo cards with descriptions in the survey and in a "Build Your Charter Menu" section under the packages. Stored in `bookings.charter_menu` as JSON.
- Quantity controls: minus button, number input, plus button (44px touch targets). Loaf moves in steps of 6, minimum 6.
- Show the package's "Our recommendation" callout from the handover.

### Step 5: Upgrades
- Economy, Business: extra vegan loaf slices, cookies
- Private Charter: extra attendant hours, cold brew favors, extra loaf slices, cookies
- Holiday Private Charter: extra attendant hours, cold brew favors, cookies
- Cookies ($4.00 each) on every package
- Plant milk 32 oz cartons: oat, almond, coconut ($4.50 each) on every package except the two charters
- Purified drinking water on every package: 8 oz bottles, 24 pack $12; 16.8 oz bottles, 24 pack $24
- Free oat milk: Economy and First Class include one 32 oz oat milk carton per two 96 oz carafes plus one per 2.5 gallon dispenser (`includedOatMilk`), shown as an "Included" $0 line
- Treats by arrival time: before 11 AM pastries only; 11 AM to 3 PM half pastries, half cookies; after 3 PM cookies only. First Class is filled in automatically; other flights show a suggestion with an "Add these" button
- Custom branded menu board ($75) toggle for every package except the two charters (theirs is included)
- Notes for your flight crew (free text)

### Step 6: Review and board
Summary grid of all answers, line-item estimate, discount line, delivery line, "Estimated total", and fine print: "Estimate only. Final pricing is confirmed on your boarding pass. All prices subject to change. Gratuity not included." Turnstile widget sits here.

### After submit
Show "You are cleared for takeoff" with the reference number (CDM-####), the email the copy went to, the hotline, and a "Book another flight" button. On a server error, keep the form filled in and show an error with the hotline number.

## Pricing rules

Put these in `src/pricing.ts` and use the same module in the browser and the function. **The function always reprices from the submitted quantities and never trusts a total sent by the browser.**

| Package | Rule | Delivery |
| --- | --- | --- |
| Economy Flight | 96 oz carafe $27, 2.5 gal $80 | $25 under $150, else free |
| Business Class Flight | bottles: 1 to 50 at $7.00, 51 to 250 at $6.50, 251+ at $6.25 (whole order at one rate) | $25 under $150, else free |
| First Class Flight | 96 oz $27, 2.5 gal $80, bottles at the same tiers as Business, loaf $4.50 | $25 under $150, else free |
| Private Charter Flight | max(guests, 75) × $7.00 + $250 service fee. 200+ guests = "Custom quote" | Included |
| Build Your Own | each item at its own price: 96 oz $27, 2.5 gal $80, bottles at Business tiers, loaf $4.50, plus any add-ons (cookies, milk, water); free oat milk with carafes | $25 under $150, else free |
| Holiday Hot Coffee and Pastries | $192 per package (serves 24) | $25 under $150, else free |
| Holiday Cold Brew and Pastry | $10 × guests | $25 under $150, else free |
| Holiday Private Charter | same as Private Charter Flight | Included |

Add-ons: extra attendant $30/hour, cold brew favors at bottle tiers ($7.00 for 1 to 50, $6.50 for 51 to 250, $6.25 for 251+, by favor count), loaf slices $4.50 each, cookies $4.00 each, oat, almond, or coconut milk $4.50 per 32 oz carton, purified water $12 per 24 pack of 8 oz or $24 per 24 pack of 16.8 oz, menu board $75.

Delivery threshold uses the subtotal before the discount.

Community discount: 10% of the subtotal (before delivery) when the booking is for a nonprofit, school or university, government agency, or service workers. Round to the cent.

Check values: Charter 75 guests = $775, 100 = $950, 150 = $1,300.

## Data storage (D1)

`schema.sql`:

```sql
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE NOT NULL,              -- CDM-####
  created_at TEXT NOT NULL,              -- ISO timestamp
  status TEXT NOT NULL DEFAULT 'new',    -- new, confirmed, completed, cancelled
  source_page TEXT,
  name TEXT NOT NULL,
  organization TEXT,
  org_type TEXT NOT NULL,                -- business, private, wedding, nonprofit, school, government, service, other
  email TEXT NOT NULL,
  phone TEXT,
  event_date TEXT NOT NULL,
  arrival_time TEXT,
  address TEXT NOT NULL,
  guests INTEGER NOT NULL,
  event_type TEXT,
  package TEXT NOT NULL,                 -- economy, business, first, charter, h1, h2, h3
  origins TEXT,                          -- JSON array
  cold_brew_flavors TEXT,                -- JSON array
  loaf_flavors TEXT,                     -- JSON array
  qty_c96 INTEGER DEFAULT 0,
  qty_c25 INTEGER DEFAULT 0,
  qty_bottles INTEGER DEFAULT 0,
  qty_loaf INTEGER DEFAULT 0,
  qty_packs INTEGER DEFAULT 0,
  addon_hours INTEGER DEFAULT 0,
  addon_favors INTEGER DEFAULT 0,
  addon_loaf INTEGER DEFAULT 0,
  menu_board INTEGER DEFAULT 0,
  notes TEXT,
  subtotal REAL,
  discount REAL,
  delivery TEXT,                         -- amount, "Free", "Included", or "Quoted"
  total_estimate TEXT,                   -- amount or "Custom quote"
  resend_client_id TEXT,
  resend_team_id TEXT
);
```

Order of work in `book.ts`: validate fields → verify Turnstile → reprice → insert row → send both emails → save the Resend IDs on the row → return `{ ok: true, ref }`. If an email fails, the booking stays saved; log the error and still return success with the ref.

## Emails (Resend)

Both emails need HTML (table-based, inline styles, 600px wide) and a plain text version.

**Client confirmation**
- From: `CDM Catering <catering@coffeedelmundo.com>`, Reply-To: catering@coffeedelmundo.com
- Subject: `Boarding pass requested: {Package}, {Day Mon D} ({ref})`
- Black header: wordmark, gold "BOARDING PASS REQUESTED", headline "You are on the list, {first name}"
- Intro saying this is not the final confirmation yet
- Boarding pass box: package, ref, date, arrival, guests, destinations, passenger, address
- Estimate lines, discount, delivery, estimated total
- "What happens next": coordinator reviews and checks availability; you receive your boarding pass and invoice; takeoff
- Change instructions (reply or call with the ref), hotline button, footer with fine print

**Team notification**
- From: `CDM Bookings <catering@coffeedelmundo.com>`, To: TEAM_INBOX, Reply-To: the client's email
- Subject: `New booking {ref}: {Package}, {guests} guests, {Day Mon D}`
- Flags row: "Discount claimed: verify {org type}" (red) when applicable, lead time in days, status
- Buttons: Reply to client (mailto), Call client (tel)
- Sections: Passenger, Itinerary, Flight and menu, Notes from client (exactly as typed, HTML escaped), Estimated total with subtotal, discount, delivery
- Footer box: D1 record id, submit time in Pacific time, source page

## Cloudflare settings

| Name | Type | Value |
| --- | --- | --- |
| `RESEND_API_KEY` | Secret | from Resend |
| `TURNSTILE_SECRET_KEY` | Secret | from Cloudflare Turnstile |
| `TURNSTILE_SITE_KEY` | Variable (public) | from Cloudflare Turnstile |
| `FROM_EMAIL` | Variable | `CDM Catering <catering@coffeedelmundo.com>` |
| `TEAM_INBOX` | Variable | `catering@coffeedelmundo.com` |
| `DB` | D1 binding | `cdm_catering` |

Resend setup: verify coffeedelmundo.com in Resend, then add its SPF and DKIM records in Cloudflare DNS.

## Design tokens

| Token | Value | Use |
| --- | --- | --- |
| CDM White | #f5f5f7 | page background, text on black |
| Black | #000000 | text, hero, nav, primary buttons |
| Selective Yellow | #ffba00 | eyebrow, gold buttons, hotline border (never as small text on white) |
| Miami Jade | #009473 | large numbers, borders |
| Jade (text) | #00775c | prices and small jade text on white (passes contrast) |
| Green Haze | #00ad43 | prices on black backgrounds only |
| Holiday Red | #C0392B | holiday borders, tags, Best Value / Popular / Minimum labels |
| Holiday Red Light | rgba(192, 57, 43, 0.08) | holiday headers |
| Muted | #555555 | body text, fine print |
| Surface | #ffffff | cards |
| Surface Alt | #ececec | recommendation callouts |
| Border | #d0d0d0 | card borders, dividers |

Fonts (Google Fonts): Barlow Condensed 700 for headings, uppercase with letter spacing (stand-in for Halcom Bold); Barlow 400/600 for body; JetBrains Mono 400/500 for prices, labels, and step labels.

Components: 8px radius package cards with a 1.5px dashed divider under the header; 3px radius pill tags; ticket-tear section dividers (dashed line with a centered mono label); recommendation callouts on #ececec.

Accessibility: real buttons, inputs, and labels; 44px minimum touch targets; text contrast 4.5:1; visible focus states; error messages announced with `role="alert"`.

Voice: aviation theme throughout (Book Your Flight, flight attendants, Choose Your Destination, boarding pass). No emojis. No em dashes or hyphens used as mid-sentence punctuation in any copy.

## Open items

- Remove or swap the holiday section after December

## Launch checklist

1. Create the GitHub repo and push this folder.
2. In Cloudflare: create the D1 database, run `schema.sql`, create the Pages project from the repo, add the variables and secrets above, and set up Turnstile.
3. In Resend: verify the domain and add the DNS records in Cloudflare.
4. Point fuelyourmundo.com/catering at the Pages project.
5. Submit a test booking for each package and confirm: the row appears in D1, the client email arrives, the team email arrives, and replying to the team email goes to the client.
