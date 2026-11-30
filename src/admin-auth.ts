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
