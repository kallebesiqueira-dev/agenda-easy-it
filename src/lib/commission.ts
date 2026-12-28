/** Comissão de cada atendimento concluído, com o percentual congelado nele. */
export function commissionTotalMinor(
  rows: {
    status: string;
    service_price_minor: number | null;
    commission_percent: number | null;
  }[]
): number {
  return rows.reduce(
    (total, r) =>
      r.status === "completed"
        ? total + Math.round(((r.service_price_minor ?? 0) * (r.commission_percent ?? 0)) / 100)
        : total,
    0
  );
}
