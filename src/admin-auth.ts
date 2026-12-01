// Password protection for the /admin pages (HTTP Basic auth).
// Username: cdm   Password: the ADMIN_PASSWORD secret in Cloudflare.

export function checkAdmin(request: Request, password: string | undefined): Response | null {
  if (!password) return new Response("Admin password is not configured.", { status: 503 });
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    let decoded = "";
    try { decoded = atob(header.slice(6)); } catch { /* fall through */ }
    const given = decoded.slice(decoded.indexOf(":") + 1);
    if (given.length === password.length) {
      let diff = 0;
      for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ password.charCodeAt(i);
      if (diff === 0) return null;
    }
  }
  return new Response("Sign in required.", {
    status: 401,
    headers: { "www-authenticate": 'Basic realm="CDM Catering admin", charset="UTF-8"', "cache-control": "no-store" },
  });
}

/**
 * True when a form POST came from our own pages. Uses the browser's Sec-Fetch-Site header,
 * which pages on other sites cannot set, and falls back to Origin. With a strict referrer
 * policy browsers send "Origin: null" on same-site form posts, so Origin alone is not enough.
 */
export function isSameOriginPost(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return true; // older browsers and command line tools
  return origin === new URL(request.url).origin;
}

/** Friendly page instead of a bare "Forbidden". */
export function blockedPost(back: string): Response {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not saved</title>
<body style="font:16px/1.5 Arial,sans-serif;max-width:560px;margin:60px auto;padding:0 16px">
<h1 style="font-size:22px">Not saved</h1>
<p>This change has to be made from the Coffee Del Mundo admin page itself. Nothing was changed.</p>
<p><a href="${back}" style="color:#00775c;font-weight:600">Go back and try again</a></p></body>`,
    { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
