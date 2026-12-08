import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const GET = api(async (req) => {
  await requireAuth(req);
  return NextResponse.json({ pending: await db.loanRequest.count({ where: { status: "PENDING" } }) });
});
