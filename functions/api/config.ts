// GET /api/config: public settings the static page needs at runtime.
interface Env {
  TURNSTILE_SITE_KEY: string;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) =>
  new Response(JSON.stringify({ turnstileSiteKey: env.TURNSTILE_SITE_KEY || "" }), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" },
  });
