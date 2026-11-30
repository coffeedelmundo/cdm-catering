// HMAC signatures for the private quote review links in team emails.

const enc = new TextEncoder();

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signRef(ref: string, secret: string): Promise<string> {
  return toHex(await crypto.subtle.sign("HMAC", await key(secret), enc.encode("quote:" + ref))).slice(0, 40);
}

export async function verifyRef(ref: string, token: string, secret: string): Promise<boolean> {
  if (!secret || !token) return false;
  const expected = await signRef(ref, secret);
  if (expected.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

/** Comma separated list of addresses → array. */
export function addressList(value: string | undefined, fallback: string[] = []): string[] {
  const list = (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.length ? list : fallback;
}
