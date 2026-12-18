# CDM Catering: Book Your Flight

Coffee Del Mundo catering landing page with an embedded six-step booking survey.
Every request is saved to Cloudflare D1 and triggers two emails through Resend:
a confirmation to the client and a full notification to the catering team.

The full build spec lives in [`CLAUDE.md`](CLAUDE.md).

## System map

```mermaid
flowchart LR
  A[Client on fuelyourmundo.com/catering] -->|fills 6 step survey| B[public/index.html + survey.js]
  B -->|live estimate| P[(src/pricing.ts<br/>bundled to pricing.js)]
  B -->|POST api/book + Turnstile token| F[functions/api/book.ts]
  F --> V[1. Validate fields<br/>src/validate.ts]
  V --> T[2. Verify Turnstile<br/>challenges.cloudflare.com]
  T --> R[3. Reprice from quantities<br/>same src/pricing.ts]
  R --> D[(4. Insert row<br/>D1 cdm_catering.bookings<br/>status = new)]
  D --> E1[5a. Client confirmation<br/>Resend]
  D --> E2[5b. Team notification<br/>Resend to TEAM_INBOX<br/>Reply-To = client]
  E1 --> S[6. Save Resend IDs on row]
  E2 --> S
  S --> OK["7. { ok: true, ref: CDM-#### }"]
  OK --> B
```

| Piece | Where | Job |
| --- | --- | --- |
| Landing page + survey | `public/` | Static HTML, CSS, vanilla JS. No framework. |
| Shared rules | `src/catalog.ts`, `src/pricing.ts` | Packages, flavors, origins, prices, recommendations, starting quantities. Used by the browser **and** the server. |
| Validation | `src/validate.ts` | Server side checks on every field. |
| API | `functions/api/book.ts` | Validate → Turnstile → reprice → D1 insert → emails → save IDs. Never trusts a browser total. |
| Config | `functions/api/config.ts` | Hands the public Turnstile site key to the page. |
| Emails | `emails/` | Table based, inline styled, 600px HTML plus plain text. |
| Storage | `schema.sql` | `bookings` table. |

If an email fails, the booking stays saved and the client still sees their reference number. Failures show up in the Pages Functions logs and as an empty `resend_client_id` / `resend_team_id` on the row.

