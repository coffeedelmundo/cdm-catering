// Writes public/product/<slug>.html for every bottled cold brew flavor.
// Runs as part of `npm run build` (bundled with esbuild, then run with node).
import { mkdirSync, writeFileSync } from "node:fs";
import { renderAllProductPages } from "../src/product-pages";

const dir = new URL("../public/product/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const p of renderAllProductPages(new Date().getFullYear())) {
  writeFileSync(new URL(`${p.slug}.html`, dir), p.html);
}
console.log("product pages written");
