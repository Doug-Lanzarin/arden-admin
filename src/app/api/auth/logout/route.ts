import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { clearSessionCookie } from "@/lib/auth";

export const POST = api(async () => {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
});
