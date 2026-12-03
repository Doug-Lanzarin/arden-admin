import { cookies } from "next/headers";
import { db } from "./db";
import { AppError } from "./errors";
import { SESSION_COOKIE } from "./constants";
import { hashToken, safeEqualHex } from "./token";
import { createSessionJwt, readSessionJwt, sessionTtlSeconds } from "./session";

export async function verifyToken(token: string): Promise<{ id: string } | null> {
  const hash = hashToken(token);
  const record = await db.authentication.findUnique({ where: { tokenHash: hash } });
  if (!record || !safeEqualHex(record.tokenHash, hash)) return null;
  return { id: record.id };
}

export async function setSessionCookie(authId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await createSessionJwt(authId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionTtlSeconds(),
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Valida sessão no banco (a sessão morre se a chave for substituída). */
export async function getSession(): Promise<{ sid: string } | null> {
  const session = await readSessionJwt((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const exists = await db.authentication.findUnique({ where: { id: session.sid }, select: { id: true } });
  return exists ? session : null;
}

/** Exigida em TODOS os endpoints da API. Também bloqueia mutações de outra origem (CSRF). */
export async function requireAuth(req: Request) {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin && host && new URL(origin).host !== host) throw new AppError(403, "Origem não permitida");
  }
  const session = await getSession();
  if (!session) throw new AppError(401, "Não autenticado");
  return session;
}

// --- Limite de tentativas de login (em memória, por instância) ---
const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function checkLoginRate(key: string): boolean {
  const e = attempts.get(key);
  if (!e || Date.now() - e.first > WINDOW_MS) return true;
  return e.count < MAX_ATTEMPTS;
}
export function recordLoginFailure(key: string) {
  const e = attempts.get(key);
  if (!e || Date.now() - e.first > WINDOW_MS) attempts.set(key, { count: 1, first: Date.now() });
  else e.count++;
}
export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
