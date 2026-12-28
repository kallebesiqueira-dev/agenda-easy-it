/**
 * Cor da marca para texto/realce sobre fundo claro: marcas claras (amarelo,
 * bege…) somem no branco — escurece mantendo o tom; escuras passam intactas.
 */
export function brandInk(hex: string): string {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b; // luminância percebida 0–255
  const MAX_LUM = 130; // acima disso não contrasta com branco
  if (lum <= MAX_LUM) return hex;
  const k = MAX_LUM / lum;
  const to = (v: number) =>
    Math.round(v * k)
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}
