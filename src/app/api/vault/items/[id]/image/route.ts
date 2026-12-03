import { NextResponse } from "next/server";
import { api, AppError, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/constants";
import { itemInclude } from "@/lib/queries";
import { deleteImage, uploadImage } from "@/lib/cloudinary";
import { sniffImageType } from "@/lib/image";

type P = { id: string };

export const POST = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const existing = await db.vaultItem.findUnique({ where: { id }, select: { imagePublicId: true } });
  if (!existing) throw notFound("Item");

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new AppError(400, "Envie um arquivo de imagem");
  if (file.size === 0) throw new AppError(400, "Arquivo vazio");
  if (file.size > MAX_IMAGE_BYTES) throw new AppError(413, "Imagem muito grande (máximo 5 MB)");
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) throw new AppError(415, "Formato não suportado. Use JPG, PNG, WEBP ou GIF.");
  // Não confia no Content-Type informado pelo cliente: confere os bytes iniciais.
  const detected = sniffImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (!detected || detected !== file.type) throw new AppError(415, "O conteúdo do arquivo não corresponde a uma imagem válida");

  const { url, publicId } = await uploadImage(file);
  const item = await db.vaultItem.update({
    where: { id },
    data: { imageUrl: url, imagePublicId: publicId },
    include: itemInclude,
  });
  await deleteImage(existing.imagePublicId); // substituição: remove a anterior
  return NextResponse.json({ item });
});

export const DELETE = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const existing = await db.vaultItem.findUnique({ where: { id }, select: { imagePublicId: true } });
  if (!existing) throw notFound("Item");
  const item = await db.vaultItem.update({
    where: { id },
    data: { imageUrl: null, imagePublicId: null },
    include: itemInclude,
  });
  await deleteImage(existing.imagePublicId);
  return NextResponse.json({ item });
});
