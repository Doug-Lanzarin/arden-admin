import { NextResponse, type NextRequest } from "next/server";
import { readSessionJwt } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/constants";

/** Primeira barreira: bloqueia páginas e APIs sem sessão válida. (Cada handler revalida no banco.) */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await readSessionJwt(req.cookies.get(SESSION_COOKIE)?.value);

  // Formulário público de inscrição (as inscrições só viram membros após aprovação no painel).
  if (pathname === "/inscricao" || pathname.startsWith("/i/") || pathname === "/itens" || pathname.startsWith("/api/public/") || pathname === "/api/cron/discord-vault") return NextResponse.next();

  if (pathname === "/login" || pathname === "/api/auth/login") {
    if (session && pathname === "/login") return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }
  if (session) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|arden-crest.jpg|manifest.webmanifest|sw.js|offline.html|icons/).*)"],
};
