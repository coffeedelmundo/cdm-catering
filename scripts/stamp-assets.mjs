// Cache busting: browsers keep .js and .css for 4 hours (Cloudflare's browser cache TTL),
// while the HTML is always revalidated. Stamp each asset URL with a hash of its content so a
// deploy that changes a file also changes its URL, and visitors get the new file right away.
// Runs as part of `npm run build`. Idempotent: running it twice gives the same result.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const dir = new URL("../public/", import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), "utf8");
const write = (f, s) => writeFileSync(new URL(f, dir), s);
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 10);

// 1. survey.js imports pricing.js
let survey = read("survey.js");
survey = survey.replace(/from "\.\/pricing\.js(?:\?v=[a-f0-9]+)?"/, `from "./pricing.js?v=${hash(read("pricing.js"))}"`);
write("survey.js", survey);

// 2. HTML pages load styles.css and survey.js
const v = { "styles.css": hash(read("styles.css")), "survey.js": hash(survey) };
const productPages = readdirSync(new URL("product/", dir)).filter((f) => f.endsWith(".html")).map((f) => `product/${f}`);
for (const page of ["index.html", "faq.html", ...productPages]) {
  let html = read(page);
  for (const [file, h] of Object.entries(v)) {
    const re = new RegExp(`(["'])(/?)${file.replace(".", "\\.")}(?:\\?v=[a-f0-9]+)?\\1`, "g");
    html = html.replace(re, `$1$2${file}?v=${h}$1`);
  }
  write(page, html);
}
console.log("stamped", v);