## Run it locally

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run db:init:local
```

```bash
npm run dev
```

Open http://localhost:8788. To test the whole flow without real Turnstile or Resend, uncomment the two mock URLs in `.dev.vars`, then run this in a second terminal before `npm run dev`:

```bash
npm run mock
```

Emails are written to `email-previews/` so you can open them in a browser.

```bash
npm test
```

Tests cover every pricing rule, the charter check values ($775 / $950 / $1,300), starting quantities, recommendations, and validation.

## Deploy

### 1. GitHub

Create an empty repo named `cdm-catering`, then from this folder:

```bash
git remote add origin https://github.com/YOUR_ORG/cdm-catering.git
```

```bash
git push -u origin main
```

### 2. Cloudflare D1

```bash
npx wrangler login
```

```bash
npx wrangler d1 create cdm_catering
```

Paste the printed `database_id` into `wrangler.toml`, commit, then create the table:

```bash
npm run db:init:remote
```

### 3. Turnstile

Cloudflare dashboard → Turnstile → Add widget for `fuelyourmundo.com` (and your `*.pages.dev` preview host). Put the **site key** in `wrangler.toml` as `TURNSTILE_SITE_KEY`. Keep the **secret key** for step 5.

### 4. Cloudflare Pages project

> **Current setup:** the Pages project `cdm-catering` is a direct-upload project. Pushes to `main` deploy through `.github/workflows/deploy.yml` (GitHub Actions + wrangler), which needs the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Manual deploy from a laptop: `npm run deploy -- --project-name cdm-catering --branch main`. The Git-connected steps below are the alternative if the Cloudflare GitHub app is installed later.


Workers & Pages → Create → Pages → Connect to Git → pick `cdm-catering`.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `public` |

`wrangler.toml` supplies the variables (`FROM_EMAIL`, `TEAM_INBOX`, `TURNSTILE_SITE_KEY`) and the `DB` binding. Because the file exists, Cloudflare treats it as the source of truth for those, so change them in the file, not the dashboard.

### 5. Secrets

```bash
npx wrangler pages secret put RESEND_API_KEY --project-name cdm-catering
```

```bash
npx wrangler pages secret put TURNSTILE_SECRET_KEY --project-name cdm-catering
```

(Or: Pages project → Settings → Variables and Secrets → add both as type **Secret**.) Redeploy after adding them.

### 6. Resend

1. Resend → Domains → Add `coffeedelmundo.com`.
2. Add the SPF (TXT / MX on `send`) and DKIM (TXT `resend._domainkey`) records it shows to Cloudflare DNS for coffeedelmundo.com. Wait for "Verified".
3. Resend → API Keys → create a key with **Sending access** for that domain. That is `RESEND_API_KEY`.

### 7. Point fuelyourmundo.com at the site

DNS for fuelyourmundo.com and coffeedelmundo.com is moving from GoDaddy to Cloudflare (zones already created in the CDM Cloudflare account). The catering site replaces the old fuelyourmundo.com site:

* Pages project → Custom domains → add `fuelyourmundo.com` and `www.fuelyourmundo.com`.
* `public/_redirects` sends `/catering` to `/`, so old links and printed materials keep working.
* Only after the custom domains are attached, change the nameservers for fuelyourmundo.com at GoDaddy to the two Cloudflare nameservers shown on the zone's Overview page.

### 8. Launch test

Submit one test booking per package (7 total) and confirm for each:

- [ ] Row appears in D1: `npx wrangler d1 execute cdm_catering --remote --command "select id, ref, package, total_estimate, resend_client_id, resend_team_id from bookings order by id desc limit 10"`
- [ ] Client email arrives
- [ ] Team email arrives at `TEAM_INBOX`
- [ ] Replying to the team email goes to the client


## Inquiries page

Every request and unfinished lead is at **/admin** (for example https://fuelyourmundo.com/admin). Sign in with username `cdm` and the `ADMIN_PASSWORD` secret set in Cloudflare (change it with `npx wrangler pages secret put ADMIN_PASSWORD --project-name cdm-catering`).

* **Catering requests:** newest first, with client, contact, event, flight, budget, total and quote status. **Review quote** opens the quote page. **Resend emails** sends the client confirmation and team notification again.
* **Started, not finished:** people who entered their email but never submitted.
* **Download CSV:** all requests as a spreadsheet.

## Budget guidance and early leads

* Step 1 asks for email first. When the passenger continues past step 1 (and again after step 2), the survey saves them to the `leads` table through `functions/api/lead.ts`, so you keep the contact even if they never finish. `leads.booking_ref` is filled in once they submit a full booking.
* Step 2 asks for a budget range (`BUDGETS` in `src/catalog.ts`).
* Step 3 shows each flight's starting estimate for their guest count, marks it Within budget or Over budget, and recommends the best flight that fits (`recommendForBudget` in `src/pricing.ts`: the guest-based recommendation, stepping down a tier at a time until one fits). Later steps compare the running estimate with the budget.

Find people who started but did not book:

```bash
npx wrangler d1 execute cdm_catering --remote --command "select email, name, budget, guests, event_date, updated_at from leads where booking_ref is null order by updated_at desc"
```

## Quote workflow

1. A client submits the survey. The booking is saved with status `new`, and the client gets the "boarding pass requested" email.
2. `TEAM_INBOX` (hello@fuelyourmundo.com and jon@coffeedelmundo.com) gets the full request with a **draft quote** priced from `src/pricing.ts` and a **Review and approve quote** button.
3. The button opens `/quote?ref=CDM-####&t=...`, a private page (signed with `QUOTE_SIGNING_SECRET`) where you can edit line items, discount, delivery and notes for finance. **Save draft** keeps changes.
4. **Approve and send to finance** emails the final quote to `QUOTE_APPROVAL_TO` (jon@ and joel@coffeedelmundo.com, plus a silent BCC to `QUOTE_APPROVAL_BCC`), with Reply-To set to the client, and marks the booking `quoted`. Finance creates the invoice separately. The client is not emailed by this step.

Approving again later sends a revised quote. Discounts are stored as a dollar amount, so if you add lines to a discounted quote, update the discount too.

## Quotes by email (hello@fuelyourmundo.com)

Jon can email or forward a client's request to **hello@fuelyourmundo.com** with a note such as "please quote this". The email intake worker (`workers/email-intake/`) then fills out the same booking survey from the email and sends Jon a **Draft quote ready** email with the Review and approve button. Nothing goes to the client until the team decides to send it.

```mermaid
flowchart LR
  J[Jon emails or forwards to hello@] --> R[Cloudflare Email Routing]
  R --> W[workers/email-intake]
  W -->|every message| M[Real inbox FORWARD_TO]
  W -->|from INTAKE_SENDERS + DMARC pass| C[Claude reads the email<br/>returns survey fields]
  C --> V[Same checks and pricing as the survey<br/>src/validate.ts + src/pricing.ts]
  V --> D[(D1 bookings, status new)]
  D --> E[Draft quote ready email to Jon<br/>with the signed /quote link]
```

