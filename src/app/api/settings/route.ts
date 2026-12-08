import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { sessionTtlSeconds } from "@/lib/session";

export const GET = api(async (req) => {
  await requireAuth(req);
  return NextResponse.json({
    imageStorage: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET),
    discordConfigured: Boolean(process.env.DISCORD_VAULT_WEBHOOK_URL),
    signupCodeRequired: Boolean(process.env.SUBMISSION_CODE),
    sessionHours: sessionTtlSeconds() / 3600,
  });
});
