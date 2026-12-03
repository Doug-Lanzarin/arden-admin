/** Limitador simples em memória (por instância). Proteção de melhor esforço contra abuso. */
const buckets = new Map<string, { count: number; first: number }>();

export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.first > windowMs) {
    buckets.set(key, { count: 1, first: now });
    if (buckets.size > 5000) for (const [k, v] of buckets) if (now - v.first > windowMs) buckets.delete(k);
    return false;
  }
  b.count++;
  return b.count > max;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
