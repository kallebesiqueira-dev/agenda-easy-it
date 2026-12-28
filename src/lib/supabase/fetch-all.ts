/**
 * Lê todas as linhas de uma consulta. O PostgREST corta em 1000 por resposta,
 * o que deixaria totais (gasto do cliente, faturamento do ano) errados em
 * silêncio. A consulta precisa ter uma ordenação estável.
 */

const PAGE = 1000;

export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { code?: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) {
      console.error("fetchAll error", error.code);
      return rows;
    }
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return rows;
  }
}
