// GET /api/menu: current roast and keg availability for the landing page and survey.
import { loadAvailability } from "../../src/menu-store";

interface Env { DB: D1Database }

export const onRequestGet: PagesFunction<Env> = async ({ env }) =>
  new Response(JSON.stringify({ availability: await loadAvailability(env.DB) }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" },
  });
