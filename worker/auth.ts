// Verifies the JWT that Cloudflare Access attaches to every signed-in request, using only Web Crypto.

export type Jwk = JsonWebKey & { kid: string };
export type AccessConfig = { teamDomain: string; aud: string };

const decode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(decode(s)));

/** Returns the signed-in user's email (lowercased), or null if the token is missing, invalid or expired. */
export async function verifyAccessJwt(token: string, cfg: AccessConfig, keys: Jwk[], nowSeconds = Date.now() / 1000) {
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature) return null;
  try {
    const { alg, kid } = json(header);
    const claims = json(payload);
    const jwk = keys.find(k => k.kid === kid);
    if (alg !== "RS256" || !jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decode(signature), new TextEncoder().encode(`${header}.${payload}`));
    const audiences: string[] = ([] as string[]).concat(claims.aud ?? []);
    if (!valid || !(claims.exp > nowSeconds) || claims.iss !== `https://${cfg.teamDomain}` || !audiences.includes(cfg.aud)) return null;
    return typeof claims.email === "string" ? claims.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");

export async function sha256Hex(text: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

/** 128 bits of randomness, used as the secret in a private calendar link. */
export const newToken = () => hex(crypto.getRandomValues(new Uint8Array(16)));
