import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const TOKEN_PREFIX = "arden_";

export function generateToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

/**
 * O token tem 256 bits de entropia, então um hash rápido (SHA-256) é adequado:
 * bcrypt/argon2 protegem senhas fracas escolhidas por humanos, o que não é o caso aqui.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}


/** Token do link público de um item (192 bits, não adivinhável). */
export function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}
