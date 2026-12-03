import { createHash } from "node:crypto";
import { AppError } from "./errors";

const FOLDER = "arden-admin/vault";

function config() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  if (!cloud || !key || !secret) {
    throw new AppError(503, "Upload de imagens não configurado (defina as variáveis CLOUDINARY_*)");
  }
  // CLOUDINARY_API_BASE existe apenas para testes automatizados.
  const base = process.env.CLOUDINARY_API_BASE ?? "https://api.cloudinary.com";
  return { cloud, key, secret, base };
}

function sign(params: Record<string, string>, secret: string) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + secret).digest("hex");
}

export async function uploadImage(file: File): Promise<{ url: string; publicId: string }> {
  const { cloud, key, secret, base } = config();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params = { folder: FOLDER, timestamp };
  const form = new FormData();
  form.set("file", file);
  form.set("api_key", key);
  form.set("timestamp", timestamp);
  form.set("folder", FOLDER);
  form.set("signature", sign(params, secret));

  const res = await fetch(`${base}/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  if (!res.ok) {
    console.error("[cloudinary] upload falhou:", res.status);
    throw new AppError(502, "Falha ao enviar a imagem para o serviço de armazenamento");
  }
  const data = (await res.json()) as { secure_url: string; public_id: string };
  return { url: data.secure_url, publicId: data.public_id };
}

/** Falhas na remoção não devem impedir a operação principal. */
export async function deleteImage(publicId: string | null | undefined): Promise<void> {
  if (!publicId) return;
  try {
    const { cloud, key, secret, base } = config();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const form = new FormData();
    form.set("public_id", publicId);
    form.set("api_key", key);
    form.set("timestamp", timestamp);
    form.set("signature", sign({ public_id: publicId, timestamp }, secret));
    await fetch(`${base}/v1_1/${cloud}/image/destroy`, { method: "POST", body: form });
  } catch (e) {
    console.error("[cloudinary] remoção falhou:", e instanceof Error ? e.message : e);
  }
}
