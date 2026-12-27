/** 0 ile 1 arasında sayı üreten kaynak. Testlerde sabit değer verilebilsin diye ayrıdır. */
export type Random = () => number;

export function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}
