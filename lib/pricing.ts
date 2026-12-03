export interface PriceDisplay {
  hasDiscount: boolean;
  currentFormatted: string;
  originalFormatted: string | null;
  discountPercent: number;
}

export function getPriceDisplay(
  price: number,
  compareAtPrice?: number | null
): PriceDisplay {
  const current = Number(price) || 0;
  const original =
    compareAtPrice !== null &&
    compareAtPrice !== undefined &&
    String(compareAtPrice).trim() !== ""
      ? Number(compareAtPrice)
      : null;

  const hasDiscount = original !== null && !Number.isNaN(original) && original > current;

  const formatBDT = (amount: number) =>
    `৳ ${amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

  const discountPercent =
    hasDiscount && original > 0
      ? Math.round(((original - current) / original) * 100)
      : 0;

  return {
    hasDiscount,
    currentFormatted: formatBDT(current),
    originalFormatted: hasDiscount ? formatBDT(original) : null,
    discountPercent,
  };
}