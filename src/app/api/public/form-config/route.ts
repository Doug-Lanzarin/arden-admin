import { NextResponse } from "next/server";

/** Público: informa se o formulário exige o código do clã. */
export const GET = () => NextResponse.json({ codeRequired: Boolean(process.env.SUBMISSION_CODE) });
