/** plural(1, "orario", "orari") → "1 orario"; plural(4, …) → "4 orari". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
