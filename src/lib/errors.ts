import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what = "Registro") => new AppError(404, `${what} não encontrado`);
export const conflict = (msg: string) => new AppError(409, msg);

type Ctx<P> = { params: Promise<P> };

/** Envolve um handler: trata erros de validação, de negócio e de banco de forma uniforme. */
export function api<P = Record<string, never>>(fn: (req: Request, ctx: Ctx<P>) => Promise<Response>) {
  return async (req: Request, ctx: Ctx<P>): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof AppError) {
        return NextResponse.json({ error: e.message, fields: e.fields }, { status: e.status });
      }
      if (e instanceof ZodError) {
        const fields: Record<string, string> = {};
        for (const issue of e.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
        return NextResponse.json({ error: Object.values(fields)[0] ?? "Dados inválidos", fields }, { status: 400 });
      }
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2002") return NextResponse.json({ error: "Já existe um registro com esses dados" }, { status: 409 });
        if (e.code === "P2003") return NextResponse.json({ error: "Operação bloqueada: há registros vinculados" }, { status: 409 });
        if (e.code === "P2025") return NextResponse.json({ error: "Registro não encontrado" }, { status: 404 });
      }
      console.error("[api] erro inesperado:", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "Corpo da requisição inválido");
  }
}