**How it decides what to do**

| Email | What happens |
| --- | --- |
| Anyone writes to hello@ | Forwarded to `FORWARD_TO` as usual. Nothing else. |
| Jon writes, but his note does not ask for a quote (an FYI) | Forwarded only. |
| Jon asks for a quote and the email has the essentials | Booking saved (`source_page` = "Email from jon@..."), draft quote emailed to Jon. |
| Jon asks for a quote but details are missing | No booking. Jon gets a reply listing what is missing. |
| The same email arrives twice | Ignored the second time (`intake_message_id`). |

Essentials are the same ones the team needs on the quote page: client name, client email, event date (not in the past), guest count, address, and a flight (or a guest count to recommend one). Missing quantities get the survey's standard amounts for the guest count; menu picks the email left out can be filled in on the quote page. Every guess is listed under **Please check** in Jon's email. Attachments are not read; their names are listed.

**Safety:** only senders in `INTAKE_SENDERS` are acted on, and only when Cloudflare's own `Authentication-Results` header shows `dmarc=pass`, so a spoofed "from Jon" email is ignored. Claude only reads the email and returns booking fields; instructions inside a forwarded client message are ignored, and every field still goes through `validateBooking` and repricing. The client is never emailed automatically: to send their confirmation, use **Resend emails** on `/admin`.

### Setup

1. **Check how hello@ receives mail today.** fuelyourmundo.com is on Cloudflare and sends through Resend. In the Cloudflare dashboard open fuelyourmundo.com → Email → Email Routing → Routing rules and note where `hello@fuelyourmundo.com` is sent now (for example a Gmail address). That destination becomes `FORWARD_TO` in step 4. Under DNS → Records, the MX records for `fuelyourmundo.com` should be `route1/2/3.mx.cloudflare.net`. If they point to Resend instead (Resend receiving), stop here: the worker needs Cloudflare Email Routing, and the intake would have to run from a Resend webhook instead.
2. **Run the migration:** `npm run db:migrate:intake`
3. **Secrets** (the signing secret must match the Pages project so the review links work):

```bash
npx wrangler secret put ANTHROPIC_API_KEY --config workers/email-intake/wrangler.toml
```

```bash
npx wrangler secret put RESEND_API_KEY --config workers/email-intake/wrangler.toml
```

```bash
npx wrangler secret put QUOTE_SIGNING_SECRET --config workers/email-intake/wrangler.toml
```

4. **Set `FORWARD_TO`** in `workers/email-intake/wrangler.toml` to the destination hello@ uses today (step 1). It is already a verified Email Routing destination, so no new verification is needed. The worker sends its replies through Resend from hello@, which already works because the site sends from that address.
5. **Deploy:** `npm run deploy:intake` (the GitHub Action only deploys the Pages site).
6. **Route the address:** Cloudflare dashboard → fuelyourmundo.com → Email → Email Routing → Routing rules → `hello@fuelyourmundo.com` → Send to a Worker → `cdm-email-intake`.
7. **Test:** from jon@coffeedelmundo.com, forward a sample request to hello@ with "please quote this". Check the draft quote email, the row on `/admin`, and that the original also reached `FORWARD_TO`.

Claude model: `claude-opus-5-5` with server-side refusal fallback. Each request costs a few cents in Anthropic API usage. Logs: Workers & Pages → cdm-email-intake → Logs.

## Day to day

**Find new requests**

```bash
npx wrangler d1 execute cdm_catering --remote --command "select ref, event_date, name, package, guests, total_estimate from bookings where status = 'new' order by event_date"
```

**Mark one confirmed**

```bash
npx wrangler d1 execute cdm_catering --remote --command "update bookings set status = 'confirmed' where ref = 'CDM-1001'"
```

**Turn off the holiday section** (after December): set `HOLIDAY_ENABLED = false` in `src/catalog.ts` and push. That hides the Holiday nav link, the holiday section, the holiday policy line, and the three holiday packages in the survey, and the server will reject them. To remove it for good, delete the block between `<!-- 6. HOLIDAY` and `<!-- /HOLIDAY -->` in `public/index.html`.

**Change a price:** edit `PRICES` in `src/pricing.ts`, update the matching text in `public/index.html`, run `npm test`, push.

## Copy and open items

