import { SignJWT, jwtVerify } from "jose";

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET ausente ou curto demais (mínimo 32 caracteres)");
  }
  return new TextEncoder().encode(secret);
}

export function sessionTtlSeconds(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS ?? 12);
  return Math.round((Number.isFinite(hours) && hours > 0 ? hours : 12) * 3600);
}

export async function createSessionJwt(authId: string): Promise<string> {
  return new SignJWT({ sid: authId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${sessionTtlSeconds()}s`)
    .sign(secretKey());
}

export async function readSessionJwt(jwt: string | undefined): Promise<{ sid: string } | null> {
  if (!jwt) return null;
  try {
    const { payload } = await jwtVerify(jwt, secretKey(), { algorithms: ["HS256"] });
    return typeof payload.sid === "string" ? { sid: payload.sid } : null;
  } catch {
    return null;
  }
}

