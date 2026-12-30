import { beforeAll, expect, test } from "vitest";
import { newToken, sha256Hex, verifyAccessJwt, type Jwk } from "./auth";

const cfg = { teamDomain: "team.example.com", aud: "app-aud" };
const b64 = (data: ArrayBuffer | string) =>
  btoa(typeof data === "string" ? data : String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

let keys: Jwk[];
let privateKey: CryptoKey;

async function sign(claims: object, kid = "k1") {
  const head = b64(JSON.stringify({ alg: "RS256", kid }));
  const body = b64(JSON.stringify(claims));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64(sig)}`;
}
const good = { email: "Dan@Example.com", aud: ["app-aud"], iss: "https://team.example.com", exp: 2_000_000_000 };

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  privateKey = pair.privateKey;
  keys = [{ ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey), kid: "k1" }];
});

test("accepts a valid token and lowercases the email", async () => {
  expect(await verifyAccessJwt(await sign(good), cfg, keys, 1_900_000_000)).toBe("dan@example.com");
});

test("rejects wrong audience, issuer, expired and unknown key", async () => {
  const now = 1_900_000_000;
  expect(await verifyAccessJwt(await sign({ ...good, aud: ["other"] }), cfg, keys, now)).toBeNull();
  expect(await verifyAccessJwt(await sign({ ...good, iss: "https://evil.example.com" }), cfg, keys, now)).toBeNull();
  expect(await verifyAccessJwt(await sign({ ...good, exp: 1 }), cfg, keys, now)).toBeNull();
  expect(await verifyAccessJwt(await sign(good, "unknown"), cfg, keys, now)).toBeNull();
});

test("rejects a tampered payload and malformed tokens", async () => {
  const [h, , s] = (await sign(good)).split(".");
  const forged = `${h}.${b64(JSON.stringify({ ...good, email: "admin@example.com" }))}.${s}`;
  expect(await verifyAccessJwt(forged, cfg, keys, 1_900_000_000)).toBeNull();
  expect(await verifyAccessJwt("nonsense", cfg, keys)).toBeNull();
});

test("sha256Hex matches a known digest", async () => {
  expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("newToken is 32 hex characters and unique", () => {
  expect(newToken()).toMatch(/^[a-f0-9]{32}$/);
  expect(newToken()).not.toBe(newToken());
});