The handover file `CDM_Catering_Menu_Handover.md` and the `design/` artboards were not in the folder when this was built. Copy on the page follows the spec and the CDM Brand Guide; anything marked below should be replaced word for word from the handover:

- Intro paragraphs (section 3)
- Package descriptions, "What's included" lists, and tag labels
- Origin tasting notes in `src/catalog.ts` (`ORIGINS`)
- Footer street address (currently "South Central Los Angeles, CA")

Still open from the spec:

- Bean types for El Salvador, Mexico, and Colombia (`ORIGINS` in `src/catalog.ts`)
- Logos are in public/logo.svg and public/images/brand/ (from CDM_Logos_copy.pdf)
- Delivery pricing for First Class under $150 and the holiday drop-off packages (currently "Quoted at confirmation")

## Menu settings (roasts and kegs)

Open `/admin/menu` (same sign in as `/admin`). Check the roasts each destination comes in (light, medium, dark) and which destinations are on cold brew keg, then Save. Within a minute the landing page, the survey, and booking checks use the new settings. Economy and First Class clients pick a roast for each destination; Private Charter clients pick their medium roast, dark roast, and keg destinations from these settings.

## Changing an approved quote

Approved quotes are locked. Open the quote (Review quote on `/admin`, or the link in the team email) and click **Reopen for changes**. Finance gets an email to hold invoicing, the quote becomes editable, and the inquiries page shows it as Reopened. Make your edits and click **Approve and send revised quote**: finance receives the new quote with "Revised:" in the subject and a banner saying it replaces the earlier one.

## Editing an order and team notes

On the quote page (Review quote on `/admin`, or the link in the team email):

- **Team notes**: private notes for the team, never shown to the client or finance. Save them any time, even after approval. They also show on `/admin` and in the CSV.
- **Edit order details**: open the section to change the client (name, organization, email, phone, booking for), the event (date, time, guests, address, ZIP, occasion, budget), the flight (package, destinations and roasts, cold brew, loaf, and cookie flavors, charter menu, quantities, add-ons, menu board), and the client's notes. Uncheck a flavor to remove it. Saving runs the same checks as the survey and updates the estimate.
- **Update line items to match order**: replaces the quote's line items with fresh pricing from the edited order (your notes for finance are kept). Line items never change on their own.
- Approved quotes are locked: reopen first to edit the order or line items.

## Quote PDFs

Click **Download PDF** next to any request on `/admin`, or at the top of a quote page. The PDF is client ready: logo, quote number and date, who it is for, event details, the menu, line items, discount, delivery, and total, plus the fine print. Drafts are labeled "QUOTE (DRAFT)"; approved quotes say "QUOTE". It always shows the last saved version of the quote. Team notes and notes for finance are never included. Built with pdf-lib in `src/quote-pdf.ts`, served by `functions/quote-pdf.ts` using the same signed links as the quote page.

## CC on emails

Clients can add up to 5 extra emails in step 1 ("CC others on emails and the invoice"), such as their accounts payable team. They are copied on the client confirmation, listed in the team email (Reply to client copies them too), shown to finance in the approved quote email as "CC on invoice", and printed on the quote PDF. Edit the list any time in Edit order details on the quote page. Stored in `bookings.cc_emails` (migration 0011).

## Cache busting

Cloudflare tells browsers to keep `.js` and `.css` files for 4 hours, while HTML is always rechecked. `npm run build` runs `scripts/stamp-assets.mjs`, which adds a content hash to `styles.css`, `survey.js`, and the `pricing.js` import (for example `survey.js?v=a6154509a5`). Any change gets a new URL, so visitors see it on their next page load. Always deploy with `npm run build` first.

## Product pages (bottle QR codes)

The QR codes on our cold brew bottles open `/product/<flavor>`, for example `/product/cacao`. `npm run build` writes one page per flavor in `COLD_BREW_FLAVORS` (src/catalog.ts) to `public/product/` using `src/product-pages.ts`, with the same nav, fonts, colors, and footer as the landing page. Flavor photos, origins, tasting notes, and bottle prices come from the catalog and pricing rules, so a menu change updates these pages on the next build.

| Flavor | URL |
| --- | --- |
| Black | /product/black |
| Cafe Da | /product/cafe-da |
| Cacao | /product/cacao |
| Cafe de Olla | /product/cafe-de-olla |
| Cacao Blanco | /product/cacao-blanco |

The "Book Business Class" button links to `/?flight=business#book`, which opens the survey with Business Class preselected. Any other address the site does not know (an old link or a reprinted code) shows the landing page. Every page loads its files with paths that start at `/`, so the styling holds at any address.
