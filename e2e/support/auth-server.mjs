// Local stand-in for Neon Auth's key server. It generates an Ed25519 key on start,
// publishes the public half as a JWKS (which the backend trusts via SPRING_JWK_SET_URI)
// and signs tokens for test players on request.
import { createServer } from "node:http";
import { generateKeyPairSync, sign } from "node:crypto";

export const AUTH_PORT = Number(process.env.E2E_AUTH_PORT ?? 4010);
export const ISSUER = "https://auth.e2e.test";
const KID = "e2e-key";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const jwks = {
  keys: [
    {
      ...publicKey.export({ format: "jwk" }),
      kid: KID,
      alg: "EdDSA",
      use: "sig",
    },
  ],
};

const base64url = (value) =>
  Buffer.from(
    typeof value === "string" ? value : JSON.stringify(value),
  ).toString("base64url");

function tokenFor(subject) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url({ alg: "EdDSA", typ: "JWT", kid: KID });
  const payload = base64url({
    sub: subject,
    iss: ISSUER,
    iat: now,
    exp: now + 3600,
  });
  const signature = sign(
    null,
    Buffer.from(`${header}.${payload}`),
    privateKey,
  ).toString("base64url");
  return `${header}.${payload}.${signature}`;
}

createServer((request, response) => {
  const url = new URL(request.url, `http://localhost:${AUTH_PORT}`);
  if (url.pathname === "/jwks.json") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(jwks));
  } else if (url.pathname === "/token" && url.searchParams.get("sub")) {
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end(tokenFor(url.searchParams.get("sub")));
  } else if (url.pathname === "/health") {
    response.writeHead(200);
    response.end("ok");
  } else {
    response.writeHead(404);
    response.end();
  }
}).listen(AUTH_PORT, () =>
  console.log(`E2E auth server on http://localhost:${AUTH_PORT}`),
);
