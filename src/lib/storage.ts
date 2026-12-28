/**
 * Mídia pública (bucket "media"): logo do negócio, fotos de serviços e
 * produtos. Caminho sempre começa com o business_id — é isso que as policies
 * do Storage usam para autorizar a escrita.
 */

import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/** URL pública de um objeto do bucket media (null-safe). */
export function mediaUrl(path: string | null): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${path}`;
}

/** Maior lado da imagem após redimensionar — cobre capa (3:1), serviço e logo. */
const MAX_DIMENSION = 1600;
/** Qualidade do JPEG reencodado. 0.82 = ótimo equilíbrio tamanho/nitidez. */
const JPEG_QUALITY = 0.82;

/**
 * Redimensiona e recomprime no navegador antes de enviar. Foto de celular vem
 * em 4000px / 5–12 MB e estourava o limite do bucket (o POST morria sem chegar
 * ao servidor). Aqui ela cai para ≤1600px e tipicamente <1 MB — upload rápido e
 * dentro do limite em qualquer rede móvel.
 *
 * PNG é mantido como PNG (preserva transparência de logos); os demais formatos
 * viram JPEG. Em qualquer falha ou ganho nulo, devolve o arquivo original.
 */
async function compressImage(file: File): Promise<File> {
  // GIF (animação) e tipos não-imagem passam intactos.
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  let bitmap: ImageBitmap;
  try {
    // imageOrientation: respeita o EXIF (foto de celular deitada/em pé).
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // navegador sem suporte: envia o original
  }

  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height)
  );
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const keepPng = file.type === "image/png";
  const outType = keepPng ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, outType, keepPng ? undefined : JPEG_QUALITY)
  );
  // Sem blob, ou imagem já menor que o resultado: mantém o original.
  if (!blob || blob.size >= file.size) return file;

  const ext = keepPng ? "png" : "jpg";
  return new File([blob], `image.${ext}`, { type: outType });
}

/** Sobe uma imagem (browser) e retorna o path salvo. Lança em erro. */
export async function uploadMedia(
  businessId: string,
  folder: "logo" | "services" | "products" | "team" | "cover",
  file: File
): Promise<string> {
  const prepared = await compressImage(file);
  const ext = prepared.type === "image/png" ? "png" : "jpg";
  const path = `${businessId}/${folder}/${crypto.randomUUID()}.${ext}`;
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.storage
    .from("media")
    .upload(path, prepared, { cacheControl: "3600", contentType: prepared.type });
  if (error) throw new Error(error.message);
  return path;
}
